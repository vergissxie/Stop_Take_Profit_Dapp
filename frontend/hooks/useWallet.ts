"use client";

import { useAccount, useChainId } from "wagmi";

export function useWallet() {
  const { address, isConnected, connector } = useAccount();
  const chainId = useChainId();

  return {
    connected: isConnected,
    address,
    chainId,
    connectorName: connector?.name,
  };
}
