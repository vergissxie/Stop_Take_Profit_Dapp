import callbackAbiJson from "../abi/UniswapDemoStopTakeProfitCallback.abi.json";
import reactiveAbiJson from "../abi/UniswapDemoStopTakeProfitReactive.abi.json";

export const callbackAbi = callbackAbiJson;
export const reactiveAbi = reactiveAbiJson;

export type StopOrderType = 0 | 1; // 0: StopLoss, 1: TakeProfit
export type StopOrderStatus = 0 | 1 | 2 | 3 | 4; // Active, Paused, Cancelled, Executed, Failed

export type ContractName = "callback" | "reactive";

export const frozenAbiFiles = {
  callback: "types/abi/UniswapDemoStopTakeProfitCallback.abi.json",
  reactive: "types/abi/UniswapDemoStopTakeProfitReactive.abi.json",
} as const;
