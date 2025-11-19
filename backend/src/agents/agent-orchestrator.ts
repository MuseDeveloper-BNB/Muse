import { randomUUID } from "crypto";
import {
  MarketplaceService,
  APIListing,
  APICallResult,
} from "../marketplace/marketplace-services";

/**
 * AI Agent Orchestration Service
 * Manages autonomous agent interactions with the MUSE marketplace
 */
export class AgentOrchestrator {
  private readonly marketplace: MarketplaceService;
  private readonly agentRegistry: Map<string, AIAgent>;

  constructor(marketplace: MarketplaceService) {
    this.marketplace = marketplace;
    this.agentRegistry = new Map();
  }

  /**
   * Register an AI agent with MUSE
   */
  registerAgent(agentConfig: AgentConfig): string {
    const agentId = this.generateAgentId();

    const agent: AIAgent = {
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
  async agentExecuteDiscovery(
    agentId: string,
    taskDescription: string,
    budget: bigint
  ): Promise<ExecutionResult> {
    const agent = this.agentRegistry.get(agentId);
    if (!agent) throw new Error("Agent not found");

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
    const callResult = await this.marketplace.purchaseAPI(
      agentId,
      selectedAPI.provider.address,
      selectedAPI.id,
      this.prepareCallData(taskDescription)
    );

    // Update agent's knowledge base
    await this.updateAgentKnowledge(agentId, selectedAPI, callResult);

    return {
      success: callResult.success,
      data: callResult.data,
      cost: callResult.pricePaid,
      provider: selectedAPI.provider.name,
    };
  }

  private async analyzeTaskRequirements(task: string): Promise<TaskAnalysis> {
    return {
      category: this.categorizeTask(task),
      dataRequirements: this.extractDataRequirements(task),
      complexity: this.assessComplexity(task),
    };
  }

  private selectOptimalAPI(
    listings: APIListing[],
    strategy: AgentStrategy
  ): APIListing {
    switch (strategy) {
      case "cost-effective":
        return listings.sort((a, b) =>
          Number(a.estimatedCost - b.estimatedCost)
        )[0];

      case "high-reliability":
        return listings.sort((a, b) => b.reliability - a.reliability)[0];

      case "balanced":
      default:
        return listings.sort(
          (a, b) =>
            b.reliability / Number(b.estimatedCost) -
            a.reliability / Number(a.estimatedCost)
        )[0];
    }
  }
  private generateAgentId(): string {
    return randomUUID();
  }

  private prepareCallData(taskDescription: string): string {
    return JSON.stringify({ task: taskDescription });
  }

  private async updateAgentKnowledge(
    agentId: string,
    api: APIListing,
    result: APICallResult
  ): Promise<void> {
    const agent = this.agentRegistry.get(agentId);
    if (!agent) return;

    agent.knowledgeBase.push({
      apiId: api.id,
      provider: api.provider.name,
      success: result.success,
      timestamp: new Date(),
    });
  }

  private categorizeTask(task: string): string {
    if (/financial|stock/i.test(task)) return "financial-data";
    if (/weather/i.test(task)) return "weather";
    if (/sentiment|news/i.test(task)) return "news";
    return "general";
  }

  private extractDataRequirements(task: string): string[] {
    const requirements: string[] = [];
    if (/price|valuation/i.test(task)) requirements.push("pricing");
    if (/sentiment/i.test(task)) requirements.push("sentiment");
    if (/metrics|analytics/i.test(task)) requirements.push("analytics");
    return requirements;
  }

  private assessComplexity(task: string): "low" | "medium" | "high" {
    const length = task.length;
    if (length < 50) return "low";
    if (length < 120) return "medium";
    return "high";
  }
}

class AgentWallet {
  constructor(public balance: bigint) {}

  deduct(amount: bigint): boolean {
    if (this.balance < amount) return false;
    this.balance -= amount;
    return true;
  }

  add(amount: bigint): void {
    this.balance += amount;
  }
}

class AgentReputation {
  private score = 100;

  adjust(success: boolean): void {
    const delta = success ? 1 : -2;
    this.score = Math.max(0, Math.min(100, this.score + delta));
  }

  getScore(): number {
    return this.score;
  }
}

interface AgentConfig {
  name: string;
  specialization: string;
  initialBalance: bigint;
  minProviderReputation: number;
  strategy: AgentStrategy;
}

type AgentStrategy = "cost-effective" | "high-reliability" | "balanced";

interface KnowledgeEntry {
  apiId: number;
  provider: string;
  success: boolean;
  timestamp: Date;
}

interface AIAgent {
  id: string;
  config: AgentConfig;
  wallet: AgentWallet;
  reputation: AgentReputation;
  specialization: string;
  strategy: AgentStrategy;
  knowledgeBase: KnowledgeEntry[];
}

interface TaskAnalysis {
  category: string;
  dataRequirements: string[];
  complexity: "low" | "medium" | "high";
}

export interface ExecutionResult {
  success: boolean;
  data: any;
  cost: bigint;
  provider: string;
}
