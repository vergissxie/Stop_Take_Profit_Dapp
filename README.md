# stop_take_dapp

<<<<<<< HEAD
语言切换： [简体中文](README.md) | [English](README.en.md)

Stop-loss / take-profit DApp monorepo（frontend + backend indexer + contracts）。

## 前端预览

![Frontend Preview](image.png)

## 项目简介

这是一个 Web3 止损/止盈 DApp Demo，包含三部分：

- Frontend：钱包连接、授权/创建/暂停/恢复/取消订单、时间线与状态可视化。
- Backend：Fastify + Prisma 索引服务，提供历史事件与统计接口。
- Contracts：Callback/Reactive 合约交互链路。

当前阶段：

- 可本地演示与 GitHub 展示。
- 非生产版本（未做高可用执行器与完整审计）。

## 功能简介

- 读取模式：
- 链上直读（chain）
- 后端索引（backend），异常时自动回退到链上

- 订单操作：
- Approve
- Create StopLoss/TakeProfit
- Pause / Resume / Cancel
- Owner Rescue（ETH/ERC20）

- 数据能力：
- 订单列表与状态分布
- 事件时间线（链上最近窗口 + 后端历史分页）
- 交易指标采集与聚合

## 合约来源说明

本项目 `contracts/src` 下的 Reactive 相关实现参考并基于 Reactive 官方 demo 库进行改造：

- Reactive 官方仓库：[Reactive-Network/reactive-lib](https://github.com/Reactive-Network/reactive-lib)
- 安装方式（官方 README）：`forge install Reactive-Network/reactive-lib`

## 使用方法

### 1) 安装依赖
=======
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
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

```bash
corepack enable
corepack pnpm --version
corepack pnpm install
```

<<<<<<< HEAD
### 2) 准备环境变量
=======
## 2) Prepare env files
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

```bash
copy frontend\.env.example frontend\.env.local
copy backend\.env.example backend\.env.local
```

<<<<<<< HEAD
### 3) 模式 A：仅前端（不需要数据库）
=======
## 3) Run mode A: frontend only (no database)
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

```bash
corepack pnpm --filter frontend dev
```

<<<<<<< HEAD
访问 <http://localhost:3000>，读取模式建议使用 `chain`。

### 4) 模式 B：完整功能（数据库 + 后端 + 索引器）

#### 4.1 启动 PostgreSQL

方式 A：本地 PostgreSQL（localhost:5432，数据库 stop_take）。

方式 B：Docker
=======
Open <http://localhost:3000> and keep read mode as chain.

## 4) Run mode B: full feature (database + backend + indexer)

### 4.1 Start PostgreSQL

Option A: local service on localhost:5432 with database stop_take.

Option B: Docker
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

```bash
docker run --name stop-take-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=stop_take -p 5432:5432 -d postgres:16
```

<<<<<<< HEAD
#### 4.2 初始化数据库
=======
### 4.2 Init DB schema
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

```bash
corepack pnpm --filter backend prisma:generate
corepack pnpm --filter backend prisma:migrate
```

<<<<<<< HEAD
#### 4.3 启动服务（3 个终端）
=======
### 4.3 Start services (3 terminals)
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

```bash
corepack pnpm dev
corepack pnpm dev:backend
corepack pnpm dev:indexer
```

<<<<<<< HEAD
#### 4.4 验证后端接口
=======
### 4.4 Verify backend
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

```bash
curl http://localhost:4000/health
curl http://localhost:4000/indexer/status
curl "http://localhost:4000/events/history?page=1&pageSize=5"
```

<<<<<<< HEAD
## 常见问题

`pnpm` 不可用：
=======
## Troubleshooting

If `pnpm` is not recognized:
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

```bash
corepack pnpm pm:fix
corepack pnpm pm:doctor
```

<<<<<<< HEAD
后端显示在线但时间线回退链上：
=======
If backend shows online but timeline falls back to chain:
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

```bash
corepack pnpm dev:backend
curl http://localhost:4000/health
curl "http://localhost:4000/events/history?page=1&pageSize=5"
curl http://localhost:4000/events/recent
```

<<<<<<< HEAD
## 验证命令
=======
## Validation
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

```bash
corepack pnpm -r typecheck
corepack pnpm --filter frontend build
```

<<<<<<< HEAD
## 安全说明

- 不要提交 `.env.local`、私钥、Token、数据库真实密码。
- `.env.example` 仅保留公开信息或占位值。
=======
## Security note

- Do not commit `.env.local` or any private key/token.
- `.env.example` must only contain public or placeholder values.
>>>>>>> 8b0b7422448419aa7b17176bbede530b42eceb80

## License

MIT. See `LICENSE`.
