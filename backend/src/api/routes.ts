import type { FastifyInstance } from "fastify";
import { env } from "../config/env";
import { prisma } from "../db/prisma";

type TxMetric = {
  label: string;
  status: "success" | "failed" | "replaced";
  txHash?: string;
  durationMs: number;
  reason?: string;
  at: string;
};

const txMetricsBuffer: TxMetric[] = [];
const TX_METRICS_LIMIT = 300;

export function registerApiRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({ ok: true }));

  app.post("/metrics/tx", async (request, reply) => {
    const body = request.body as Partial<TxMetric>;
    const label = (body.label || "unknown").toString().slice(0, 80);
    const status = body.status;
    const durationMs = Number(body.durationMs ?? -1);

    if (!(status === "success" || status === "failed" || status === "replaced")) {
      reply.code(400).send({ ok: false, message: "Invalid status" });
      return;
    }
    if (!Number.isFinite(durationMs) || durationMs < 0) {
      reply.code(400).send({ ok: false, message: "Invalid durationMs" });
      return;
    }

    const item: TxMetric = {
      label,
      status,
      durationMs,
      txHash: body.txHash ? String(body.txHash) : undefined,
      reason: body.reason ? String(body.reason).slice(0, 240) : undefined,
      at: new Date().toISOString(),
    };

    txMetricsBuffer.unshift(item);
    if (txMetricsBuffer.length > TX_METRICS_LIMIT) {
      txMetricsBuffer.length = TX_METRICS_LIMIT;
    }

    reply.code(202).send({ ok: true });
  });

  app.get("/metrics/tx/recent", async () => {
    return {
      items: txMetricsBuffer.slice(0, 120),
      total: txMetricsBuffer.length,
    };
  });

  app.get("/metrics/tx/stats", async () => {
    const now = Date.now();
    const windowMs = 30 * 60 * 1000;
    const inWindow = txMetricsBuffer.filter((item) => now - new Date(item.at).getTime() <= windowMs);

    const byStatus = inWindow.reduce<Record<string, number>>((acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + 1;
      return acc;
    }, {});

    const avgDurationMs =
      inWindow.length > 0 ? Math.round(inWindow.reduce((sum, item) => sum + item.durationMs, 0) / inWindow.length) : 0;

    return {
      windowMinutes: 30,
      count: inWindow.length,
      byStatus,
      avgDurationMs,
    };
  });

  const ensureDatabaseConfigured = (reply: { code: (statusCode: number) => { send: (payload: unknown) => unknown } }) => {
    if (env.databaseUrl) {
      return true;
    }
    reply.code(503).send({
      ok: false,
      code: "DATABASE_URL_MISSING",
      message: "DATABASE_URL is not configured. Set it in backend/.env.local and restart backend services.",
    });
    return false;
  };

  const handleDbError = (reply: { code: (statusCode: number) => { send: (payload: unknown) => unknown } }, err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    reply.code(503).send({
      ok: false,
      code: "DATABASE_UNREACHABLE",
      message: "Database is configured but unreachable. Ensure PostgreSQL is running at localhost:5432.",
      detail: message,
    });
  };

  app.get("/orders/all", async (_request, reply) => {
    if (!ensureDatabaseConfigured(reply)) {
      return;
    }
    let items;
    try {
      items = await prisma.orderSnapshot.findMany({
        orderBy: [{ updatedAt: "desc" }, { orderId: "desc" }],
        take: 300,
      });
    } catch (err) {
      handleDbError(reply, err);
      return;
    }
    return {
      items: items.map((item) => ({
        id: item.id,
        callback: item.callback,
        orderId: item.orderId.toString(),
        pair: item.pair,
        sellToken0: item.sellToken0,
        coefficient: item.coefficient,
        threshold: item.threshold,
        orderType: item.orderType,
        status: item.status,
        updatedAt: item.updatedAt.toISOString(),
        createdAt: item.createdAt.toISOString(),
      })),
    };
  });

  app.get("/orders/active", async (_request, reply) => {
    if (!ensureDatabaseConfigured(reply)) {
      return;
    }
    let items;
    try {
      items = await prisma.orderSnapshot.findMany({
        where: { status: "Active" },
        orderBy: { updatedAt: "desc" },
        take: 100,
      });
    } catch (err) {
      handleDbError(reply, err);
      return;
    }
    return {
      items: items.map((item) => ({
        id: item.id,
        callback: item.callback,
        orderId: item.orderId.toString(),
        pair: item.pair,
        sellToken0: item.sellToken0,
        coefficient: item.coefficient,
        threshold: item.threshold,
        orderType: item.orderType,
        status: item.status,
        updatedAt: item.updatedAt.toISOString(),
        createdAt: item.createdAt.toISOString(),
      })),
    };
  });

  app.get("/events/recent", async (_request, reply) => {
    if (!ensureDatabaseConfigured(reply)) {
      return;
    }
    let items;
    try {
      items = await prisma.orderEvent.findMany({
        orderBy: [{ blockNumber: "desc" }, { logIndex: "desc" }],
        take: 200,
      });
    } catch (err) {
      handleDbError(reply, err);
      return;
    }
    return {
      items: items.map((item) => ({
        id: item.id,
        chainId: item.chainId,
        contract: item.contract,
        eventName: item.eventName,
        txHash: item.txHash,
        logIndex: item.logIndex,
        blockNumber: item.blockNumber.toString(),
        blockTimestamp: item.blockTimestamp.toString(),
        orderId: item.orderId ? item.orderId.toString() : undefined,
        payload: item.payload,
        createdAt: item.createdAt.toISOString(),
      })),
    };
  });

  app.get("/events/history", async (request, reply) => {
    if (!ensureDatabaseConfigured(reply)) {
      return;
    }

    const query = request.query as { page?: string; pageSize?: string; orderId?: string };
    const page = Math.max(1, Number(query.page || 1));
    const pageSize = Math.min(500, Math.max(20, Number(query.pageSize || 120)));
    const skip = (page - 1) * pageSize;
    const orderIdFilter = query.orderId ? BigInt(query.orderId) : undefined;

    let items;
    let total;
    try {
      const where = orderIdFilter !== undefined ? { orderId: orderIdFilter } : undefined;
      [items, total] = await Promise.all([
        prisma.orderEvent.findMany({
          where,
          orderBy: [{ blockNumber: "desc" }, { logIndex: "desc" }],
          skip,
          take: pageSize,
        }),
        prisma.orderEvent.count({ where }),
      ]);
    } catch (err) {
      handleDbError(reply, err);
      return;
    }

    return {
      page,
      pageSize,
      total,
      hasMore: skip + items.length < total,
      items: items.map((item) => ({
        id: item.id,
        chainId: item.chainId,
        contract: item.contract,
        eventName: item.eventName,
        txHash: item.txHash,
        logIndex: item.logIndex,
        blockNumber: item.blockNumber.toString(),
        blockTimestamp: item.blockTimestamp.toString(),
        orderId: item.orderId ? item.orderId.toString() : undefined,
        payload: item.payload,
        createdAt: item.createdAt.toISOString(),
      })),
    };
  });

  app.get("/orders/stats", async (_request, reply) => {
    if (!ensureDatabaseConfigured(reply)) {
      return;
    }
    let total;
    let active;
    let paused;
    let cancelled;
    let executed;
    let failed;
    try {
      [total, active, paused, cancelled, executed, failed] = await Promise.all([
        prisma.orderSnapshot.count(),
        prisma.orderSnapshot.count({ where: { status: "Active" } }),
        prisma.orderSnapshot.count({ where: { status: "Paused" } }),
        prisma.orderSnapshot.count({ where: { status: "Cancelled" } }),
        prisma.orderSnapshot.count({ where: { status: "Executed" } }),
        prisma.orderSnapshot.count({ where: { status: "Failed" } }),
      ]);
    } catch (err) {
      handleDbError(reply, err);
      return;
    }

    return {
      total,
      byStatus: {
        Active: active,
        Paused: paused,
        Cancelled: cancelled,
        Executed: executed,
        Failed: failed,
      },
    };
  });

  app.get("/indexer/status", async (_request, reply) => {
    if (!ensureDatabaseConfigured(reply)) {
      return;
    }
    let latestEvent;
    let totalEvents;
    try {
      [latestEvent, totalEvents] = await Promise.all([
        prisma.orderEvent.findFirst({ orderBy: [{ blockNumber: "desc" }, { logIndex: "desc" }] }),
        prisma.orderEvent.count(),
      ]);
    } catch (err) {
      handleDbError(reply, err);
      return;
    }

    return {
      totalEvents,
      latestIndexed: latestEvent
        ? {
            blockNumber: latestEvent.blockNumber.toString(),
            txHash: latestEvent.txHash,
            contract: latestEvent.contract,
            eventName: latestEvent.eventName,
            createdAt: latestEvent.createdAt.toISOString(),
          }
        : null,
    };
  });
}
