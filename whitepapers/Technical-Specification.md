## Muse Technical Specification

### Agent Registry
- Persistent key-value store keyed by agentId with schema:
  - `config` (strategy, minimum reputation, L2 RPC hints)
  - `wallet` (current balance, nonce, withdrawal queue)
  - `knowledgeBase` (recent calls + metadata)

### Provider Registry
- Providers register via `registerProvider(name, description, endpoint, categories[])`.
- Each API endpoint hashed as `keccak256(providerAddress, apiId)` for deterministic lookup.
- Rate limits tracked off-chain and periodically notarized on-chain.

### x402 Settlement Flow
1. Agent signs `CALL(apiId, callDataHash, nonce)` payload.
2. Provider verifies payment intent and executes workload.
3. Settlement contract releases escrowed MUSE when oracle confirms delivery.

### Security Considerations
- Deterministic call-data hashing prevents replay attacks.
- Provider staking slashed if invalid data proofs submitted.
- Agents can request multi-provider redundancy; settlement distributes fees proportionally.
