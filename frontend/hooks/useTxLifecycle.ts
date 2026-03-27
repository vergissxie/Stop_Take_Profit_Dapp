"use client";

import { useCallback, useMemo, useState } from "react";
import type { PublicClient } from "viem";

export type TxLifecycleState =
  | "idle"
  | "signing"
  | "submitted"
  | "pending"
  | "confirmed"
  | "finalized"
  | "failed"
  | "replaced";

type RunTxOptions = {
  publicClient: PublicClient;
  sendTx: () => Promise<`0x${string}`>;
  confirmations?: number;
  label?: string;
};

export function useTxLifecycle() {
  const [state, setState] = useState<TxLifecycleState>("idle");
  const [hash, setHash] = useState<`0x${string}` | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);

  const reset = useCallback(() => {
    setState("idle");
    setHash(undefined);
    setError(undefined);
  }, []);

  const runTx = useCallback(async ({ publicClient, sendTx, confirmations = 1, label = "unknown" }: RunTxOptions) => {
    const startedAt = Date.now();

    const emitMetric = (status: "success" | "failed" | "replaced", txHash?: `0x${string}`, reason?: string) => {
      const payload = {
        label,
        status,
        txHash,
        durationMs: Date.now() - startedAt,
        reason,
      };

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("dapp:tx-metric", { detail: payload }));
      }

      console.info("[tx-metric]", payload);
    };

    try {
      setError(undefined);
      setState("signing");

      const txHash = await sendTx();
      setHash(txHash);
      setState("submitted");
      setState("pending");

      await publicClient.waitForTransactionReceipt({
        hash: txHash,
        confirmations,
        onReplaced: () => {
          setState("replaced");
          emitMetric("replaced", txHash, "transaction_replaced");
        },
      });

      setState("confirmed");
      setState("finalized");
      emitMetric("success", txHash);

      return txHash;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unknown transaction error";
      setError(message);
      setState("failed");
      emitMetric("failed", undefined, message);
      throw e;
    }
  }, []);

  const isPendingLike = useMemo(() => {
    return state === "signing" || state === "submitted" || state === "pending";
  }, [state]);

  return {
    state,
    hash,
    error,
    isPendingLike,
    reset,
    runTx,
  };
}
