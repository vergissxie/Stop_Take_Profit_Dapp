"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useEffect, useMemo, useState } from "react";
import { isAddress } from "viem";
import { useApproveFlow } from "@/hooks/useApproveFlow";
import { useOrderReads, type ReadMode } from "@/hooks/useOrderReads";
import { useOrderWrites } from "@/hooks/useOrderWrites";
import { env } from "@/lib/env";
import { useWallet } from "@/hooks/useWallet";

const shortAddr = (value?: string) => {
  if (!value) {
    return "未配置";
  }
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
};

const isPositiveInteger = (value: string) => /^\d+$/.test(value) && BigInt(value) > 0n;

const parsePositiveBigInt = (value: string, field: string): bigint => {
  if (!isPositiveInteger(value)) {
    throw new Error(`${field} 必须是正整数`);
  }
  return BigInt(value);
};

const orderStatusTheme: Record<string, { card: string; badge: string }> = {
  Active: {
    card: "border-l-emerald-400/70",
    badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  Paused: {
    card: "border-l-amber-400/70",
    badge: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  Executed: {
    card: "border-l-sky-400/70",
    badge: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  },
  Cancelled: {
    card: "border-l-zinc-500/70",
    badge: "border-zinc-600 bg-zinc-800 text-zinc-300",
  },
  Failed: {
    card: "border-l-rose-400/70",
    badge: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  },
  default: {
    card: "border-l-zinc-500/70",
    badge: "border-zinc-600 bg-zinc-800 text-zinc-300",
  },
};

export default function HomePage() {
  const [mounted, setMounted] = useState(false);
  const [selectedReadMode, setSelectedReadMode] = useState<ReadMode>(env.readMode);
  const [backendApiInput, setBackendApiInput] = useState(env.backendApiBaseUrl || "");
  const wallet = useWallet();
  const {
    callbackAddress,
    reactiveAddress,
    readMode,
    effectiveReadMode,
    backendReady,
    backendStatus,
    orders,
    activeOrderIds,
    timeline,
    timelineHasMore,
    timelineIsFetchingMore,
    loadMoreTimeline,
    timelineSource,
    fallbackReason,
    ordersIsLoading,
    ordersIsError,
    ordersError,
    timelineIsError,
    timelineError,
  } = useOrderReads({
    preferredReadMode: selectedReadMode,
    backendApiBaseUrlOverride: backendApiInput,
  });
  const approveFlow = useApproveFlow();
  const orderWrites = useOrderWrites();
  const [uiError, setUiError] = useState<string | undefined>(undefined);
  const [uiNotice, setUiNotice] = useState<string | undefined>(undefined);
  const [copiedKey, setCopiedKey] = useState<string | undefined>(undefined);

  const [approveToken, setApproveToken] = useState("");
  const [approveAmount, setApproveAmount] = useState("");

  const [pair, setPair] = useState("");
  const [sellToken0, setSellToken0] = useState(true);
  const [amount, setAmount] = useState("");
  const [coefficient, setCoefficient] = useState("");
  const [threshold, setThreshold] = useState("");
  const [orderType, setOrderType] = useState<"0" | "1">("0");
  const [rescueEthAmount, setRescueEthAmount] = useState("");
  const [rescueToken, setRescueToken] = useState("");
  const [rescueTokenAmount, setRescueTokenAmount] = useState("");
  const walletConnected = mounted && wallet.connected;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const savedMode = window.localStorage.getItem("readMode");
    const savedBackendApi = window.localStorage.getItem("backendApiBaseUrl");
    if (savedMode === "chain" || savedMode === "backend") {
      setSelectedReadMode(savedMode);
    }
    if (savedBackendApi) {
      setBackendApiInput(savedBackendApi);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem("readMode", selectedReadMode);
  }, [selectedReadMode]);

  useEffect(() => {
    window.localStorage.setItem("backendApiBaseUrl", backendApiInput);
  }, [backendApiInput]);

  useEffect(() => {
    if (!uiNotice) {
      return;
    }

    const timer = setTimeout(() => {
      setUiNotice(undefined);
    }, 3500);

    return () => clearTimeout(timer);
  }, [uiNotice]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const metricApiBase = backendApiInput || env.backendApiBaseUrl;
    if (!metricApiBase) {
      return;
    }

    const onTxMetric = (event: Event) => {
      const custom = event as CustomEvent<{
        label: string;
        status: "success" | "failed" | "replaced";
        txHash?: `0x${string}`;
        durationMs: number;
        reason?: string;
      }>;

      fetch(`${metricApiBase}/metrics/tx`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(custom.detail),
      }).catch(() => {
        // Ignore metric upload failure; it should never block user operations.
      });
    };

    window.addEventListener("dapp:tx-metric", onTxMetric as EventListener);
    return () => {
      window.removeEventListener("dapp:tx-metric", onTxMetric as EventListener);
    };
  }, [backendApiInput]);

  const statusSummary = useMemo(() => {
    return orders.reduce<Record<string, number>>((acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + 1;
      return acc;
    }, {});
  }, [orders]);

  const createdOrderRankMap = useMemo(() => {
    const sorted = [...orders].sort((a, b) => (a.createdAt === b.createdAt ? Number(a.id - b.id) : a.createdAt < b.createdAt ? -1 : 1));
    const map = new Map<string, number>();
    sorted.forEach((order, idx) => {
      map.set(order.id.toString(), idx + 1);
    });
    return map;
  }, [orders]);

  const executedOrderRankMap = useMemo(() => {
    const sorted = [...orders]
      .filter((o) => o.executedAt > 0n)
      .sort((a, b) => (a.executedAt === b.executedAt ? Number(a.id - b.id) : a.executedAt < b.executedAt ? -1 : 1));
    const map = new Map<string, number>();
    sorted.forEach((order, idx) => {
      map.set(order.id.toString(), idx + 1);
    });
    return map;
  }, [orders]);

  const statusBreakdown = useMemo(() => {
    const total = orders.length;
    return Object.entries(statusSummary)
      .sort((a, b) => b[1] - a[1])
      .map(([status, count]) => ({
        status,
        count,
        ratio: total > 0 ? Math.round((count / total) * 100) : 0,
      }));
  }, [orders.length, statusSummary]);

  const txExplorerBase = wallet.chainId === 11155111 ? "https://sepolia.etherscan.io/tx/" : undefined;

  const copyText = async (key: string, value?: string) => {
    if (!value) {
      setUiError("地址未配置，无法复制");
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? undefined : prev));
      }, 1400);
    } catch (e) {
      setUiError(e instanceof Error ? e.message : "复制失败");
    }
  };

  const copyAddress = (key: string, value?: string) => copyText(key, value);

  const createValidation = useMemo(() => {
    const errors: string[] = [];
    if (!walletConnected) {
      errors.push("请先连接钱包");
    }
    if (!isAddress(pair)) {
      errors.push("Pair 地址格式错误");
    }
    if (!isPositiveInteger(amount || "")) {
      errors.push("amount 必须是正整数");
    }
    if (!isPositiveInteger(coefficient || "")) {
      errors.push("coefficient 必须是正整数");
    }
    if (!isPositiveInteger(threshold || "")) {
      errors.push("threshold 必须是正整数");
    }
    return errors;
  }, [amount, coefficient, pair, threshold, walletConnected]);

  const approveValidation = useMemo(() => {
    if (!walletConnected) {
      return "请先连接钱包";
    }
    if (!isAddress(approveToken)) {
      return "Approve token 地址格式错误";
    }
    if (!isPositiveInteger(approveAmount)) {
      return "Approve amount 必须是正整数";
    }
    return undefined;
  }, [walletConnected, approveAmount, approveToken]);

  const rescueEthValidation = useMemo(() => {
    if (!walletConnected) {
      return "请先连接钱包";
    }
    if (!isPositiveInteger(rescueEthAmount)) {
      return "ETH amount 必须是正整数";
    }
    return undefined;
  }, [rescueEthAmount, walletConnected]);

  const rescueErc20Validation = useMemo(() => {
    if (!walletConnected) {
      return "请先连接钱包";
    }
    if (!isAddress(rescueToken)) {
      return "Token 地址格式错误";
    }
    if (!isPositiveInteger(rescueTokenAmount)) {
      return "Token amount 必须是正整数";
    }
    return undefined;
  }, [rescueToken, rescueTokenAmount, walletConnected]);

  const isAnyWriting =
    orderWrites.txState === "pending" ||
    orderWrites.txState === "signing" ||
    approveFlow.txState === "pending" ||
    approveFlow.txState === "signing";

  const submitApprove = async () => {
    setUiError(undefined);
    if (approveValidation) {
      setUiError(approveValidation);
      return;
    }
    try {
      await approveFlow.approve({
        token: approveToken as `0x${string}`,
        amount: parsePositiveBigInt(approveAmount, "Approve amount"),
      });
    } catch (e) {
      setUiError(e instanceof Error ? e.message : "Approve failed");
    }
  };

  const submitCreateOrder = async () => {
    setUiError(undefined);
    if (createValidation.length > 0) {
      setUiError(createValidation[0]);
      return;
    }

    try {
      await orderWrites.createOrder({
        pair: pair as `0x${string}`,
        sellToken0,
        amount: BigInt(amount),
        coefficient: BigInt(coefficient),
        threshold: BigInt(threshold),
        orderType: Number(orderType) as 0 | 1,
      });
    } catch (e) {
      setUiError(e instanceof Error ? e.message : "Create order failed");
    }
  };

  const performOrderAction = async (kind: "pause" | "resume" | "cancel", orderId: bigint) => {
    setUiError(undefined);
    try {
      if (kind === "pause") {
        await orderWrites.pauseOrder({ orderId });
      }
      if (kind === "resume") {
        await orderWrites.resumeOrder({ orderId });
      }
      if (kind === "cancel") {
        await orderWrites.cancelOrder({ orderId });
      }
    } catch (e) {
      setUiError(e instanceof Error ? e.message : "Order action failed");
    }
  };

  const submitRescueEth = async () => {
    setUiError(undefined);
    if (rescueEthValidation) {
      setUiError(rescueEthValidation);
      return;
    }
    try {
      await orderWrites.rescueEth({ amount: parsePositiveBigInt(rescueEthAmount, "ETH amount") });
    } catch (e) {
      setUiError(e instanceof Error ? e.message : "Rescue ETH failed");
    }
  };

  const submitRescueAllEth = async () => {
    setUiError(undefined);
    try {
      await orderWrites.rescueAllEth();
    } catch (e) {
      setUiError(e instanceof Error ? e.message : "Rescue all ETH failed");
    }
  };

  const submitRescueErc20 = async () => {
    setUiError(undefined);
    if (rescueErc20Validation) {
      setUiError(rescueErc20Validation);
      return;
    }
    try {
      await orderWrites.rescueErc20({
        token: rescueToken as `0x${string}`,
        amount: parsePositiveBigInt(rescueTokenAmount, "Token amount"),
      });
    } catch (e) {
      setUiError(e instanceof Error ? e.message : "Rescue ERC20 failed");
    }
  };

  const submitRescueAllErc20 = async () => {
    setUiError(undefined);
    try {
      await orderWrites.rescueAllErc20(rescueToken as `0x${string}`);
    } catch (e) {
      setUiError(e instanceof Error ? e.message : "Rescue all ERC20 failed");
    }
  };

  const emergencyRollbackToChain = () => {
    setSelectedReadMode("chain");
    setUiError(undefined);
    setUiNotice("已切换到链上直读模式（应急回滚，可随时切回）");
  };

  const fillCreateDemoValues = () => {
    setPair("0x0000000000000000000000000000000000000000");
    setSellToken0(true);
    setAmount("1000000");
    setCoefficient("1000");
    setThreshold("1000");
    setOrderType("0");
    setUiNotice("已填充示例参数，请替换为真实 Pair 地址后提交");
  };

  const clearCreateForm = () => {
    setPair("");
    setSellToken0(true);
    setAmount("");
    setCoefficient("");
    setThreshold("");
    setOrderType("0");
  };

  return (
    <div className="min-h-screen bg-zinc-950 pb-20 text-zinc-300 selection:bg-sky-500/30">
      <header className="sticky top-0 z-40 border-b border-white/5 bg-zinc-950/80 px-6 py-4 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-sky-500" />
              Stop/Take <span className="text-sky-400">DApp</span>
            </h1>
            <p className="mt-1 text-xs text-zinc-500">链上订单总览与事件时间线</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/10 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300">
              钱包: {mounted && wallet.connected ? shortAddr(wallet.address) : "未连接"}
            </span>
            <span className="rounded-full border border-white/10 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300">
              读取: {effectiveReadMode === "backend" ? "后端时间线" : "链上直读"}
            </span>
            <span
              className={`rounded-full border px-2.5 py-1 text-xs ${
                backendStatus === "online"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : backendStatus === "checking"
                    ? "border-sky-500/30 bg-sky-500/10 text-sky-300"
                    : backendStatus === "unconfigured"
                      ? "border-zinc-700 bg-zinc-900 text-zinc-400"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-300"
              }`}
            >
              后端: {backendStatus === "online" ? "在线" : backendStatus === "checking" ? "检测中" : backendStatus === "unconfigured" ? "未配置" : "离线"}
            </span>
            <span
              className={`rounded-full border px-2.5 py-1 text-xs ${
                isAnyWriting ? "border-sky-500/30 bg-sky-500/10 text-sky-300" : "border-white/10 bg-zinc-900 text-zinc-400"
              }`}
            >
              队列: {isAnyWriting ? "处理中" : "空闲"}
            </span>
            <ConnectButton />
          </div>
        </div>

        <div className="mx-auto mt-3 flex w-full max-w-6xl flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-zinc-900 px-2 py-1.5">
            <select
              value={readMode}
              onChange={(e) => {
                setSelectedReadMode((e.target.value as ReadMode) || "chain");
                setUiNotice(undefined);
                setUiError(undefined);
              }}
              className="rounded bg-zinc-900 px-2 py-1 text-zinc-200 outline-none"
            >
              <option value="chain">链上直读</option>
              <option value="backend">后端时间线</option>
            </select>
            <button
              type="button"
              onClick={emergencyRollbackToChain}
              className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-amber-300"
            >
              应急回滚
            </button>
            <button
              type="button"
              onClick={() => copyText("wallet", wallet.address)}
              disabled={!mounted || !wallet.address}
              className="rounded border border-white/10 bg-zinc-900 px-2 py-1 text-zinc-300 disabled:opacity-50"
            >
              {copiedKey === "wallet" ? "钱包已复制" : "复制钱包地址"}
            </button>
          </div>

          <div className="flex flex-1 items-center gap-2 rounded-lg border border-white/10 bg-zinc-900 px-2 py-1.5">
            <span className="text-zinc-500">后端 API:</span>
            <input
              value={backendApiInput}
              onChange={(e) => setBackendApiInput(e.target.value.trim())}
              placeholder="http://localhost:4000"
              className="w-full bg-transparent text-zinc-300 outline-none placeholder:text-zinc-600"
            />
            {backendApiInput ? (
              <button
                type="button"
                onClick={() => copyText("backend-api", backendApiInput)}
                className="rounded border border-white/10 bg-zinc-800 px-2 py-1 text-zinc-300"
              >
                {copiedKey === "backend-api" ? "已复制" : "复制"}
              </button>
            ) : null}
          </div>
        </div>

        {readMode === "backend" && !backendReady ? (
          <p className="mx-auto mt-2 w-full max-w-6xl text-xs text-amber-300">后端模式已选择，但当前不可用，已自动回退到链上直读。</p>
        ) : null}
      </header>

      <main className="mx-auto mt-8 flex w-full max-w-6xl flex-col gap-6 px-6">
        {uiError ? (
          <section className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{uiError}</section>
        ) : null}
        {uiNotice ? (
          <section className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-300">{uiNotice}</section>
        ) : null}

        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-5">
            <p className="text-xs uppercase tracking-[0.14em] text-zinc-500">Callback Contract</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="font-mono text-sm text-zinc-200">{shortAddr(callbackAddress)}</p>
              <button
                type="button"
                onClick={() => copyText("callback", callbackAddress)}
                disabled={!callbackAddress}
                className="rounded border border-white/10 bg-zinc-800 px-2 py-1 text-xs text-zinc-300 disabled:opacity-50"
              >
                {copiedKey === "callback" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-5">
            <p className="text-xs uppercase tracking-[0.14em] text-zinc-500">Reactive Contract</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="font-mono text-sm text-zinc-200">{shortAddr(reactiveAddress)}</p>
              <button
                type="button"
                onClick={() => copyText("reactive", reactiveAddress)}
                disabled={!reactiveAddress}
                className="rounded border border-white/10 bg-zinc-800 px-2 py-1 text-xs text-zinc-300 disabled:opacity-50"
              >
                {copiedKey === "reactive" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-5">
            <p className="text-xs uppercase tracking-[0.14em] text-zinc-500">Active Orders</p>
            <p className="mt-2 text-3xl font-semibold text-white">{activeOrderIds.length}</p>
          </div>
        </section>

        <section className="grid items-stretch gap-6 md:grid-cols-2">
          <div className="flex h-full flex-col rounded-2xl border border-white/10 bg-zinc-900/60 p-6">
            <h2 className="text-lg font-semibold text-white">1) Approve</h2>
            <p className="mt-1 text-xs text-zinc-500">授权 token 给 Callback 合约</p>
            <div className="mt-4 flex-1 space-y-3 text-sm">
              <input
                value={approveToken}
                onChange={(e) => setApproveToken(e.target.value.trim())}
                placeholder="Token address (0x...)"
                className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-zinc-200 outline-none transition focus:border-sky-500"
              />
              <input
                value={approveAmount}
                onChange={(e) => setApproveAmount(e.target.value.trim())}
                placeholder="Approve amount (uint256)"
                className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-zinc-200 outline-none transition focus:border-sky-500"
              />
              <button
                onClick={submitApprove}
                disabled={!!approveValidation || approveFlow.txState === "pending" || approveFlow.txState === "signing"}
                className="w-full rounded-xl bg-sky-600 px-4 py-2.5 font-medium text-white transition hover:bg-sky-500 disabled:opacity-50"
              >
                {approveFlow.txState === "signing" ? "请在钱包确认..." : approveFlow.txState === "pending" ? "链上处理中..." : "执行 Approve"}
              </button>
              {approveValidation ? <p className="text-xs text-amber-300">{approveValidation}</p> : null}
            </div>
            <div className="mt-4 rounded-xl border border-white/10 bg-zinc-950 p-3 text-xs text-zinc-400">
              <p>状态: {approveFlow.txState}</p>
              {approveFlow.txHash ? (
                <p>
                  Tx: {txExplorerBase ? <a href={`${txExplorerBase}${approveFlow.txHash}`} className="text-sky-300 underline" target="_blank" rel="noreferrer">{shortAddr(approveFlow.txHash)}</a> : shortAddr(approveFlow.txHash)}
                </p>
              ) : null}
              {approveFlow.txError ? <p className="text-rose-300">{approveFlow.txError}</p> : null}
            </div>
          </div>

          <div className="flex h-full flex-col rounded-2xl border border-white/10 bg-zinc-900/60 p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-white">2) Create Order</h2>
                <p className="mt-1 text-xs text-zinc-500">simulate | write | wait</p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={fillCreateDemoValues} className="rounded-lg border border-white/10 bg-zinc-800 px-2 py-1 text-xs text-zinc-300">Demo</button>
                <button type="button" onClick={clearCreateForm} className="rounded-lg border border-white/10 bg-zinc-800 px-2 py-1 text-xs text-zinc-300">Clear</button>
              </div>
            </div>

            <div className="flex-1 space-y-3 text-sm">
              <input value={pair} onChange={(e) => setPair(e.target.value.trim())} placeholder="Pair address (0x...)" className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-zinc-200 outline-none transition focus:border-sky-500" />
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2">
                <input id="sell-token0" type="checkbox" checked={sellToken0} onChange={(e) => setSellToken0(e.target.checked)} className="h-4 w-4 accent-sky-500" />
                <label htmlFor="sell-token0" className="text-sm text-zinc-300">sellToken0</label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input value={amount} onChange={(e) => setAmount(e.target.value.trim())} placeholder="amount (uint256)" className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-zinc-200 outline-none transition focus:border-sky-500" />
                <input value={coefficient} onChange={(e) => setCoefficient(e.target.value.trim())} placeholder="coefficient (uint256)" className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-zinc-200 outline-none transition focus:border-sky-500" />
              </div>
              <input value={threshold} onChange={(e) => setThreshold(e.target.value.trim())} placeholder="threshold (uint256)" className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-zinc-200 outline-none transition focus:border-sky-500" />
              <select value={orderType} onChange={(e) => setOrderType((e.target.value as "0" | "1") || "0")} className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-zinc-200 outline-none transition focus:border-sky-500">
                <option value="0">StopLoss</option>
                <option value="1">TakeProfit</option>
              </select>
              <button
                onClick={submitCreateOrder}
                disabled={
                  !walletConnected ||
                  createValidation.length > 0 ||
                  orderWrites.txState === "pending" ||
                  orderWrites.txState === "signing"
                }
                className="w-full rounded-xl bg-white px-4 py-2.5 font-medium text-zinc-900 transition hover:bg-zinc-200 disabled:opacity-50"
              >
                创建订单
              </button>
              {createValidation.length > 0 ? <p className="text-xs text-amber-300">{createValidation[0]}</p> : null}
            </div>
            <div className="mt-4 rounded-xl border border-white/10 bg-zinc-950 p-3 text-xs text-zinc-400">
              <p>状态: {orderWrites.txState}</p>
              {orderWrites.txHash ? (
                <p>
                  Tx: {txExplorerBase ? <a href={`${txExplorerBase}${orderWrites.txHash}`} className="text-sky-300 underline" target="_blank" rel="noreferrer">{shortAddr(orderWrites.txHash)}</a> : shortAddr(orderWrites.txHash)}
                </p>
              ) : null}
              {orderWrites.txError ? <p className="text-rose-300">{orderWrites.txError}</p> : null}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6">
          <h2 className="text-lg font-semibold text-red-300">3) Rescue (Owner Only)</h2>
          <p className="mt-1 text-xs text-zinc-500">用于应急取回 Callback 合约中的 ETH / ERC20</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="space-y-3 text-sm">
              <p className="text-xs font-medium text-zinc-400">ETH Rescue</p>
              <input
                value={rescueEthAmount}
                onChange={(e) => setRescueEthAmount(e.target.value.trim())}
                placeholder="ETH amount (wei)"
                className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-zinc-200 outline-none transition focus:border-red-400"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={submitRescueEth}
                  disabled={!!rescueEthValidation || orderWrites.txState === "pending" || orderWrites.txState === "signing"}
                  className="rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 disabled:opacity-50"
                >
                  Rescue ETH
                </button>
                <button
                  onClick={submitRescueAllEth}
                  disabled={!walletConnected || orderWrites.txState === "pending" || orderWrites.txState === "signing"}
                  className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 disabled:opacity-50"
                >
                  Rescue All ETH
                </button>
              </div>
              {rescueEthValidation ? <p className="text-xs text-amber-300">{rescueEthValidation}</p> : null}
            </div>

            <div className="space-y-3 text-sm">
              <p className="text-xs font-medium text-zinc-400">ERC20 Rescue</p>
              <input
                value={rescueToken}
                onChange={(e) => setRescueToken(e.target.value.trim())}
                placeholder="Token address (0x...)"
                className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-zinc-200 outline-none transition focus:border-red-400"
              />
              <input
                value={rescueTokenAmount}
                onChange={(e) => setRescueTokenAmount(e.target.value.trim())}
                placeholder="Token amount (uint256)"
                className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-zinc-200 outline-none transition focus:border-red-400"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={submitRescueErc20}
                  disabled={!!rescueErc20Validation || orderWrites.txState === "pending" || orderWrites.txState === "signing"}
                  className="rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 disabled:opacity-50"
                >
                  Rescue ERC20
                </button>
                <button
                  onClick={submitRescueAllErc20}
                  disabled={!walletConnected || !isAddress(rescueToken) || orderWrites.txState === "pending" || orderWrites.txState === "signing"}
                  className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 disabled:opacity-50"
                >
                  Rescue All ERC20
                </button>
              </div>
              {rescueErc20Validation ? <p className="text-xs text-amber-300">{rescueErc20Validation}</p> : null}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-zinc-900/60 p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">订单列表（链上真值）</h2>
            {ordersIsLoading ? <span className="text-xs text-sky-300">同步中...</span> : null}
          </div>
          {ordersIsError ? <p className="text-sm text-rose-300">订单读取失败: {String(ordersError)}</p> : null}
          {orders.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 py-8 text-center text-sm text-zinc-500">暂无订单或未配置合约地址。</p> : null}
          <div className="grid gap-4 md:grid-cols-2">
            {orders.map((order) => (
              <article
                key={order.id.toString()}
                className={`rounded-xl border border-white/10 border-l-4 bg-zinc-900 p-4 ${
                  (orderStatusTheme[order.status] || orderStatusTheme.default).card
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded bg-zinc-800 px-2 py-1 font-mono text-zinc-300">#{order.id.toString()}</span>
                    <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-indigo-300">{order.orderType}</span>
                    <span className="rounded-full border border-white/10 bg-zinc-800 px-2 py-1 text-zinc-300">
                      创建序 #{createdOrderRankMap.get(order.id.toString()) || "-"}
                    </span>
                    {executedOrderRankMap.has(order.id.toString()) ? (
                      <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-sky-300">
                        执行序 #{executedOrderRankMap.get(order.id.toString())}
                      </span>
                    ) : null}
                  </div>
                  <span
                    className={`rounded-full border px-2 py-1 text-xs ${(orderStatusTheme[order.status] || orderStatusTheme.default).badge}`}
                  >
                    {order.status}
                  </span>
                </div>

                <div className="grid gap-2 text-sm text-zinc-300 md:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <p>Pair: <span className="font-mono">{shortAddr(order.pair)}</span></p>
                    <button
                      type="button"
                      onClick={() => copyAddress(`pair-${order.id.toString()}`, order.pair)}
                      className="rounded border border-white/10 bg-zinc-800 px-2 py-1 text-xs"
                    >
                      {copiedKey === `pair-${order.id.toString()}` ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p>Amount: {order.amount.toString()}</p>
                  <div className="flex items-center gap-2">
                    <p>Sell: <span className="font-mono">{shortAddr(order.tokenSell)}</span></p>
                    <button
                      type="button"
                      onClick={() => copyAddress(`sell-${order.id.toString()}`, order.tokenSell)}
                      className="rounded border border-white/10 bg-zinc-800 px-2 py-1 text-xs"
                    >
                      {copiedKey === `sell-${order.id.toString()}` ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p>Threshold: {order.threshold.toString()}</p>
                  <div className="flex items-center gap-2">
                    <p>Buy: <span className="font-mono">{shortAddr(order.tokenBuy)}</span></p>
                    <button
                      type="button"
                      onClick={() => copyAddress(`buy-${order.id.toString()}`, order.tokenBuy)}
                      className="rounded border border-white/10 bg-zinc-800 px-2 py-1 text-xs"
                    >
                      {copiedKey === `buy-${order.id.toString()}` ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p>Coefficient: {order.coefficient.toString()}</p>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => performOrderAction("pause", order.id)}
                    disabled={order.status !== "Active"}
                    className="rounded-lg border border-white/10 bg-zinc-800 px-3 py-1 text-xs text-zinc-200 disabled:opacity-40"
                  >
                    Pause
                  </button>
                  <button
                    onClick={() => performOrderAction("resume", order.id)}
                    disabled={order.status !== "Paused"}
                    className="rounded-lg border border-white/10 bg-zinc-800 px-3 py-1 text-xs text-zinc-200 disabled:opacity-40"
                  >
                    Resume
                  </button>
                  <button
                    onClick={() => performOrderAction("cancel", order.id)}
                    disabled={!(order.status === "Active" || order.status === "Paused")}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs text-rose-300 disabled:opacity-40"
                  >
                    Cancel
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-white/10 bg-zinc-900/60 p-6">
            <h2 className="mb-4 text-lg font-semibold text-white">
              事件时间线（{timelineSource === "backend" ? "后端历史索引" : "最近 2000 blocks"}）
            </h2>
            <p className="mb-2 text-xs text-zinc-500">当前来源: {timelineSource === "backend" ? "后端索引" : "链上直读"}</p>
            {fallbackReason === "backend_error" ? <p className="mb-2 text-xs text-amber-300">后端请求失败，已自动降级到链上读取，后台会自动探测恢复。</p> : null}
            {fallbackReason === "offline" ? <p className="mb-2 text-xs text-amber-300">当前网络离线，已自动降级到本地可用读取路径。</p> : null}
            {timelineIsError ? <p className="mb-2 text-xs text-rose-300">时间线读取失败: {String(timelineError)}</p> : null}
            {timeline.length === 0 ? <p className="text-sm text-zinc-500">暂无事件。</p> : null}
            <div className="max-h-[360px] space-y-3 overflow-y-auto pr-1">
              {timeline.map((item) => (
                <div key={item.id} className="relative rounded-lg border border-white/10 bg-zinc-900 p-3 pl-6 text-sm">
                  <span className="absolute left-2.5 top-4 h-2 w-2 rounded-full bg-sky-400" />
                  <span className="absolute bottom-0 left-[11px] top-7 w-px bg-white/10" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-sky-500/10 px-2 py-1 text-xs text-sky-300">{item.eventName}</span>
                    <span className="text-zinc-400">Block {item.blockNumber.toString()}</span>
                    {item.orderId !== undefined ? (
                      <span className="rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-300">order #{item.orderId.toString()}</span>
                    ) : null}
                  </div>
                  <p className="mt-1 font-mono text-xs text-zinc-500">{item.txHash}</p>
                </div>
              ))}
            </div>
            {timelineSource === "backend" ? (
              <div className="mt-4 flex items-center justify-between gap-3">
                <p className="text-xs text-zinc-500">后端模式可继续向下加载更早历史记录。</p>
                <button
                  type="button"
                  onClick={() => {
                    loadMoreTimeline().catch((e) => {
                      setUiError(e instanceof Error ? e.message : "加载历史失败");
                    });
                  }}
                  disabled={!timelineHasMore || timelineIsFetchingMore}
                  className="rounded-lg border border-white/10 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-200 disabled:opacity-40"
                >
                  {timelineIsFetchingMore ? "加载中..." : timelineHasMore ? "加载更早历史" : "已到底"}
                </button>
              </div>
            ) : (
              <p className="mt-4 text-xs text-zinc-500">链上直读模式为了性能限制在最近 2000 blocks。切换后端模式可查看更久历史。</p>
            )}
          </section>

          <section className="rounded-2xl border border-white/10 bg-zinc-900/60 p-6">
            <h2 className="text-lg font-semibold text-white">状态分布</h2>
            <div className="mt-4 space-y-3 text-sm">
              {statusBreakdown.length === 0 ? <span className="text-zinc-500">无数据</span> : null}
              {statusBreakdown.map((item) => (
                <div key={item.status} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300">{item.status}</span>
                    <span className="text-zinc-400">
                      {item.count} / {orders.length} ({item.ratio}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-800">
                    <div className="h-2 rounded-full bg-sky-400/80" style={{ width: `${item.ratio}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
