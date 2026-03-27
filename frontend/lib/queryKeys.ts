export const queryKeys = {
  orders: ["orders"] as const,
  activeOrders: ["active-orders"] as const,
  orderDetails: (ids: readonly bigint[]) => ["order-details", ids.map((v) => v.toString()).join(",")] as const,
  pairOrders: (pair: string) => ["pair-orders", pair] as const,
  timeline: (fromBlock: bigint) => ["timeline", fromBlock.toString()] as const,
};
