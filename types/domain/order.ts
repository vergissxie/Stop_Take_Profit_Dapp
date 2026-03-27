export type OrderType = "StopLoss" | "TakeProfit";

export type OrderStatus =
  | "Active"
  | "Paused"
  | "Cancelled"
  | "Executed"
  | "Failed";

export interface StopOrder {
  id: bigint;
  pair: string;
  tokenSell: string;
  tokenBuy: string;
  amount: bigint;
  sellToken0: boolean;
  coefficient: bigint;
  threshold: bigint;
  orderType: OrderType;
  status: OrderStatus;
  createdAt: bigint;
  executedAt: bigint;
}
