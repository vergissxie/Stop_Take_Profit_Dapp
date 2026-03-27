import { createPublicClient, http } from "viem";
import { env } from "./env";
import { supportedChains } from "./wagmiConfig";

const sepolia = supportedChains[0];
const reactive = supportedChains[1];

export const viemClients = {
  sepolia: createPublicClient({
    chain: sepolia,
    transport: http(env.sepoliaRpcUrl),
  }),
  reactive: createPublicClient({
    chain: reactive,
    transport: http(env.reactiveRpcUrl),
  }),
};
