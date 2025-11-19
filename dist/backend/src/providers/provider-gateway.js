"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProviderGateway = void 0;
const common_1 = require("@nestjs/common");
/**
 * Provider Gateway Service
 * Handles data provider registration and API serving
 */
let ProviderGateway = class ProviderGateway {
    constructor() {
        this.registeredAPIs = new Map();
        this.callAnalytics = new Map();
        this.apiCounter = 1;
    }
    /**
     * Register a new API endpoint for AI agents
     */
    async registerAPIEndpoint(providerId, endpointConfig) {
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
    async handleX402Call(apiIdParam, callRequest, signature) {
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
        let result;
        let success = true;
        try {
            result = await this.executeAPILogic(api.config, callRequest.callData);
            this.recordSuccessfulCall(apiId, callRequest.caller);
        }
        catch (error) {
            success = false;
            const message = error instanceof Error ? error.message : "Unknown error";
            result = { error: message };
            this.recordFailedCall(apiId, callRequest.caller);
        }
        const response = {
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
    async getProviderAnalytics(providerId) {
        const providerAPIs = Array.from(this.registeredAPIs.values()).filter((api) => api.config.providerId === providerId);
        const totalCalls = providerAPIs.reduce((sum, api) => sum + api.callCount, 0);
        const totalEarnings = await this.calculateTotalEarnings(providerId);
        return {
            totalAPIs: providerAPIs.length,
            totalCalls,
            totalEarnings,
            reputation: await this.getProviderReputation(providerId),
            popularAPIs: this.getPopularAPIs(providerAPIs),
        };
    }
    async executeAPILogic(config, callData) {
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
    async verifyX402Signature(apiId, callRequest, signature) {
        const isValid = await this.checkPaymentAuthorization(callRequest.caller, apiId, signature);
        if (!isValid) {
            throw new Error("Invalid x402 payment signature");
        }
    }
    async validateEndpoint(config) {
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
    async registerOnChain(providerId, config) {
        return this.apiCounter++;
    }
    recordSuccessfulCall(apiId, caller) {
        const metrics = this.callAnalytics.get(apiId);
        if (!metrics)
            return;
        metrics.successCount += 1;
        metrics.lastCaller = caller;
        this.callAnalytics.set(apiId, metrics);
        const api = this.registeredAPIs.get(apiId);
        if (api) {
            api.callCount += 1;
            this.registeredAPIs.set(apiId, api);
        }
    }
    recordFailedCall(apiId, caller) {
        const metrics = this.callAnalytics.get(apiId);
        if (!metrics)
            return;
        metrics.failureCount += 1;
        metrics.lastCaller = caller;
        this.callAnalytics.set(apiId, metrics);
    }
    async calculateTotalEarnings(providerId) {
        const providerAPIs = Array.from(this.registeredAPIs.values()).filter((api) => api.config.providerId === providerId);
        return providerAPIs.reduce((sum, api) => sum + BigInt(api.callCount) * api.config.pricePerCall, 0n);
    }
    async getProviderReputation(providerId) {
        const analytics = Array.from(this.callAnalytics.entries()).filter(([apiId]) => this.registeredAPIs.get(apiId)?.config.providerId === providerId);
        const successes = analytics.reduce((sum, [, metric]) => sum + metric.successCount, 0);
        const failures = analytics.reduce((sum, [, metric]) => sum + metric.failureCount, 0);
        if (successes + failures === 0)
            return 100;
        return Math.max(0, Math.min(100, Math.round((successes / (successes + failures)) * 100)));
    }
    getPopularAPIs(apis) {
        return apis
            .map((api) => ({
            id: api.id,
            name: api.config.name,
            callCount: api.callCount,
        }))
            .sort((a, b) => b.callCount - a.callCount)
            .slice(0, 5);
    }
    async callExternalAPI(endpoint, payload) {
        const response = await fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
        });
        if (!response.ok) {
            throw new Error(`External API error (${response.status}): ${response.statusText}`);
        }
        return response.json();
    }
    async queryDatabase(config, callData) {
        return {
            query: callData?.query ?? "SELECT *",
            endpoint: config.endpoint,
            rows: [],
        };
    }
    async executeComputation(config, callData) {
        return {
            type: config.computationType ?? "generic",
            result: callData,
        };
    }
    async streamData(config, callData) {
        return {
            stream: config.endpoint,
            token: `stream-${Date.now()}`,
            parameters: callData,
        };
    }
    async checkPaymentAuthorization(caller, apiId, signature) {
        return Boolean(caller && apiId && signature);
    }
};
exports.ProviderGateway = ProviderGateway;
__decorate([
    (0, common_1.Post)("x402/call/:apiId"),
    __param(0, (0, common_1.Param)("apiId")),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)("x-402-signature")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, String]),
    __metadata("design:returntype", Promise)
], ProviderGateway.prototype, "handleX402Call", null);
exports.ProviderGateway = ProviderGateway = __decorate([
    (0, common_1.Injectable)()
], ProviderGateway);
