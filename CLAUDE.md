# untitled — agent guide

Private, local-only life-organization app (finance, goals, priorities, projects, routines). Single user. Code, comments, identifiers in English; **UI text in Spanish**. Currency PEN, timezone America/Lima.

## Stack & map
pnpm workspace. Prettier: no semis, single quotes, width 200.
- `apps/api` — Express 4, Prisma 6, zod, ESM (tsx/tsc). Postgres db `untitled` (credentials only in git-ignored `.env`).
  - `prisma/schema.prisma`, `prisma/seed.ts`
  - `src/app.ts` (middleware/security), `src/index.ts` (bind/listen)
  - `src/lib/`: `finance.ts` (+`finance.test.ts`; `txDeltas`), `overview.ts` (all aggregation), `rates.ts`, `http.ts` (`money`, `dateStr`, `optNull`, `crud()`, `errorHandler`), `time.ts` (Lima "today"), `db.ts`
  - `src/routes/`: `finance.ts`, `work.ts` (tasks/projects/boards), `life.ts` (areas, routines, inventory), `dashboard.ts`
- `apps/web` — React + Vite + react-router + TanStack Query + dnd-kit + lucide, plain CSS (`styles.css`). `src/pages/*` one per screen; shared: `ui.tsx`, `tasks.tsx`, `lib.ts` (`useApi()`, formatters). Prod: API serves `apps/web/dist`.

## Commands
`pnpm dev` (api :3001, web :5173) · `pnpm typecheck` · `pnpm test` · `pnpm build` · `pnpm start` · `pnpm db:migrate` (dev; creates migration) · `pnpm db:deploy` · `pnpm db:seed` · `pnpm backup`

## Working rules (read before changing anything)
1. **Read first**: open the files you'll touch and one neighbouring example; copy existing patterns instead of inventing new ones.
2. **Small, focused diffs**: do only what was asked; no drive-by refactors, no new abstractions/dependencies unless they remove real complexity. Remove code you make dead.
3. **Verify before claiming done**: run `pnpm typecheck` and `pnpm test`; for UI/API behaviour, actually run it (`pnpm dev`) and exercise the change. Report failures honestly.
4. **Add/adjust unit tests** for any change in money/aggregation logic (`finance.ts`, `overview.ts`).
5. **Schema changes** only via `pnpm db:migrate` (named migration, committed). Never edit applied migrations, never reset/drop the DB or run destructive SQL without asking — the DB holds real user data. Run `pnpm backup` first if unsure.
6. **Never** fabricate data (seed, fixtures, examples with real-looking balances), commit `.env`/secrets, or loosen the security settings below.
7. **Git**: don't commit/push unless asked; never use `--no-verify`, force-push, or `reset --hard` without explicit approval. Don't stage unrelated changes.
8. **Keep this file current (mandatory)**: in the same change, update it whenever you add/rename/remove a file in the map, command, env var, route group, or table concept; change a decision, invariant or convention; or learn a non-obvious gotcha that cost you time. Delete entries that became false — stale docs are worse than none. Keep it compact (facts a future agent can't cheaply infer from code; no changelogs, no per-feature detail). Before finishing any task, re-read the sections you touched and confirm they still match the code.

## Decisions & invariants
- **Money**: Postgres `Decimal`; `decimal.js` on server; decimal *strings* over the wire. Never `Number` for arithmetic; web only formats. All aggregation lives in `overview.ts`/`finance.ts`.
- **Balances are stored**, changed atomically with each Transaction (`txDeltas`); deleting a transaction reverses it. Cash spend isn't logged per item: user records withdrawals/spend per budget item.
- **Transfers/conversions** move money between own accounts; never income/expense. Their fees are separate `FEE` transactions. Income-source deductions (fees, taxes, maintenance) are transactions with `incomeSourceId`: they reduce that source's net and are excluded from regular spending.
- **Exchange rates are manual** (`ExchangeRate`: PEN per 1 unit, `updatedOn`). USDC/USDT independent from USD. Missing rate ⇒ balance excluded from totals and flagged (`missingRates`), never guessed. Current rates only (no historical valuation). `NetWorthSnapshot`: one row/day, upserted after any finance write.
- **Yields**: estimated (APR simple /12, APY monthly compounded) are separate from received (`YIELD` transactions). Runway = net worth / monthly budget (also simulated with yield growth).
- **Single `Task` table** for standalone tasks, goal tasks, kanban cards, subtasks (`parentId`). In global priority list iff `priorityOrder != null` (so no duplicates). Done = `completedAt`; moving into a done column sets it. Reorder endpoints take full id lists and rewrite positions in one DB transaction.
- **Dates**: `@db.Date`, sent as `YYYY-MM-DD`; "today" always via `lib/time.ts` (Lima). Budget months `YYYY-MM`; routine periods `YYYY-MM-DD` / `YYYY-Www` / `YYYY-MM`.
- **Security**: API binds 127.0.0.1, rejects non-localhost Host, CORS limited to `WEB_ORIGIN`, helmet, optional Basic auth (`APP_PASSWORD`); Docker publishes on 127.0.0.1 only. Never store passwords/recovery codes/secrets (Digital accounts = inventory only).
- **Out of scope**: AI/MCP features, gamification (streaks/scores). No reusable OSS base existed; keep the app minimal.

## Conventions
- Validate every request body with zod via `lib/http.ts` helpers; use `crud()` for simple entities; errors go through `errorHandler`.
- Web mutations go through `useApi()`, which invalidates all queries (data is tiny; no cache tuning).
- Seed is idempotent and holds only user-specified goals, projected income and budget — no balances/transactions, no invented numbers.
- New UI strings in Spanish; reuse components/classes from `ui.tsx` and `styles.css` before adding new ones.
