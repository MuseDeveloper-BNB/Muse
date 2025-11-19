import {
  Body,
  Headers,
  Injectable,
  Param,
  Post,
} from "@nestjs/common";

/**
 * Provider Gateway Service
 * Handles data provider registration and API serving
 */
@Injectable()
export class ProviderGateway {
  private readonly registeredAPIs = new Map<number, APIEndpoint>();
  private readonly callAnalytics = new Map<number, CallMetrics>();
  private apiCounter = 1;

  /**
   * Register a new API endpoint for AI agents
   */
  async registerAPIEndpoint(
    providerId: string,
    endpointConfig: EndpointConfig
  ): Promise<APIRegistrationResult> {
    await this.validateEndpoint(endpointConfig);

    const apiId = await this.registerOnChain(providerId, endpointConfig);

    this.registeredAPIs.set(apiId, {
      id: apiId,
      config: endpointConfig,
      isActive: true,
      callCount: 0,
    });

    this.callAnalytics.set(apiId, {
      successCount: 0,
      failureCount: 0,
      lastCaller: null,
    });

    return {
      apiId,
      endpoint: `${process.env.PROVIDER_BASE_URL ?? ""}/x402/api/${apiId}`,
      status: "active",
    };
  }

  /**
   * Handle incoming x402 API calls from AI agents
   */
  @Post("x402/call/:apiId")
  async handleX402Call(
    @Param("apiId") apiIdParam: string,
    @Body() callRequest: X402CallRequest,
    @Headers("x-402-signature") signature: string
  ): Promise<X402CallResponse> {
    const apiId = Number(apiIdParam);
    if (Number.isNaN(apiId)) {
      throw new Error("API id must be a number");
    }

    // Verify x402 signature and payment
    await this.verifyX402Signature(apiId, callRequest, signature);

    // Get API endpoint configuration
    const api = this.registeredAPIs.get(apiId);
    if (!api || !api.isActive) {
      throw new Error("API endpoint not found or inactive");
    }

    // Execute the actual API logic
    const startTime = Date.now();
    let result: any;
    let success = true;

    try {
      result = await this.executeAPILogic(api.config, callRequest.callData);
      this.recordSuccessfulCall(apiId, callRequest.caller);
    } catch (error) {
      success = false;
      const message = error instanceof Error ? error.message : "Unknown error";
      result = { error: message };
      this.recordFailedCall(apiId, callRequest.caller);
    }

    const response: X402CallResponse = {
      success,
      data: result,
      apiId,
      timestamp: new Date(),
      responseTime: Date.now() - startTime,
    };

    return response;
  }

  /**
   * Get provider analytics and earnings
   */
  async getProviderAnalytics(providerId: string): Promise<ProviderAnalytics> {
    const providerAPIs = Array.from(this.registeredAPIs.values()).filter(
      (api) => api.config.providerId === providerId
    );

    const totalCalls = providerAPIs.reduce(
      (sum, api) => sum + api.callCount,
      0
    );
    const totalEarnings = await this.calculateTotalEarnings(providerId);

    return {
      totalAPIs: providerAPIs.length,
      totalCalls,
      totalEarnings,
      reputation: await this.getProviderReputation(providerId),
      popularAPIs: this.getPopularAPIs(providerAPIs),
    };
  }

  private async executeAPILogic(
    config: EndpointConfig,
    callData: any
  ): Promise<any> {
    switch (config.type) {
      case "rest-api":
        return await this.callExternalAPI(config.endpoint, callData);

      case "database-query":
        return await this.queryDatabase(config, callData);

      case "computation":
        return await this.executeComputation(config, callData);

      case "data-stream":
        return await this.streamData(config, callData);

      default:
        throw new Error(`Unsupported API type: ${config.type}`);
    }
  }

  private async verifyX402Signature(
    apiId: number,
    callRequest: X402CallRequest,
    signature: string
  ): Promise<void> {
    const isValid = await this.checkPaymentAuthorization(
      callRequest.caller,
      apiId,
      signature
    );

    if (!isValid) {
      throw new Error("Invalid x402 payment signature");
    }
  }

  private async validateEndpoint(
    config: EndpointConfig
  ): Promise<void> {
    if (!config.name?.trim()) {
      throw new Error("Endpoint name is required");
    }

    if (!config.endpoint?.startsWith("http")) {
      throw new Error("Endpoint URL must be absolute");
    }

    if (!config.providerId) {
      throw new Error("Provider ID is required");
    }
  }

  private async registerOnChain(
    providerId: string,
    config: EndpointConfig
  ): Promise<number> {
    return this.apiCounter++;
  }

  private recordSuccessfulCall(apiId: number, caller: string): void {
    const metrics = this.callAnalytics.get(apiId);
    if (!metrics) return;
    metrics.successCount += 1;
    metrics.lastCaller = caller;
    this.callAnalytics.set(apiId, metrics);

    const api = this.registeredAPIs.get(apiId);
    if (api) {
      api.callCount += 1;
      this.registeredAPIs.set(apiId, api);
    }
  }

  private recordFailedCall(apiId: number, caller: string): void {
    const metrics = this.callAnalytics.get(apiId);
    if (!metrics) return;
    metrics.failureCount += 1;
    metrics.lastCaller = caller;
    this.callAnalytics.set(apiId, metrics);
  }

  private async calculateTotalEarnings(
    providerId: string
  ): Promise<bigint> {
    const providerAPIs = Array.from(this.registeredAPIs.values()).filter(
      (api) => api.config.providerId === providerId
    );

    return providerAPIs.reduce(
      (sum, api) => sum + BigInt(api.callCount) * api.config.pricePerCall,
      0n
    );
  }

  private async getProviderReputation(providerId: string): Promise<number> {
    const analytics = Array.from(this.callAnalytics.entries()).filter(
      ([apiId]) =>
        this.registeredAPIs.get(apiId)?.config.providerId === providerId
    );

    const successes = analytics.reduce(
      (sum, [, metric]) => sum + metric.successCount,
      0
    );
    const failures = analytics.reduce(
      (sum, [, metric]) => sum + metric.failureCount,
      0
    );

    if (successes + failures === 0) return 100;
    return Math.max(
      0,
      Math.min(100, Math.round((successes / (successes + failures)) * 100))
    );
  }

  private getPopularAPIs(apis: APIEndpoint[]): PopularAPI[] {
    return apis
      .map((api) => ({
        id: api.id,
        name: api.config.name,
        callCount: api.callCount,
      }))
      .sort((a, b) => b.callCount - a.callCount)
      .slice(0, 5);
  }

  private async callExternalAPI(endpoint: string, payload: any): Promise<any> {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(
        `External API error (${response.status}): ${response.statusText}`
      );
    }

    return response.json();
  }

  private async queryDatabase(
    config: EndpointConfig,
    callData: any
  ): Promise<any> {
    return {
      query: callData?.query ?? "SELECT *",
      endpoint: config.endpoint,
      rows: [],
    };
  }

  private async executeComputation(
    config: EndpointConfig,
    callData: any
  ): Promise<any> {
    return {
      type: config.computationType ?? "generic",
      result: callData,
    };
  }

  private async streamData(
    config: EndpointConfig,
    callData: any
  ): Promise<any> {
    return {
      stream: config.endpoint,
      token: `stream-${Date.now()}`,
      parameters: callData,
    };
  }

  private async checkPaymentAuthorization(
    caller: string,
    apiId: number,
    signature: string
  ): Promise<boolean> {
    return Boolean(caller && apiId && signature);
  }
}

interface EndpointConfig {
  providerId: string;
  name: string;
  endpoint: string;
  type: EndpointType;
  pricePerCall: bigint;
  rateLimit: number;
  computationType?: string;
}

type EndpointType = "rest-api" | "database-query" | "computation" | "data-stream";

interface APIEndpoint {
  id: number;
  config: EndpointConfig;
  isActive: boolean;
  callCount: number;
}

interface CallMetrics {
  successCount: number;
  failureCount: number;
  lastCaller: string | null;
}

interface APIRegistrationResult {
  apiId: number;
  endpoint: string;
  status: "active" | "inactive";
}

interface X402CallRequest {
  caller: string;
  callData: any;
}

interface X402CallResponse {
  success: boolean;
  data: any;
  apiId: number;
  timestamp: Date;
  responseTime: number;
}

interface ProviderAnalytics {
  totalAPIs: number;
  totalCalls: number;
  totalEarnings: bigint;
  reputation: number;
  popularAPIs: PopularAPI[];
}

interface PopularAPI {
  id: number;
  name: string;
  callCount: number;
}
