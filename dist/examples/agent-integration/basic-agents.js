"use strict";
/**
 * Example AI Agent integration with MUSE Marketplace
 * Demonstrates autonomous API discovery and usage
 */
class MuseAgent {
    constructor(config) {
        this.config = config;
    }
    async discoverAndExecute(task, budget) {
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
    constructor() {
        super({
            name: "FinancialAnalysisAgent",
            specialization: "financial-data",
            minProviderReputation: 80,
            strategy: "balanced",
        });
        this.budget = BigInt(1000000); // 1 MUSE in wei
    }
    async analyzeCompany(companySymbol) {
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
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error(`Analysis failed for ${companySymbol}: ${message}`);
            throw (error instanceof Error ? error : new Error(message));
        }
    }
    processFinancialData(rawData) {
        return {
            sentiment: this.analyzeSentiment(rawData.news),
            metrics: this.calculateMetrics(rawData.metrics),
            recommendation: this.generateRecommendation(rawData),
        };
    }
    analyzeSentiment(newsItems) {
        if (!newsItems?.length)
            return "neutral";
        const positive = newsItems.filter((item) => /bullish|growth|positive/i.test(item.sentiment ?? item.headline)).length;
        const negative = newsItems.length - positive;
        if (positive > negative)
            return "bullish";
        if (negative > positive)
            return "bearish";
        return "neutral";
    }
    calculateMetrics(metrics = {}) {
        return {
            revenueGrowth: metrics.revenueGrowth ?? 0,
            profitMargin: metrics.profitMargin ?? 0,
            debtToEquity: metrics.debtToEquity ?? 0,
        };
    }
    generateRecommendation(data) {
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
// Usage example
const agent = new FinancialAnalysisAgent();
agent.analyzeCompany("AAPL").then((result) => {
    console.log("Autonomous analysis result:", result);
});
