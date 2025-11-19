/**
 * Example AI Agent integration with MUSE Marketplace
 * Demonstrates autonomous API discovery and usage
 */
class MuseAgent {
  constructor(protected config: AgentConfig) {}

  async discoverAndExecute(
    task: string,
    budget: bigint
  ): Promise<DiscoveryResult> {
    return {
      data: {
        task,
        metrics: { revenueGrowth: 0.1, profitMargin: 0.2 },
        news: [{ headline: "Market steady", sentiment: "neutral" }],
      },
      sources: ["mock-financial-api"],
      totalCost: budget > 0n ? budget / 10n : 0n,
    };
  }
}

class FinancialAnalysisAgent extends MuseAgent {
  private budget = BigInt(1000000); // 1 MUSE in wei

  constructor() {
    super({
      name: "FinancialAnalysisAgent",
      specialization: "financial-data",
      minProviderReputation: 80,
      strategy: "balanced",
    });
  }

  async analyzeCompany(companySymbol: string): Promise<AnalysisResult> {
    const task = `Get current stock price, news sentiment, and financial metrics for ${companySymbol}`;

    try {
      const result = await this.discoverAndExecute(task, this.budget);
      const analysis = this.processFinancialData(result.data);

      return {
        company: companySymbol,
        analysis,
        dataSources: result.sources,
        totalCost: result.totalCost,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);
      console.error(`Analysis failed for ${companySymbol}: ${message}`);
      throw (error instanceof Error ? error : new Error(message));
    }
  }

  private processFinancialData(rawData: any): FinancialAnalysis {
    return {
      sentiment: this.analyzeSentiment(rawData.news),
      metrics: this.calculateMetrics(rawData.metrics),
      recommendation: this.generateRecommendation(rawData),
    };
  }

  private analyzeSentiment(newsItems: any[]): "bullish" | "bearish" | "neutral" {
    if (!newsItems?.length) return "neutral";
    const positive = newsItems.filter((item) =>
      /bullish|growth|positive/i.test(item.sentiment ?? item.headline)
    ).length;
    const negative = newsItems.length - positive;
    if (positive > negative) return "bullish";
    if (negative > positive) return "bearish";
    return "neutral";
  }

  private calculateMetrics(metrics: Record<string, number> = {}): CompanyMetrics {
    return {
      revenueGrowth: metrics.revenueGrowth ?? 0,
      profitMargin: metrics.profitMargin ?? 0,
      debtToEquity: metrics.debtToEquity ?? 0,
    };
  }

  private generateRecommendation(data: any): "buy" | "sell" | "hold" {
    const metrics = data.metrics ?? {};
    if ((metrics.revenueGrowth ?? 0) > 0.15 && (metrics.profitMargin ?? 0) > 0.2) {
      return "buy";
    }
    if ((metrics.debtToEquity ?? 0) > 1.5) {
      return "sell";
    }
    return "hold";
  }
}

interface AgentConfig {
  name: string;
  specialization: string;
  minProviderReputation: number;
  strategy: "balanced" | "cost-effective" | "high-reliability";
}

interface DiscoveryResult {
  data: any;
  sources: string[];
  totalCost: bigint;
}

interface AnalysisResult {
  company: string;
  analysis: FinancialAnalysis;
  dataSources: string[];
  totalCost: bigint;
}

interface FinancialAnalysis {
  sentiment: "bullish" | "bearish" | "neutral";
  metrics: CompanyMetrics;
  recommendation: "buy" | "sell" | "hold";
}

interface CompanyMetrics {
  revenueGrowth: number;
  profitMargin: number;
  debtToEquity: number;
}

// Usage example
const agent = new FinancialAnalysisAgent();
agent.analyzeCompany("AAPL").then((result) => {
  console.log("Autonomous analysis result:", result);
});
