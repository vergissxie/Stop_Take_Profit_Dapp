import { createPublicClient, http, parseAbi, parseAbiItem } from "viem";
import type { Prisma } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../db/prisma";

const callbackReadAbi = parseAbi([
  "function stopOrders(uint256) view returns (uint256 id, address pair, address tokenSell, address tokenBuy, uint256 amount, bool sellToken0, uint256 coefficient, uint256 threshold, uint8 orderType, uint8 status, uint256 createdAt, uint256 executedAt, uint8 retryCount, uint256 lastExecutionAttempt)",
]);

const callbackEventDefs = [
  {
    name: "StopOrderCreated",
    event: parseAbiItem(
      "event StopOrderCreated(address indexed pair, uint256 indexed orderId, bool sellToken0, address tokenSell, address tokenBuy, uint256 amount, uint256 coefficient, uint256 threshold, uint8 orderType)"
    ),
  },
  { name: "StopOrderExecuted", event: parseAbiItem("event StopOrderExecuted(address indexed pair, uint256 indexed orderId, address tokenSell, address tokenBuy, uint256 amountIn, uint256 amountOut)") },
  { name: "StopOrderCancelled", event: parseAbiItem("event StopOrderCancelled(uint256 indexed orderId)") },
  { name: "StopOrderPaused", event: parseAbiItem("event StopOrderPaused(uint256 indexed orderId)") },
  { name: "StopOrderResumed", event: parseAbiItem("event StopOrderResumed(uint256 indexed orderId)") },
] as const;

const reactiveEventDefs = [
  {
    name: "ExecutionTriggered",
    event: parseAbiItem("event ExecutionTriggered(uint256 indexed orderId, address indexed pair, bool priceConditionMet)"),
  },
  {
    name: "ThresholdCheck",
    event: parseAbiItem("event ThresholdCheck(uint256 indexed orderId, uint256 calculated, uint256 threshold, bool conditionMet, bool sellToken0)"),
  },
] as const;

const callbackClient = createPublicClient({ transport: http(env.sepoliaRpcUrl) });
const reactiveClient = createPublicClient({ transport: http(env.reactiveRpcUrl) });

const statusLabel: Record<number, string> = {
  0: "Active",
  1: "Paused",
  2: "Cancelled",
  3: "Executed",
  4: "Failed",
};

const orderTypeLabel: Record<number, string> = {
  0: "StopLoss",
  1: "TakeProfit",
};

const blockTimeCache = new Map<string, bigint>();

const normalizePayload = (value: unknown): Prisma.InputJsonValue => {
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (Array.isArray(value)) {
    return value.map(normalizePayload) as Prisma.InputJsonValue;
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const next: Record<string, Prisma.InputJsonValue> = {};
    for (const [k, v] of Object.entries(obj)) {
      next[k] = normalizePayload(v);
    }
    return next as Prisma.InputJsonValue;
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value === null) {
    return "null";
  }
  return String(value);
};

async function resolveBlockTimestamp(client: typeof callbackClient, blockNumber: bigint): Promise<bigint> {
  const key = blockNumber.toString();
  const cached = blockTimeCache.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const block = await client.getBlock({ blockNumber });
  blockTimeCache.set(key, block.timestamp);
  return block.timestamp;
}

async function getFromBlock(contract: string, latestBlock: bigint): Promise<bigint> {
  const last = await prisma.orderEvent.findFirst({
    where: { contract },
    orderBy: [{ blockNumber: "desc" }, { logIndex: "desc" }],
  });

  if (last) {
    return last.blockNumber + 1n;
  }

  return latestBlock > env.indexerLookbackBlocks ? latestBlock - env.indexerLookbackBlocks : 0n;
}

async function upsertSnapshotFromChain(orderId: bigint, statusOverride?: string) {
  const callback = env.callbackContract;
  if (!callback) {
    return;
  }

  const callbackLower = callback.toLowerCase();
  const id = `${callbackLower}:${orderId.toString()}`;

  try {
    const raw = (await callbackClient.readContract({
      address: callback,
      abi: callbackReadAbi,
      functionName: "stopOrders",
      args: [orderId],
    })) as [
      bigint,
      `0x${string}`,
      `0x${string}`,
      `0x${string}`,
      bigint,
      boolean,
      bigint,
      bigint,
      number,
      number,
      bigint,
      bigint,
      number,
      bigint,
    ];

    const nextStatus = statusOverride || statusLabel[raw[9]] || `Unknown(${raw[9]})`;
    const nextOrderType = orderTypeLabel[raw[8]] || `Unknown(${raw[8]})`;

    await prisma.orderSnapshot.upsert({
      where: { id },
      update: {
        pair: raw[1],
        sellToken0: raw[5],
        coefficient: raw[6].toString(),
        threshold: raw[7].toString(),
        orderType: nextOrderType,
        status: nextStatus,
      },
      create: {
        id,
        callback: callbackLower,
        orderId,
        pair: raw[1],
        sellToken0: raw[5],
        coefficient: raw[6].toString(),
        threshold: raw[7].toString(),
        orderType: nextOrderType,
        status: nextStatus,
      },
    });
  } catch {
    if (!statusOverride) {
      return;
    }

    await prisma.orderSnapshot.upsert({
      where: { id },
      update: { status: statusOverride },
      create: {
        id,
        callback: callbackLower,
        orderId,
        pair: "0x0000000000000000000000000000000000000000",
        sellToken0: true,
        coefficient: "0",
        threshold: "0",
        orderType: "Unknown",
        status: statusOverride,
      },
    });
  }
}

async function persistEvent(
  client: typeof callbackClient,
  chainId: number,
  contract: string,
  eventName: string,
  rawLog: unknown
) {
  const log = rawLog as {
    transactionHash?: `0x${string}` | null;
    logIndex?: number | null;
    blockNumber?: bigint | null;
    args?: unknown;
  };

  if (!log.transactionHash || log.blockNumber === undefined || log.blockNumber === null || log.logIndex === undefined || log.logIndex === null) {
    return;
  }

  const txHash = log.transactionHash;
  const logIndex = log.logIndex;
  const blockNumber = log.blockNumber;
  const blockTimestamp = await resolveBlockTimestamp(client, blockNumber);
  const id = `${txHash}:${logIndex}`;
  const payload = normalizePayload(log.args || {});
  const orderId = (log.args as { orderId?: bigint } | undefined)?.orderId;

  await prisma.orderEvent.upsert({
    where: { id },
    update: {
      payload,
      blockTimestamp,
      orderId,
    },
    create: {
      id,
      chainId,
      contract,
      eventName,
      txHash,
      logIndex,
      blockNumber,
      blockTimestamp,
      orderId,
      payload,
    },
  });
}

async function ingestCallbackEvents(address: `0x${string}`, fromBlock: bigint, toBlock: bigint) {
  const contract = address.toLowerCase();

  for (const def of callbackEventDefs) {
    let logs: Awaited<ReturnType<typeof callbackClient.getLogs>> = [];
    try {
      logs = await callbackClient.getLogs({
        address,
        event: def.event,
        fromBlock,
        toBlock,
      });
    } catch (err) {
      console.error(`[indexer] callback event fetch failed: ${def.name}`, err);
      continue;
    }

    for (const log of logs) {
      await persistEvent(callbackClient, env.sepoliaChainId, contract, def.name, log);

      const args = ((log as { args?: unknown }).args || {}) as {
        pair?: `0x${string}`;
        orderId?: bigint;
        sellToken0?: boolean;
        coefficient?: bigint;
        threshold?: bigint;
        orderType?: number;
      };
      const orderId = args.orderId;
      if (orderId === undefined) {
        continue;
      }

      if (def.name === "StopOrderCreated" && args.pair && args.sellToken0 !== undefined) {
        const snapshotId = `${contract}:${orderId.toString()}`;
        const nextOrderType = orderTypeLabel[Number(args.orderType ?? 0)] || `Unknown(${String(args.orderType ?? 0)})`;
        await prisma.orderSnapshot.upsert({
          where: { id: snapshotId },
          update: {
            pair: args.pair,
            sellToken0: args.sellToken0,
            coefficient: String(args.coefficient ?? 0n),
            threshold: String(args.threshold ?? 0n),
            orderType: nextOrderType,
            status: "Active",
          },
          create: {
            id: snapshotId,
            callback: contract,
            orderId,
            pair: args.pair,
            sellToken0: args.sellToken0,
            coefficient: String(args.coefficient ?? 0n),
            threshold: String(args.threshold ?? 0n),
            orderType: nextOrderType,
            status: "Active",
          },
        });
        continue;
      }

      if (def.name === "StopOrderPaused") {
        await upsertSnapshotFromChain(orderId, "Paused");
      }
      if (def.name === "StopOrderResumed") {
        await upsertSnapshotFromChain(orderId, "Active");
      }
      if (def.name === "StopOrderCancelled") {
        await upsertSnapshotFromChain(orderId, "Cancelled");
      }
      if (def.name === "StopOrderExecuted") {
        await upsertSnapshotFromChain(orderId, "Executed");
      }
    }
  }
}

async function ingestReactiveEvents(address: `0x${string}`, fromBlock: bigint, toBlock: bigint) {
  const contract = address.toLowerCase();

  for (const def of reactiveEventDefs) {
    let logs: Awaited<ReturnType<typeof reactiveClient.getLogs>> = [];
    try {
      logs = await reactiveClient.getLogs({
        address,
        event: def.event,
        fromBlock,
        toBlock,
      });
    } catch (err) {
      console.error(`[indexer] reactive event fetch failed: ${def.name}`, err);
      continue;
    }

    for (const log of logs) {
      await persistEvent(reactiveClient, env.reactiveChainId, contract, def.name, log);
    }
  }
}

let tickRunning = false;

async function runIndexerTick() {
  if (tickRunning) {
    console.log("[indexer] skip tick: previous tick still running");
    return;
  }

  tickRunning = true;

  try {
    if (env.callbackContract) {
      const latest = await callbackClient.getBlockNumber();
      const fromBlock = await getFromBlock(env.callbackContract.toLowerCase(), latest);
      if (fromBlock <= latest) {
        await ingestCallbackEvents(env.callbackContract, fromBlock, latest);
      }
    }

    if (env.reactiveContract) {
      const latest = await reactiveClient.getBlockNumber();
      const fromBlock = await getFromBlock(env.reactiveContract.toLowerCase(), latest);
      if (fromBlock <= latest) {
        await ingestReactiveEvents(env.reactiveContract, fromBlock, latest);
      }
    }

    const now = new Date().toISOString();
    console.log(`[indexer] tick ok at ${now}`);
  } finally {
    tickRunning = false;
  }
}

setInterval(() => {
  runIndexerTick().catch((err) => {
    console.error("[indexer] tick failed", err);
  });
}, env.indexerPollMs);

runIndexerTick().catch((err) => {
  console.error("[indexer] boot failed", err);
  // Keep process alive so it can recover automatically when DB/RPC becomes available.
});
