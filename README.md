# stop_take_dapp

Stop-loss / take-profit DApp monorepo (frontend + backend indexer + contracts).

## Current stage

- Beta demo for local use and GitHub showcase.
- Not production ready yet (no HA executor, no full audit).

## Project overview

This project is a stop-loss / take-profit DApp demo with three parts:

- Frontend: wallet connection, order operations, and timeline visualization.
- Backend: event indexing API, status aggregation, and transaction metric endpoints.
- Contracts integration: callback/reactive contract reads and write transaction flows.

## Feature summary

- Order read modes:
- Chain mode: read directly from blockchain.
- Backend mode: read indexed timeline from backend and auto-fallback when unavailable.

- Order actions:
- Approve token allowance.
- Create stop-loss / take-profit order.
- Pause / resume / cancel order.
- Owner rescue actions for ETH/ERC20 emergency handling.

- Data and observability:
- Order list with status distribution.
- Event timeline (chain recent window + backend historical pagination).
- Tx lifecycle metrics upload and API aggregation.

## Typical user flows

1. Connect wallet.
1. Approve token allowance.
1. Create order.
1. Monitor timeline and status.
1. Pause/resume/cancel when needed.

## Scope and limitations

- Blockchain data is public by nature; this demo currently shows global order view by contract.
- Backend history depends on indexer progress and database availability.
- This repo is for demo and development, not a production trading system.

## 1) Install

```bash
corepack enable
corepack pnpm --version
corepack pnpm install
```

## 2) Prepare env files

```bash
copy frontend\.env.example frontend\.env.local
copy backend\.env.example backend\.env.local
```

## 3) Run mode A: frontend only (no database)

```bash
corepack pnpm --filter frontend dev
```

Open <http://localhost:3000> and keep read mode as chain.

## 4) Run mode B: full feature (database + backend + indexer)

### 4.1 Start PostgreSQL

Option A: local service on localhost:5432 with database stop_take.

Option B: Docker

```bash
docker run --name stop-take-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=stop_take -p 5432:5432 -d postgres:16
```

### 4.2 Init DB schema

```bash
corepack pnpm --filter backend prisma:generate
corepack pnpm --filter backend prisma:migrate
```

### 4.3 Start services (3 terminals)

```bash
corepack pnpm dev
corepack pnpm dev:backend
corepack pnpm dev:indexer
```

### 4.4 Verify backend

```bash
curl http://localhost:4000/health
curl http://localhost:4000/indexer/status
curl "http://localhost:4000/events/history?page=1&pageSize=5"
```

## Troubleshooting

If `pnpm` is not recognized:

```bash
corepack pnpm pm:fix
corepack pnpm pm:doctor
```

If backend shows online but timeline falls back to chain:

```bash
corepack pnpm dev:backend
curl http://localhost:4000/health
curl "http://localhost:4000/events/history?page=1&pageSize=5"
curl http://localhost:4000/events/recent
```

## Validation

```bash
corepack pnpm -r typecheck
corepack pnpm --filter frontend build
```

## Security note

- Do not commit `.env.local` or any private key/token.
- `.env.example` must only contain public or placeholder values.

## License

MIT. See `LICENSE`.
