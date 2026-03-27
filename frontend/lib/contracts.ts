import { getAddress } from "viem";
import { env } from "./env";

type Address = `0x${string}`;

const normalizeAddress = (value: string | undefined): Address | undefined => {
  if (!value) {
    return undefined;
  }
  return getAddress(value) as Address;
};

export const contracts = {
  callback: {
    address: normalizeAddress(env.callbackContract),
  },
  reactive: {
    address: normalizeAddress(env.reactiveContract),
  },
};
