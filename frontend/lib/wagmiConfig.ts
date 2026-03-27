import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { http } from "viem";
import { defineChain } from "viem";
import { sepolia } from "wagmi/chains";
import { env } from "./env";

const reactive = defineChain({
  id: 5318007,
  name: "Reactive",
  nativeCurrency: {
    name: "Reactive",
    symbol: "REACT",
    decimals: 18,
  },
  rpcUrls: {
    default: { http: [env.reactiveRpcUrl] },
  },
  blockExplorers: {
    default: { name: "Reactive Explorer", url: "https://explorer.reactive.network" },
  },
  testnet: true,
});

export const supportedChains = [sepolia, reactive] as const;

export const wagmiConfig = getDefaultConfig({
  appName: "Stop Take DApp",
  projectId: env.walletConnectProjectId,
  chains: supportedChains,
  transports: {
    [sepolia.id]: http(env.sepoliaRpcUrl),
    [reactive.id]: http(env.reactiveRpcUrl),
  },
  ssr: false,
});
