"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MUSEToken__factory = void 0;
const ethers_1 = require("ethers");
const MUSE_TOKEN_ABI = [
    "function balanceOf(address owner) view returns (uint256)",
    "function approve(address spender, uint256 amount) returns (bool)",
];
class MUSEToken__factory {
    static connect(address, signerOrProvider) {
        return new ethers_1.Contract(address, MUSE_TOKEN_ABI, signerOrProvider);
    }
}
exports.MUSEToken__factory = MUSEToken__factory;
