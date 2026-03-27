# backend

Lightweight Node.js indexer + API service.

## Stack

- Fastify (HTTP API)
- Prisma + PostgreSQL (event archive and order snapshots)

## Commands

- pnpm dev
- pnpm dev:indexer
- pnpm prisma:generate
- pnpm prisma:migrate

## Design notes

- Final truth remains on-chain.
- Indexer is an acceleration layer for timeline and active order queries.
- Event idempotency key should be txHash + logIndex.
