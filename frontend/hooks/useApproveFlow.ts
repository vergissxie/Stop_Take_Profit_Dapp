"use client";

import { useAccount, usePublicClient, useWalletClient } from "wagmi";
import { isAddress, parseAbi } from "viem";
import { contracts } from "@/lib/contracts";
import { useTxLifecycle } from "./useTxLifecycle";

const erc20Abi = parseAbi([
  "function approve(address spender, uint256 value) external returns (bool)",
]);

type ApproveParams = {
  token: `0x${string}`;
  amount: bigint;
};

export function useApproveFlow() {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const tx = useTxLifecycle();

  const approve = async ({ token, amount }: ApproveParams) => {
    if (!address) {
      throw new Error("Wallet not connected");
    }
    if (!publicClient) {
      throw new Error("Public client not ready");
    }
    if (!walletClient) {
      throw new Error("Wallet client not ready");
    }
    if (!contracts.callback.address) {
      throw new Error("Callback contract address is not configured");
    }
    if (!isAddress(token)) {
      throw new Error("Invalid token address");
    }
    if (amount <= 0n) {
      throw new Error("Approve amount must be greater than zero");
    }

    const simulation = await publicClient.simulateContract({
      account: address,
      address: token,
      abi: erc20Abi,
      functionName: "approve",
      args: [contracts.callback.address, amount],
    });

    return tx.runTx({
      publicClient,
      sendTx: async () => walletClient.writeContract(simulation.request),
      confirmations: 1,
      label: "approve",
    });
  };

  return {
    approve,
    txState: tx.state,
    txHash: tx.hash,
    txError: tx.error,
    resetTx: tx.reset,
  };
}
