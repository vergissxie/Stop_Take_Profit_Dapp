# stop_take_dapp

Stop-loss / take-profit DApp monorepo with contracts, frontend, backend indexer, and observability hooks.

## Project status

- Current stage: beta demo, suitable for local development and GitHub portfolio showcase.
- Not yet production-ready: executor/relayer high availability, persistent monitoring, and full security audit are still required.

## Tech stack

- Frontend: Next.js (App Router), TypeScript, Wagmi, Viem, RainbowKit, TanStack Query, Tailwind
- Backend: Fastify, Prisma, PostgreSQL
- Contracts: Foundry (primary), Hardhat (optional)

## Monorepo layout

- `contracts`: Solidity contracts and Foundry config
- `frontend`: Next.js DApp UI
- `backend`: API + indexer worker
- `scripts`: ABI sync and smoke scripts
- `shared`: shared schemas/utilities
- `types`: shared domain and ABI typing packages

## Quick start (local)

1. Install dependencies.

```bash
corepack enable
corepack pnpm --version
corepack pnpm install
```

1. Configure environment files.

```bash
copy frontend\.env.example frontend\.env.local
copy backend\.env.example backend\.env.local
```

## Usage modes

### A) Frontend demo only (no database required)

Use this mode if you only want to showcase UI and chain-direct reads/writes.

1. Start frontend.

```bash
corepack pnpm --filter frontend dev
```

1. Open <http://localhost:3000>

1. In page header, keep read mode as `chain` (or `fallback` when backend is unavailable).

### B) Full feature mode (database + backend + indexer)

Use this mode for backend timeline/history, API stats, and indexed event views.

1. Start PostgreSQL (choose one option).

Option 1: local PostgreSQL service

- Ensure PostgreSQL is running on `localhost:5432`
- Ensure database exists, e.g. `stop_take`

Option 2: Docker

```bash
docker run --name stop-take-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=stop_take -p 5432:5432 -d postgres:16
```

1. Prepare backend DB schema.

```bash
corepack pnpm --filter backend prisma:generate
corepack pnpm --filter backend prisma:migrate
```

1. Start services in separate terminals.

```bash
corepack pnpm dev
corepack pnpm dev:backend
corepack pnpm dev:indexer
```

1. Verify backend endpoints.

```bash
curl http://localhost:4000/health
curl http://localhost:4000/indexer/status
```

## Troubleshooting (Windows)

If you see `'pnpm' is not recognized` when running `corepack pnpm dev`, run:

```bash
corepack pnpm pm:fix
corepack pnpm pm:doctor
```

Then start frontend again:

```bash
corepack pnpm dev
```

If backend is shown as online but timeline still falls back to chain mode:

1. Ensure backend and indexer terminals are running.

1. Restart backend so latest routes are loaded.

```bash
corepack pnpm dev:backend
```

1. Probe backend routes.

```bash
curl http://localhost:4000/health
curl "http://localhost:4000/events/history?page=1&pageSize=5"
curl http://localhost:4000/events/recent
```

## Core capabilities

- Read mode switching: `chain`, `backend`, `fallback`
- Write flows: approve, create, pause, resume, cancel
- Rescue panel: rescue ETH/ERC20 (amount and all)
- Timeline and status distribution views
- Tx lifecycle metrics emitted by frontend and aggregated by backend
- Emergency rollback to chain mode in UI

## API smoke checks

```bash
curl http://localhost:4000/health
curl http://localhost:4000/indexer/status
curl http://localhost:4000/orders/stats
curl http://localhost:4000/metrics/tx/recent
curl http://localhost:4000/metrics/tx/stats
```

## Validation commands

```bash
corepack pnpm -r typecheck
corepack pnpm --filter frontend build
```

## UAT checklist

1. Wallet and network

- Wallet connects successfully.
- Target chain is correct before write operations.

1. Read path validation

- Chain mode reads orders/timeline without backend.
- Backend mode uses indexed timeline.
- With backend down, fallback mode switches to chain timeline.

1. Write path validation

- Approve/Create/Pause/Resume/Cancel complete with expected status transitions.
- Non-owner wallet receives permission error.
- Insufficient allowance fails preflight validation.

1. Observability validation

- `/metrics/tx/recent` includes recent transaction metrics.
- `/metrics/tx/stats` reflects success/failed distribution.

## Release notes for GitHub publication

- Keep all secrets out of repository (`.env.local`, private keys, RPC keys).
- Use placeholder values in `*.env.example` only.
- Include demo screenshots or a short walkthrough video in repository assets.

## License

MIT. See `LICENSE`.
