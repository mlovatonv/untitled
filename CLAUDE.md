# untitled — project notes for Claude

Private, local-only life-organization app (finance, goals, priorities, projects, routines). Single user. Code, comments and identifiers in English; UI text in Spanish. Currency PEN, timezone America/Lima.

## Stack & layout
pnpm workspace: `apps/api` (Express 4 + Prisma 6 + zod, ESM, run with tsx/tsc) and `apps/web` (React + Vite + react-router + TanStack Query + dnd-kit + lucide, plain CSS). In production the API serves `apps/web/dist`. Postgres database `untitled` on the local server (credentials only in `.env`, git-ignored).

## Decisions
- **No reusable base found** (empty repo, no OSS app matched the stack + requirements); minimal custom app built on OSS libraries instead of adapting a large app.
- **Money**: Postgres `Decimal`, `decimal.js` on the server, decimal *strings* over the wire. Never `Number` for arithmetic; the web only formats for display. All aggregation lives in `apps/api/src/lib/overview.ts` and `finance.ts` (unit-tested).
- **Account balances are stored** and changed atomically with each Transaction (`txDeltas` in `finance.ts`); deleting a transaction reverses it. Cash spending is not logged item by item: user records withdrawals/spend per budget item.
- **Transfers/conversions** move money between own accounts and are never income/expense; their fees are separate `FEE` transactions. Deductions of an income source (fees, taxes, maintenance) are transactions with `incomeSourceId`; they reduce that source's net and are excluded from regular spending.
- **Exchange rates are manual** (`ExchangeRate`: PEN per 1 unit, with `updatedOn`). USDC/USDT are independent from USD. Missing rate => balance excluded from totals and flagged (`missingRates`), never guessed. Conversions use *current* rates (no historical valuation); `NetWorthSnapshot` stores one row per day, upserted after any finance write.
- **Yields**: estimated (APR simple /12, APY compounded monthly) are separate from received (`YIELD` transactions). Runway = net worth / monthly budget, also simulated with yield growth.
- **Single `Task` table** for standalone tasks, goal tasks, kanban cards and subtasks (`parentId`). A task is in the global priority list iff `priorityOrder != null` → can't be duplicated. Done = `completedAt`; moving into a done column sets it. Reorder endpoints receive full id lists and rewrite positions in one DB transaction.
- **Dates**: `@db.Date` columns, sent as `YYYY-MM-DD`; "today" always computed in America/Lima (`lib/time.ts`). Budget months are `YYYY-MM`; routine periods `YYYY-MM-DD` / `YYYY-Www` / `YYYY-MM`.
- **Security**: API binds 127.0.0.1, rejects non-localhost Host headers, CORS limited to `WEB_ORIGIN`, helmet, optional Basic auth via `APP_PASSWORD`. Docker publishes only on 127.0.0.1. Never store passwords/recovery codes/secrets (Digital accounts are an inventory only).
- **No AI/MCP features**, no gamification (no streaks/scores).

## Conventions
- Validate every request body with zod (`lib/http.ts`: `money`, `dateStr`, `optNull`, `crud()` for simple entities). Errors map through `errorHandler`.
- After any web mutation, `useApi()` invalidates all queries (data is tiny; simplicity over cache tuning).
- Seed (`apps/api/prisma/seed.ts`) is idempotent and only contains user-specified goals, projected income and budget. No balances or transactions; never add invented numbers.
- Keep it small: avoid new abstractions and dependencies unless they remove real complexity.

## Commands
`pnpm dev` (api :3001 + web :5173) · `pnpm build` · `pnpm start` · `pnpm test` · `pnpm typecheck` · `pnpm db:migrate` (dev, creates migration) · `pnpm db:deploy` · `pnpm db:seed` · `pnpm backup`
