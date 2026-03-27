export const CHAIN_IDS = {
  sepolia: 11155111,
  reactive: 5318007,
} as const;

export const CHAIN_CONFIG = {
  sepolia: {
    id: CHAIN_IDS.sepolia,
    name: "Sepolia",
    defaultRpcUrl: "https://rpc.sepolia.org",
  },
  reactive: {
    id: CHAIN_IDS.reactive,
    name: "Reactive",
    defaultRpcUrl: "https://rpc.reactive.network",
  },
} as const;
