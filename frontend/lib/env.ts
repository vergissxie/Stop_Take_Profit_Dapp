type PublicEnv = {
  walletConnectProjectId: string;
  sepoliaRpcUrl: string;
  reactiveRpcUrl: string;
  readMode: "chain" | "backend";
  backendApiBaseUrl?: string;
  callbackContract?: `0x${string}`;
  reactiveContract?: `0x${string}`;
};

const asAddress = (value: string | undefined): `0x${string}` | undefined => {
  if (!value) {
    return undefined;
  }
  return value as `0x${string}`;
};

export const env: PublicEnv = {
  walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "demo-project-id",
  sepoliaRpcUrl: process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL || "https://rpc.sepolia.org",
  reactiveRpcUrl: process.env.NEXT_PUBLIC_REACTIVE_RPC_URL || "https://rpc.reactive.network",
  readMode: process.env.NEXT_PUBLIC_READ_MODE === "backend" ? "backend" : "chain",
  backendApiBaseUrl: process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL,
  callbackContract: asAddress(process.env.NEXT_PUBLIC_CALLBACK_CONTRACT),
  reactiveContract: asAddress(process.env.NEXT_PUBLIC_REACTIVE_CONTRACT),
};
