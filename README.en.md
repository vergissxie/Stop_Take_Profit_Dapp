# stop_take_dapp

Language: [简体中文](README.md) | [English](README.en.md)

Stop-loss / take-profit DApp monorepo (frontend + backend indexer + contracts).

## Frontend Preview

![Frontend Preview](image.png)

## Project Overview

This is a Web3 stop-loss / take-profit DApp demo with three parts:

- Frontend: wallet connection, approve/create/pause/resume/cancel orders, timeline and status visualization.
- Backend: Fastify + Prisma indexer service, provides historical events and metrics APIs.
- Contracts: Callback/Reactive contract interaction flow.

Current stage:

- Ready for local demo and GitHub showcase.
- Not production-ready yet (no high-availability executor and no full audit).

## Features

- Read modes:
- On-chain direct read (chain)
- Backend indexed read (backend), with automatic fallback to chain on backend failure

- Order actions:
- Approve
- Create StopLoss/TakeProfit
- Pause / Resume / Cancel
- Owner Rescue (ETH/ERC20)

- Data capabilities:
- Order list and status distribution
- Event timeline (recent on-chain window + backend paginated history)
- Transaction metrics collection and aggregation

## Contract Source Notes

Reactive-related implementations under `contracts/src` are adapted from the official Reactive demo library:

- Official repo: [Reactive-Network/reactive-lib](https://github.com/Reactive-Network/reactive-lib)
- Install command from official README: `forge install Reactive-Network/reactive-lib`

## Usage

### 1) Install dependencies

```bash
corepack enable
corepack pnpm --version
corepack pnpm install
```

### 2) Prepare environment variables

```bash
copy frontend\.env.example frontend\.env.local
copy backend\.env.example backend\.env.local
```

### 3) Mode A: Frontend only (no database required)

```bash
corepack pnpm --filter frontend dev
```

Open <http://localhost:3000>. Recommended read mode: `chain`.

### 4) Mode B: Full stack (database + backend + indexer)

#### 4.1 Start PostgreSQL

Option A: local PostgreSQL (localhost:5432, database name `stop_take`).

Option B: Docker

```bash
docker run --name stop-take-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=stop_take -p 5432:5432 -d postgres:16
```

#### 4.2 Initialize database

```bash
corepack pnpm --filter backend prisma:generate
corepack pnpm --filter backend prisma:migrate
```

#### 4.3 Start services (3 terminals)

```bash
corepack pnpm dev
corepack pnpm dev:backend
corepack pnpm dev:indexer
```

#### 4.4 Verify backend endpoints

```bash
curl http://localhost:4000/health
curl http://localhost:4000/indexer/status
curl "http://localhost:4000/events/history?page=1&pageSize=5"
```

## Troubleshooting

If `pnpm` is unavailable:

```bash
corepack pnpm pm:fix
corepack pnpm pm:doctor
```

If backend is shown online but timeline falls back to chain:

```bash
corepack pnpm dev:backend
curl http://localhost:4000/health
curl "http://localhost:4000/events/history?page=1&pageSize=5"
curl http://localhost:4000/events/recent
```

## Validation Commands

```bash
corepack pnpm -r typecheck
corepack pnpm --filter frontend build
```

## Security Notes

- Do not commit `.env.local`, private keys, tokens, or real database passwords.
- Keep `.env.example` limited to public values or placeholders.

## License

MIT. See `LICENSE`.
