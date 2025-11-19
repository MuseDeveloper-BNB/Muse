import {
  Contract,
  ContractTransactionResponse,
  InterfaceAbi,
  Provider,
  Signer,
} from "ethers";

const MUSE_TOKEN_ABI: InterfaceAbi = [
  "function balanceOf(address owner) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
];

export type MuseTokenContract = Contract & {
  balanceOf(owner: string): Promise<bigint>;
  approve(
    spender: string,
    amount: bigint
  ): Promise<ContractTransactionResponse>;
};

export class MUSEToken__factory {
  static connect(address: string, signerOrProvider: Signer | Provider) {
    return new Contract(address, MUSE_TOKEN_ABI, signerOrProvider) as MuseTokenContract;
  }
}
