import { Injectable } from "@nestjs/common";
import { X402Client } from "../x402/x402Client";

/**
 * Core Marketplace Service
 * Handles discovery, negotiation, and matching between AI agents and providers
 */
@Injectable()
export class MarketplaceService {
  private readonly x402Client: X402Client;
  private readonly providerDirectory = new Map<string, Provider>();
  private readonly apiDirectory = new Map<string, APIEndpoint[]>();
  private readonly transactionLog: MarketplaceTransaction[] = [];
  private apiIdCounter = 1;

  constructor() {
    const rpcUrl = process.env.RPC_URL ?? "http://localhost:8545";
    const privateKey =
      process.env.PRIVATE_KEY ?? "0x".padEnd(66, "0").replace(/0$/, "1");
    const tokenAddress =
      process.env.TOKEN_ADDRESS ?? "0x".padEnd(42, "0").replace(/0$/, "1");

    this.x402Client = new X402Client(rpcUrl, privateKey, tokenAddress);
  }

  /**
   * Discover available APIs based on agent requirements
   */
  async discoverAPIs(filters: APIDiscoveryFilters): Promise<APIListing[]> {
    const { category, maxPrice, minReputation, query } = filters;

    // Get all active providers from blockchain
    const providers = await this.getActiveProviders();

    // Filter and rank providers
    const filtered = providers.filter(
      (provider) =>
        provider.isActive &&
        provider.reputationScore >= minReputation &&
        this.matchesCategory(provider.address, category)
    );

    // Get API endpoints for each provider
    const listings: APIListing[] = [];

    for (const provider of filtered) {
      const apis = await this.getProviderAPIs(provider.address);
      const affordableAPIs = apis.filter(
        (api) => api.pricePerCall <= maxPrice && api.isActive
      );

      listings.push(
        ...affordableAPIs.map((api) => ({
          ...api,
          provider: provider,
          estimatedCost: api.pricePerCall,
          reliability: provider.reputationScore / 100,
        }))
      );
    }

    // Sort by best value (reputation/price ratio)
    return listings.sort(
      (a, b) =>
        b.reliability / Number(b.estimatedCost) -
        a.reliability / Number(a.estimatedCost)
    );
  }

  /**
   * Execute an API purchase on behalf of an AI agent
   */
  async purchaseAPI(
    agentId: string,
    providerAddress: string,
    apiId: number,
    callData: string
  ): Promise<APICallResult> {
    // Get API details and pricing
    const apiDetails = await this.getAPIDetails(providerAddress, apiId);
    const price = apiDetails.pricePerCall;

    // Execute via x402 protocol
    const response = await this.x402Client.executeAPICall(
      providerAddress,
      apiId,
      callData,
      price
    );

    // Update reputation scores
    const callResult: APICallResult = {
      success: response?.success ?? true,
      data: response,
      apiId,
      providerAddress,
      pricePaid: price,
    };

    await this.updateReputation(agentId, providerAddress, callResult.success);

    // Log transaction for analytics
    await this.logTransaction({
      agentId,
      providerAddress,
      apiId,
      price,
      timestamp: new Date(),
      success: callResult.success,
    });

    return callResult;
  }

  /**
   * Register a new data provider in the marketplace
   */
  async registerProvider(
    providerInfo: ProviderRegistration
  ): Promise<RegistrationResult> {
    await this.validateProvider(providerInfo);

    const provider: Provider = {
      address: providerInfo.ownerAddress,
      name: providerInfo.name,
      description: providerInfo.description,
      endpoint: providerInfo.endpoint,
      reputationScore: providerInfo.initialReputation ?? 100,
      isActive: true,
      apiCategories: new Set(providerInfo.categories ?? []),
    };

    this.providerDirectory.set(provider.address, provider);
    this.apiDirectory.set(provider.address, []);

    return {
      success: true,
      providerAddress: provider.address,
      transactionHash: `mock-${Date.now()}`,
    };
  }

  /**
   * Helper utility to register API metadata for testing or off-chain caches
   */
  registerProviderAPI(
    providerAddress: string,
    apiConfig: Omit<APIEndpoint, "id">
  ): APIEndpoint {
    const api: APIEndpoint = { ...apiConfig, id: this.apiIdCounter++ };
    const existing = this.apiDirectory.get(providerAddress) ?? [];
    existing.push(api);
    this.apiDirectory.set(providerAddress, existing);

    const provider = this.providerDirectory.get(providerAddress);
    if (provider) {
      provider.apiCategories.add(api.category);
      this.providerDirectory.set(providerAddress, provider);
    }

    return api;
  }

  private async getActiveProviders(): Promise<Provider[]> {
    return Array.from(this.providerDirectory.values()).filter(
      (provider) => provider.isActive
    );
  }

  private async getProviderAPIs(
    providerAddress: string
  ): Promise<APIEndpoint[]> {
    return [...(this.apiDirectory.get(providerAddress) ?? [])];
  }

  private matchesCategory(
    providerAddress: string,
    category: string
  ): boolean {
    if (!category) return true;
    const provider = this.providerDirectory.get(providerAddress);
    if (provider?.apiCategories.has(category)) {
      return true;
    }

    const apis = this.apiDirectory.get(providerAddress) ?? [];
    return apis.some((api) => api.category === category);
  }

  private async getAPIDetails(
    providerAddress: string,
    apiId: number
  ): Promise<APIEndpoint> {
    const apis = this.apiDirectory.get(providerAddress) ?? [];
    const api = apis.find((entry) => entry.id === apiId);
    if (!api) {
      throw new Error(`API ${apiId} not found for provider ${providerAddress}`);
    }

    return api;
  }

  private async updateReputation(
    agentId: string,
    providerAddress: string,
    success: boolean
  ): Promise<void> {
    const provider = this.providerDirectory.get(providerAddress);
    if (!provider) return;

    const delta = success ? 1 : -1;
    provider.reputationScore = Math.max(
      0,
      Math.min(100, provider.reputationScore + delta)
    );
    this.providerDirectory.set(providerAddress, provider);
  }

  private async logTransaction(
    transaction: MarketplaceTransaction
  ): Promise<void> {
    this.transactionLog.push(transaction);
  }

  private async validateProvider(
    providerInfo: ProviderRegistration
  ): Promise<void> {
    if (!providerInfo.name?.trim()) {
      throw new Error("Provider name is required");
    }

    if (!providerInfo.endpoint?.startsWith("http")) {
      throw new Error("Provider endpoint must be a valid URL");
    }

    if (!providerInfo.ownerAddress) {
      throw new Error("Provider owner address is required");
    }
  }
}

export interface APIDiscoveryFilters {
  category: string;
  maxPrice: bigint;
  minReputation: number;
  query?: string;
}

export interface APIListing {
  id: number;
  name: string;
  category: string;
  pricePerCall: bigint;
  provider: Provider;
  estimatedCost: bigint;
  reliability: number;
}

export interface Provider {
  address: string;
  name: string;
  description: string;
  endpoint: string;
  reputationScore: number;
  isActive: boolean;
  apiCategories: Set<string>;
}

export interface APIEndpoint {
  id: number;
  name: string;
  category: string;
  pricePerCall: bigint;
  rateLimit: number;
  isActive: boolean;
}

export interface APICallResult {
  success: boolean;
  data: any;
  apiId: number;
  providerAddress: string;
  pricePaid: bigint;
}

export interface ProviderRegistration {
  name: string;
  description: string;
  endpoint: string;
  ownerAddress: string;
  initialReputation?: number;
  categories?: string[];
}

export interface RegistrationResult {
  success: boolean;
  providerAddress: string;
  transactionHash: string;
}

interface MarketplaceTransaction {
  agentId: string;
  providerAddress: string;
  apiId: number;
  price: bigint;
  timestamp: Date;
  success: boolean;
}
