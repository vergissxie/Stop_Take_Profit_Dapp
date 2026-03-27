import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const backendRootFromFile = path.resolve(__dirname, "../../");
const repoRootFromFile = path.resolve(backendRootFromFile, "../");

const envCandidates = [
  path.resolve(backendRootFromFile, ".env.local"),
  path.resolve(backendRootFromFile, ".env"),
  path.resolve(repoRootFromFile, ".env.local"),
  path.resolve(repoRootFromFile, ".env"),
  path.resolve(backendRootFromFile, ".env.example"),
];

for (const filePath of envCandidates) {
  if (fs.existsSync(filePath)) {
    dotenv.config({ path: filePath, override: false });
  }
}

type BackendEnv = {
  port: number;
  databaseUrl: string;
  sepoliaRpcUrl: string;
  reactiveRpcUrl: string;
  sepoliaChainId: number;
  reactiveChainId: number;
  indexerPollMs: number;
  indexerLookbackBlocks: bigint;
  callbackContract?: `0x${string}`;
  reactiveContract?: `0x${string}`;
};

const toAddress = (value: string | undefined): `0x${string}` | undefined => {
  if (!value) {
    return undefined;
  }
  return value as `0x${string}`;
};

export const env: BackendEnv = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || "",
  sepoliaRpcUrl: process.env.SEPOLIA_RPC_URL || "https://rpc.sepolia.org",
  reactiveRpcUrl: process.env.REACTIVE_RPC_URL || "https://rpc.reactive.network",
  sepoliaChainId: Number(process.env.SEPOLIA_CHAIN_ID || 11155111),
  reactiveChainId: Number(process.env.REACTIVE_CHAIN_ID || 5318007),
  indexerPollMs: Number(process.env.INDEXER_POLL_MS || 15000),
  indexerLookbackBlocks: BigInt(process.env.INDEXER_LOOKBACK_BLOCKS || "4000"),
  callbackContract: toAddress(process.env.CALLBACK_CONTRACT),
  reactiveContract: toAddress(process.env.REACTIVE_CONTRACT),
};
