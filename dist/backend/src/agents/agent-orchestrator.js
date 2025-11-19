"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AgentOrchestrator = void 0;
const crypto_1 = require("crypto");
/**
 * AI Agent Orchestration Service
 * Manages autonomous agent interactions with the MUSE marketplace
 */
class AgentOrchestrator {
    constructor(marketplace) {
        this.marketplace = marketplace;
        this.agentRegistry = new Map();
    }
    /**
     * Register an AI agent with MUSE
     */
    registerAgent(agentConfig) {
        const agentId = this.generateAgentId();
        const agent = {
            id: agentId,
            config: agentConfig,
            wallet: new AgentWallet(agentConfig.initialBalance),
            reputation: new AgentReputation(),
            specialization: agentConfig.specialization,
            strategy: agentConfig.strategy,
            knowledgeBase: [],
        };
        this.agentRegistry.set(agentId, agent);
        return agentId;
    }
    /**
     * Autonomous API discovery and execution by AI agent
     */
    async agentExecuteDiscovery(agentId, taskDescription, budget) {
        const agent = this.agentRegistry.get(agentId);
        if (!agent)
            throw new Error("Agent not found");
        // Use LLM to determine required APIs based on task
        const requiredAPIs = await this.analyzeTaskRequirements(taskDescription);
        // Discover available APIs within budget
        const discoveries = await this.marketplace.discoverAPIs({
            category: requiredAPIs.category,
            maxPrice: budget,
            minReputation: agent.config.minProviderReputation,
        });
        if (discoveries.length === 0) {
            throw new Error("No suitable APIs found within budget");
        }
        // Select best API based on agent's strategy
        const selectedAPI = this.selectOptimalAPI(discoveries, agent.strategy);
        // Execute the API call
        const callResult = await this.marketplace.purchaseAPI(agentId, selectedAPI.provider.address, selectedAPI.id, this.prepareCallData(taskDescription));
        // Update agent's knowledge base
        await this.updateAgentKnowledge(agentId, selectedAPI, callResult);
        return {
            success: callResult.success,
            data: callResult.data,
            cost: callResult.pricePaid,
            provider: selectedAPI.provider.name,
        };
    }
    async analyzeTaskRequirements(task) {
        return {
            category: this.categorizeTask(task),
            dataRequirements: this.extractDataRequirements(task),
            complexity: this.assessComplexity(task),
        };
    }
    selectOptimalAPI(listings, strategy) {
        switch (strategy) {
            case "cost-effective":
                return listings.sort((a, b) => Number(a.estimatedCost - b.estimatedCost))[0];
            case "high-reliability":
                return listings.sort((a, b) => b.reliability - a.reliability)[0];
            case "balanced":
            default:
                return listings.sort((a, b) => b.reliability / Number(b.estimatedCost) -
                    a.reliability / Number(a.estimatedCost))[0];
        }
    }
    generateAgentId() {
        return (0, crypto_1.randomUUID)();
    }
    prepareCallData(taskDescription) {
        return JSON.stringify({ task: taskDescription });
    }
    async updateAgentKnowledge(agentId, api, result) {
        const agent = this.agentRegistry.get(agentId);
        if (!agent)
            return;
        agent.knowledgeBase.push({
            apiId: api.id,
            provider: api.provider.name,
            success: result.success,
            timestamp: new Date(),
        });
    }
    categorizeTask(task) {
        if (/financial|stock/i.test(task))
            return "financial-data";
        if (/weather/i.test(task))
            return "weather";
        if (/sentiment|news/i.test(task))
            return "news";
        return "general";
    }
    extractDataRequirements(task) {
        const requirements = [];
        if (/price|valuation/i.test(task))
            requirements.push("pricing");
        if (/sentiment/i.test(task))
            requirements.push("sentiment");
        if (/metrics|analytics/i.test(task))
            requirements.push("analytics");
        return requirements;
    }
    assessComplexity(task) {
        const length = task.length;
        if (length < 50)
            return "low";
        if (length < 120)
            return "medium";
        return "high";
    }
}
exports.AgentOrchestrator = AgentOrchestrator;
class AgentWallet {
    constructor(balance) {
        this.balance = balance;
    }
    deduct(amount) {
        if (this.balance < amount)
            return false;
        this.balance -= amount;
        return true;
    }
    add(amount) {
        this.balance += amount;
    }
}
class AgentReputation {
    constructor() {
        this.score = 100;
    }
    adjust(success) {
        const delta = success ? 1 : -2;
        this.score = Math.max(0, Math.min(100, this.score + delta));
    }
    getScore() {
        return this.score;
    }
}
