"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { parseAbiItem } from "viem";
import { useBlockNumber, usePublicClient, useReadContract } from "wagmi";
import { contracts } from "@/lib/contracts";
import { env } from "@/lib/env";
import { queryKeys } from "@/lib/queryKeys";
import { callbackAbi } from "@dapp/types";

const statusLabel: Record<number, string> = {
  0: "Active",
  1: "Paused",
  2: "Cancelled",
  3: "Executed",
  4: "Failed",
};

const typeLabel: Record<number, string> = {
  0: "StopLoss",
  1: "TakeProfit",
};

export type ReadOrder = {
  id: bigint;
  pair: `0x${string}`;
  tokenSell: `0x${string}`;
  tokenBuy: `0x${string}`;
  amount: bigint;
  sellToken0: boolean;
  coefficient: bigint;
  threshold: bigint;
  orderType: string;
  status: string;
  createdAt: bigint;
  executedAt: bigint;
};

type TimelineItem = {
  id: string;
  eventName: string;
  orderId?: bigint;
  blockNumber: bigint;
  txHash: `0x${string}`;
};

export type ReadMode = "chain" | "backend";
export type BackendStatus = "online" | "offline" | "checking" | "unconfigured";

type ReadOptions = {
  preferredReadMode?: ReadMode;
  backendApiBaseUrlOverride?: string;
};

export function useOrderReads(options?: ReadOptions) {
  const callbackAddress = contracts.callback.address;
  const reactiveAddress = contracts.reactive.address;
  const publicClient = usePublicClient();
  const [isOffline, setIsOffline] = useState(false);
  const [forceChainFallback, setForceChainFallback] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const syncOnlineState = () => {
      setIsOffline(!window.navigator.onLine);
    };

    syncOnlineState();
    window.addEventListener("online", syncOnlineState);
    window.addEventListener("offline", syncOnlineState);
    return () => {
      window.removeEventListener("online", syncOnlineState);
      window.removeEventListener("offline", syncOnlineState);
    };
  }, []);

  const fetchWithTimeout = async (input: string, timeoutMs = 8000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    try {
      return await fetch(input, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  const backendApiBaseUrl = (options?.backendApiBaseUrlOverride || env.backendApiBaseUrl || "").trim();
  const backendConfigured = Boolean(backendApiBaseUrl);

  const backendHealthQuery = useQuery({
    queryKey: ["backend-health", backendApiBaseUrl],
    enabled: backendConfigured && !isOffline,
    queryFn: async () => {
      const response = await fetchWithTimeout(`${backendApiBaseUrl}/health`, 5000);
      if (!response.ok) {
        throw new Error(`Backend health request failed: ${response.status}`);
      }
      return true;
    },
    refetchInterval: 15_000,
    retry: 1,
    retryDelay: 1500,
  });

  const backendStatus: BackendStatus = !backendConfigured
    ? "unconfigured"
    : isOffline
      ? "offline"
      : backendHealthQuery.isLoading
        ? "checking"
        : backendHealthQuery.isSuccess
          ? "online"
          : "offline";

  const backendReady = backendStatus === "online";
  const readMode = options?.preferredReadMode || env.readMode;
  const shouldUseBackendTimeline = readMode === "backend" && backendReady && !forceChainFallback && !isOffline;
  const effectiveReadMode: ReadMode = shouldUseBackendTimeline ? "backend" : "chain";

  const { data: latestBlock } = useBlockNumber({ watch: true });

  const { data: allOrderIds, isLoading: idsLoading } = useReadContract({
    address: callbackAddress,
    abi: callbackAbi,
    functionName: "getAllOrders",
    query: {
      enabled: Boolean(callbackAddress),
      refetchInterval: 12_000,
    },
  });

  const { data: activeOrderIds, isLoading: activeLoading } = useReadContract({
    address: callbackAddress,
    abi: callbackAbi,
    functionName: "getActiveOrders",
    query: {
      enabled: Boolean(callbackAddress),
      refetchInterval: 12_000,
    },
  });

  const normalizedIds = useMemo(() => {
    if (!allOrderIds) {
      return [] as bigint[];
    }
    return (allOrderIds as bigint[]).slice().sort((a, b) => Number(b - a));
  }, [allOrderIds]);

  const fromBlock = useMemo(() => {
    if (!latestBlock) {
      return 0n;
    }
    return latestBlock > 2000n ? latestBlock - 2000n : 0n;
  }, [latestBlock]);

  const ordersQuery = useQuery({
    queryKey: queryKeys.orderDetails(normalizedIds),
    enabled: Boolean(publicClient && callbackAddress && normalizedIds.length),
    queryFn: async () => {
      const client = publicClient;
      if (!client || !callbackAddress) {
        return [] as ReadOrder[];
      }

      const items = await Promise.all(
        normalizedIds.map(async (id) => {
          const raw = (await client.readContract({
            address: callbackAddress,
            abi: callbackAbi,
            functionName: "stopOrders",
            args: [id],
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
            bigint
          ];

          return {
            id: raw[0],
            pair: raw[1],
            tokenSell: raw[2],
            tokenBuy: raw[3],
            amount: raw[4],
            sellToken0: raw[5],
            coefficient: raw[6],
            threshold: raw[7],
            orderType: typeLabel[raw[8]] || `Unknown(${raw[8]})`,
            status: statusLabel[raw[9]] || `Unknown(${raw[9]})`,
            createdAt: raw[10],
            executedAt: raw[11],
          } satisfies ReadOrder;
        })
      );
      return items;
    },
    refetchInterval: 12_000,
  });

  const timelineQuery = useQuery({
    queryKey: queryKeys.timeline(fromBlock),
    enabled: Boolean(publicClient && (callbackAddress || reactiveAddress) && !shouldUseBackendTimeline),
    queryFn: async () => {
      const client = publicClient;
      if (!client) {
        return [] as TimelineItem[];
      }

      const logs: TimelineItem[] = [];

      if (callbackAddress) {
        const callbackEvents = [
          parseAbiItem(
            "event StopOrderCreated(address indexed pair, uint256 indexed orderId, bool sellToken0, address tokenSell, address tokenBuy, uint256 amount, uint256 coefficient, uint256 threshold, uint8 orderType)"
          ),
          parseAbiItem(
            "event StopOrderExecuted(address indexed pair, uint256 indexed orderId, address tokenSell, address tokenBuy, uint256 amountIn, uint256 amountOut)"
          ),
          parseAbiItem("event StopOrderCancelled(uint256 indexed orderId)"),
          parseAbiItem("event StopOrderPaused(uint256 indexed orderId)"),
          parseAbiItem("event StopOrderResumed(uint256 indexed orderId)"),
        ];

        for (const event of callbackEvents) {
          let eventLogs: Awaited<ReturnType<typeof publicClient.getLogs>> = [];
          try {
            eventLogs = await publicClient!.getLogs({
              address: callbackAddress,
              event,
              fromBlock,
              toBlock: "latest",
            });
          } catch {
            // Keep timeline resilient: skip one event stream instead of failing the whole page.
            continue;
          }
          for (const log of eventLogs) {
            if (!log.transactionHash) {
              continue;
            }
            logs.push({
              id: `${log.transactionHash}-${log.logIndex}`,
              eventName: event.name,
              orderId: ((log as { args?: { orderId?: bigint } }).args || {}).orderId,
              blockNumber: log.blockNumber || 0n,
              txHash: log.transactionHash,
            });
          }
        }
      }

      if (reactiveAddress) {
        const reactiveEvents = [
          parseAbiItem("event ExecutionTriggered(uint256 indexed orderId, address indexed pair, bool priceConditionMet)"),
          parseAbiItem("event ThresholdCheck(uint256 indexed orderId, uint256 calculated, uint256 threshold, bool conditionMet, bool sellToken0)"),
        ];

        for (const event of reactiveEvents) {
          let eventLogs: Awaited<ReturnType<typeof publicClient.getLogs>> = [];
          try {
            eventLogs = await publicClient!.getLogs({
              address: reactiveAddress,
              event,
              fromBlock,
              toBlock: "latest",
            });
          } catch {
            // Keep timeline resilient: skip one event stream instead of failing the whole page.
            continue;
          }

          for (const log of eventLogs) {
            if (!log.transactionHash) {
              continue;
            }
            logs.push({
              id: `${log.transactionHash}-${log.logIndex}`,
              eventName: event.name,
              orderId: ((log as { args?: { orderId?: bigint } }).args || {}).orderId,
              blockNumber: log.blockNumber || 0n,
              txHash: log.transactionHash,
            });
          }
        }
      }

      return logs.sort((a, b) => Number(b.blockNumber - a.blockNumber)).slice(0, 80);
    },
    refetchInterval: 15_000,
  });

  const backendTimelineQuery = useInfiniteQuery({
    queryKey: [...queryKeys.timeline(fromBlock), "backend-history"],
    enabled: shouldUseBackendTimeline,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const historyResponse = await fetchWithTimeout(`${backendApiBaseUrl}/events/history?page=${pageParam}&pageSize=120`);

      // Compatibility path: older backend versions only expose /events/recent.
      if (historyResponse.status === 404) {
        const recentResponse = await fetchWithTimeout(`${backendApiBaseUrl}/events/recent`);
        if (!recentResponse.ok) {
          throw new Error(`Backend timeline request failed: ${recentResponse.status}`);
        }

        const recentData = (await recentResponse.json()) as {
          items: Array<{
            id: string;
            eventName: string;
            txHash: `0x${string}`;
            blockNumber: string;
            orderId?: string;
          }>;
        };

        const items = recentData.items.map((item) => ({
          id: item.id,
          eventName: item.eventName,
          txHash: item.txHash,
          blockNumber: BigInt(item.blockNumber),
          orderId: item.orderId ? BigInt(item.orderId) : undefined,
        })) satisfies TimelineItem[];

        return {
          items,
          page: 1,
          hasMore: false,
        };
      }

      if (!historyResponse.ok) {
        throw new Error(`Backend timeline request failed: ${historyResponse.status}`);
      }

      const historyData = (await historyResponse.json()) as {
        page: number;
        pageSize: number;
        total: number;
        hasMore: boolean;
        items: Array<{
          id: string;
          eventName: string;
          txHash: `0x${string}`;
          blockNumber: string;
          orderId?: string;
        }>;
      };

      const items = historyData.items.map((item) => ({
        id: item.id,
        eventName: item.eventName,
        txHash: item.txHash,
        blockNumber: BigInt(item.blockNumber),
        orderId: item.orderId ? BigInt(item.orderId) : undefined,
      })) satisfies TimelineItem[];

      return {
        items,
        page: historyData.page,
        hasMore: historyData.hasMore,
      };
    },
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.page + 1 : undefined),
    refetchInterval: 15_000,
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
  });

  useEffect(() => {
    if (readMode !== "backend") {
      setForceChainFallback(false);
      return;
    }

    if (backendTimelineQuery.isError) {
      setForceChainFallback(true);
    }
  }, [backendTimelineQuery.isError, readMode]);

  const backendProbeQuery = useQuery({
    queryKey: ["backend-probe", backendApiBaseUrl],
    enabled: readMode === "backend" && backendConfigured && forceChainFallback && !isOffline,
    queryFn: async () => {
      const response = await fetchWithTimeout(`${backendApiBaseUrl}/health`, 5000);
      if (!response.ok) {
        throw new Error(`Backend probe failed: ${response.status}`);
      }
      return true;
    },
    refetchInterval: 20_000,
    retry: 0,
  });

  useEffect(() => {
    if (backendProbeQuery.data) {
      setForceChainFallback(false);
    }
  }, [backendProbeQuery.data]);

  const backendTimelineItems =
    backendTimelineQuery.data?.pages
      .flatMap((page) => page.items)
      .sort((a, b) => Number(b.blockNumber - a.blockNumber)) || [];

  const timeline = shouldUseBackendTimeline ? backendTimelineItems : timelineQuery.data || [];
  const timelineIsLoading = shouldUseBackendTimeline ? backendTimelineQuery.isLoading : timelineQuery.isLoading;
  const timelineIsError = shouldUseBackendTimeline ? backendTimelineQuery.isError : timelineQuery.isError;
  const timelineError = shouldUseBackendTimeline ? backendTimelineQuery.error : timelineQuery.error;
  const ordersIsLoading = idsLoading || activeLoading || ordersQuery.isLoading;
  const ordersIsError = ordersQuery.isError;
  const ordersError = ordersQuery.error;

  return {
    callbackAddress,
    reactiveAddress,
    readMode,
    effectiveReadMode,
    backendReady,
    backendStatus,
    backendApiBaseUrl,
    allOrderIds: (allOrderIds as bigint[]) || [],
    activeOrderIds: (activeOrderIds as bigint[]) || [],
    orders: ordersQuery.data || [],
    timeline,
    timelineHasMore: shouldUseBackendTimeline ? Boolean(backendTimelineQuery.hasNextPage) : false,
    timelineIsFetchingMore: shouldUseBackendTimeline ? backendTimelineQuery.isFetchingNextPage : false,
    loadMoreTimeline: async () => {
      if (!shouldUseBackendTimeline || !backendTimelineQuery.hasNextPage || backendTimelineQuery.isFetchingNextPage) {
        return;
      }
      await backendTimelineQuery.fetchNextPage();
    },
    timelineSource: shouldUseBackendTimeline ? "backend" : "chain",
    fallbackReason: isOffline ? "offline" : forceChainFallback ? "backend_error" : backendStatus === "offline" ? "backend_error" : undefined,
    isLoading: ordersIsLoading || timelineIsLoading,
    isError: ordersIsError,
    error: ordersError,
    ordersIsLoading,
    ordersIsError,
    ordersError,
    timelineIsLoading,
    timelineIsError,
    timelineError,
  };
}
