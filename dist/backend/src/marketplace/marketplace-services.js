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
Object.defineProperty(exports, "__esModule", { value: true });
exports.MarketplaceService = void 0;
const common_1 = require("@nestjs/common");
const x402Client_1 = require("../x402/x402Client");
/**
 * Core Marketplace Service
 * Handles discovery, negotiation, and matching between AI agents and providers
 */
let MarketplaceService = class MarketplaceService {
    constructor() {
        this.providerDirectory = new Map();
        this.apiDirectory = new Map();
        this.transactionLog = [];
        this.apiIdCounter = 1;
        const rpcUrl = process.env.RPC_URL ?? "http://localhost:8545";
        const privateKey = process.env.PRIVATE_KEY ?? "0x".padEnd(66, "0").replace(/0$/, "1");
        const tokenAddress = process.env.TOKEN_ADDRESS ?? "0x".padEnd(42, "0").replace(/0$/, "1");
        this.x402Client = new x402Client_1.X402Client(rpcUrl, privateKey, tokenAddress);
    }
    /**
     * Discover available APIs based on agent requirements
     */
    async discoverAPIs(filters) {
        const { category, maxPrice, minReputation, query } = filters;
        // Get all active providers from blockchain
        const providers = await this.getActiveProviders();
        // Filter and rank providers
        const filtered = providers.filter((provider) => provider.isActive &&
            provider.reputationScore >= minReputation &&
            this.matchesCategory(provider.address, category));
        // Get API endpoints for each provider
        const listings = [];
        for (const provider of filtered) {
            const apis = await this.getProviderAPIs(provider.address);
            const affordableAPIs = apis.filter((api) => api.pricePerCall <= maxPrice && api.isActive);
            listings.push(...affordableAPIs.map((api) => ({
                ...api,
                provider: provider,
                estimatedCost: api.pricePerCall,
                reliability: provider.reputationScore / 100,
            })));
        }
        // Sort by best value (reputation/price ratio)
        return listings.sort((a, b) => b.reliability / Number(b.estimatedCost) -
            a.reliability / Number(a.estimatedCost));
    }
    /**
     * Execute an API purchase on behalf of an AI agent
     */
    async purchaseAPI(agentId, providerAddress, apiId, callData) {
        // Get API details and pricing
        const apiDetails = await this.getAPIDetails(providerAddress, apiId);
        const price = apiDetails.pricePerCall;
        // Execute via x402 protocol
        const response = await this.x402Client.executeAPICall(providerAddress, apiId, callData, price);
        // Update reputation scores
        const callResult = {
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
    async registerProvider(providerInfo) {
        await this.validateProvider(providerInfo);
        const provider = {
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
    registerProviderAPI(providerAddress, apiConfig) {
        const api = { ...apiConfig, id: this.apiIdCounter++ };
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
    async getActiveProviders() {
        return Array.from(this.providerDirectory.values()).filter((provider) => provider.isActive);
    }
    async getProviderAPIs(providerAddress) {
        return [...(this.apiDirectory.get(providerAddress) ?? [])];
    }
    matchesCategory(providerAddress, category) {
        if (!category)
            return true;
        const provider = this.providerDirectory.get(providerAddress);
        if (provider?.apiCategories.has(category)) {
            return true;
        }
        const apis = this.apiDirectory.get(providerAddress) ?? [];
        return apis.some((api) => api.category === category);
    }
    async getAPIDetails(providerAddress, apiId) {
        const apis = this.apiDirectory.get(providerAddress) ?? [];
        const api = apis.find((entry) => entry.id === apiId);
        if (!api) {
            throw new Error(`API ${apiId} not found for provider ${providerAddress}`);
        }
        return api;
    }
    async updateReputation(agentId, providerAddress, success) {
        const provider = this.providerDirectory.get(providerAddress);
        if (!provider)
            return;
        const delta = success ? 1 : -1;
        provider.reputationScore = Math.max(0, Math.min(100, provider.reputationScore + delta));
        this.providerDirectory.set(providerAddress, provider);
    }
    async logTransaction(transaction) {
        this.transactionLog.push(transaction);
    }
    async validateProvider(providerInfo) {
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
};
exports.MarketplaceService = MarketplaceService;
exports.MarketplaceService = MarketplaceService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [])
], MarketplaceService);
