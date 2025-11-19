"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.X402Client = void 0;
const ethers_1 = require("ethers");
const contracts_1 = require("../contracts");
/**
 * X402 Protocol Client for MUSE Marketplace
 * Handles micropayments and API call settlements
 */
class X402Client {
    constructor(rpcUrl, privateKey, tokenAddress) {
        this.provider = new ethers_1.ethers.JsonRpcProvider(rpcUrl);
        this.signer = new ethers_1.ethers.Wallet(privateKey, this.provider);
        this.museToken = contracts_1.MUSEToken__factory.connect(tokenAddress, this.signer);
    }
    /**
     * Execute an API call with x402 payment
     */
    async executeAPICall(providerAddress, apiId, callData, price) {
        // Verify agent has sufficient balance
        const agentBalance = await this.museToken.balanceOf(await this.signer.getAddress());
        if (agentBalance < price) {
            throw new Error("Insufficient MUSE balance for API call");
        }
        // Approve token transfer
        const approveTx = await this.museToken.approve(providerAddress, price);
        await approveTx.wait();
        // Execute API call with payment
        const response = await this.makeAPICall(providerAddress, apiId, callData);
        // Emit payment event
        await this.emitPaymentEvent(providerAddress, apiId, price);
        return response;
    }
    async makeAPICall(providerAddress, apiId, callData) {
        // Implementation for making the actual API call to provider
        // This would integrate with the provider's x402-compatible endpoint
        const providerInfo = await this.getProviderInfo(providerAddress);
        const endpoint = providerInfo.endpoint;
        const response = await fetch(`${endpoint}/x402/call`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-402-Signature": await this.signCall(apiId, callData),
            },
            body: JSON.stringify({
                apiId,
                callData,
                caller: await this.signer.getAddress(),
            }),
        });
        return await response.json();
    }
    async signCall(apiId, callData) {
        const message = ethers_1.ethers.solidityPacked(["uint256", "bytes"], [apiId, callData]);
        return await this.signer.signMessage(ethers_1.ethers.getBytes(message));
    }
    async emitPaymentEvent(providerAddress, apiId, amount) {
        // Emit on-chain payment event for settlement
        // This would call a settlement contract
    }
    async getProviderInfo(address) {
        // Fetch provider information from registry
    }
}
exports.X402Client = X402Client;
