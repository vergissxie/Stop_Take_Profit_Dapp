"use client";

import { useAccount, usePublicClient, useWalletClient } from "wagmi";
import { getAddress, parseAbi } from "viem";
import { contracts } from "@/lib/contracts";
import { callbackAbi } from "@dapp/types";
import { useTxLifecycle } from "./useTxLifecycle";

const pairAbi = parseAbi([
  "function token0() view returns (address)",
  "function token1() view returns (address)",
]);

const ownableReadAbi = parseAbi([
  "function owner() view returns (address)",
]);

const erc20ReadAbi = parseAbi([
  "function allowance(address owner, address spender) view returns (uint256)",
]);

const rescueAbi = parseAbi([
  "function rescueETH(uint256 amount)",
  "function rescueAllETH()",
  "function rescueERC20(address token, uint256 amount)",
  "function rescueAllERC20(address token)",
]);

type CreateOrderParams = {
  pair: `0x${string}`;
  sellToken0: boolean;
  amount: bigint;
  coefficient: bigint;
  threshold: bigint;
  orderType: 0 | 1;
};

type OrderIdParam = {
  orderId: bigint;
};

type RescueEthParam = {
  amount: bigint;
};

type RescueErc20Param = {
  token: `0x${string}`;
  amount: bigint;
};

export function useOrderWrites() {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const tx = useTxLifecycle();

  const assertReady = () => {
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
  };

  const assertOwnerAccess = async () => {
    const owner = await publicClient!.readContract({
      address: contracts.callback.address!,
      abi: ownableReadAbi,
      functionName: "owner",
    });

    if (getAddress(owner as `0x${string}`) !== getAddress(address!)) {
      throw new Error("Only callback contract owner can perform this action");
    }
  };

  const createOrder = async ({ pair, sellToken0, amount, coefficient, threshold, orderType }: CreateOrderParams) => {
    assertReady();
    if (amount <= 0n || coefficient <= 0n || threshold <= 0n) {
      throw new Error("amount/coefficient/threshold must be greater than zero");
    }
    await assertOwnerAccess();

    const [token0, token1] = await Promise.all([
      publicClient!.readContract({ address: pair, abi: pairAbi, functionName: "token0" }),
      publicClient!.readContract({ address: pair, abi: pairAbi, functionName: "token1" }),
    ]);
    const tokenSell = (sellToken0 ? token0 : token1) as `0x${string}`;

    const allowance = (await publicClient!.readContract({
      address: tokenSell,
      abi: erc20ReadAbi,
      functionName: "allowance",
      args: [address!, contracts.callback.address!],
    })) as bigint;

    if (allowance < amount) {
      throw new Error("Insufficient allowance for createStopOrder; please approve first");
    }

    const simulation = await publicClient!.simulateContract({
      account: address!,
      address: contracts.callback.address!,
      abi: callbackAbi,
      functionName: "createStopOrder",
      args: [pair, sellToken0, amount, coefficient, threshold, orderType],
    });

    return tx.runTx({
      publicClient: publicClient!,
      sendTx: async () => walletClient!.writeContract(simulation.request),
      confirmations: 1,
      label: "createStopOrder",
    });
  };

  const pauseOrder = async ({ orderId }: OrderIdParam) => {
    assertReady();
    await assertOwnerAccess();

    const simulation = await publicClient!.simulateContract({
      account: address!,
      address: contracts.callback.address!,
      abi: callbackAbi,
      functionName: "pauseStopOrder",
      args: [orderId],
    });

    return tx.runTx({
      publicClient: publicClient!,
      sendTx: async () => walletClient!.writeContract(simulation.request),
      confirmations: 1,
      label: "pauseStopOrder",
    });
  };

  const resumeOrder = async ({ orderId }: OrderIdParam) => {
    assertReady();
    await assertOwnerAccess();

    const simulation = await publicClient!.simulateContract({
      account: address!,
      address: contracts.callback.address!,
      abi: callbackAbi,
      functionName: "resumeStopOrder",
      args: [orderId],
    });

    return tx.runTx({
      publicClient: publicClient!,
      sendTx: async () => walletClient!.writeContract(simulation.request),
      confirmations: 1,
      label: "resumeStopOrder",
    });
  };

  const cancelOrder = async ({ orderId }: OrderIdParam) => {
    assertReady();
    await assertOwnerAccess();

    const simulation = await publicClient!.simulateContract({
      account: address!,
      address: contracts.callback.address!,
      abi: callbackAbi,
      functionName: "cancelStopOrder",
      args: [orderId],
    });

    return tx.runTx({
      publicClient: publicClient!,
      sendTx: async () => walletClient!.writeContract(simulation.request),
      confirmations: 1,
      label: "cancelStopOrder",
    });
  };

  const rescueEth = async ({ amount }: RescueEthParam) => {
    assertReady();
    await assertOwnerAccess();
    if (amount <= 0n) {
      throw new Error("Rescue ETH amount must be greater than zero");
    }

    const simulation = await publicClient!.simulateContract({
      account: address!,
      address: contracts.callback.address!,
      abi: rescueAbi,
      functionName: "rescueETH",
      args: [amount],
    });

    return tx.runTx({
      publicClient: publicClient!,
      sendTx: async () => walletClient!.writeContract(simulation.request),
      confirmations: 1,
      label: "rescueETH",
    });
  };

  const rescueAllEth = async () => {
    assertReady();
    await assertOwnerAccess();

    const simulation = await publicClient!.simulateContract({
      account: address!,
      address: contracts.callback.address!,
      abi: rescueAbi,
      functionName: "rescueAllETH",
    });

    return tx.runTx({
      publicClient: publicClient!,
      sendTx: async () => walletClient!.writeContract(simulation.request),
      confirmations: 1,
      label: "rescueAllETH",
    });
  };

  const rescueErc20 = async ({ token, amount }: RescueErc20Param) => {
    assertReady();
    await assertOwnerAccess();
    if (amount <= 0n) {
      throw new Error("Rescue ERC20 amount must be greater than zero");
    }

    const simulation = await publicClient!.simulateContract({
      account: address!,
      address: contracts.callback.address!,
      abi: rescueAbi,
      functionName: "rescueERC20",
      args: [token, amount],
    });

    return tx.runTx({
      publicClient: publicClient!,
      sendTx: async () => walletClient!.writeContract(simulation.request),
      confirmations: 1,
      label: "rescueERC20",
    });
  };

  const rescueAllErc20 = async (token: `0x${string}`) => {
    assertReady();
    await assertOwnerAccess();

    const simulation = await publicClient!.simulateContract({
      account: address!,
      address: contracts.callback.address!,
      abi: rescueAbi,
      functionName: "rescueAllERC20",
      args: [token],
    });

    return tx.runTx({
      publicClient: publicClient!,
      sendTx: async () => walletClient!.writeContract(simulation.request),
      confirmations: 1,
      label: "rescueAllERC20",
    });
  };

  return {
    createOrder,
    pauseOrder,
    resumeOrder,
    cancelOrder,
    rescueEth,
    rescueAllEth,
    rescueErc20,
    rescueAllErc20,
    txState: tx.state,
    txHash: tx.hash,
    txError: tx.error,
    resetTx: tx.reset,
  };
}
