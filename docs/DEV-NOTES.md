# StockFlow - Development Notes

Working log of how StockFlow was built: the steps in order, the problems hit, what was changed, and the checks that were run. Everything here actually happened during development (worked over Dec 3-4, 2026, local time).

## Environment at the start

- Windows, PowerShell 5.1.
- Node.js v24.22.1, npm 11.19.1, Git 2.56.0, Docker 29.9.3 with the engine running - all verified with version commands before starting.
- Project folder: `C:\Users\zyll1\Desktop\StockFlow` (created new; nothing was overwritten).

## Build log

### 1. Planning
- Scope agreed: inventory and purchasing only, no sales data. Five models (Product, Supplier, PurchaseOrder, PurchaseOrderItem, InventoryTransaction). Two workflows: reorder low stock, and receive deliveries.
- Course requirements: Next.js, React, TypeScript, API endpoints, Prisma, PostgreSQL, Docker Compose, Git/GitHub - app and database both running locally through Docker Compose, data surviving restarts.
- Key design rules agreed up front: current stock lives on Product, but every change must write an InventoryTransaction ledger row; PO status controls what is allowed (drafts editable, submitted locked, received read-only); referenced records cannot be deleted; no direct Product-Supplier table (the link comes from purchase history).

### 2. Project scaffold
- `create-next-app` refused the folder name: "name can no longer contain capital letters" (npm naming rule).
- Fix: scaffolded into a temp folder with a lowercase name, moved all files into `Desktop\StockFlow` (robocopy, excluding node_modules), deleted the temp folder, ran `npm install` at the destination, and renamed the package to `stockflow`.
- Result: Next.js 16.5.0, React 19.3.1, TypeScript, App Router, `src/` folder. Git repo initialized by the scaffolder.

### 3. Docker Compose
- Port check: 3000 and 5432 already in use (existing node and PostgreSQL processes), 3001/5433/5434 taken by Windows/WSL helpers. Chose **3002** (app) and **5435** (database). Nothing already running was stopped.
- Created `Dockerfile` (node:22-slim, openssl added for Prisma), `.dockerignore`, `docker-compose.yml` (services `app` + `db`, postgres:16-alpine with a healthcheck, app waits for db healthy, named volume `stockflow_pgdata`), `.env` (localhost:5435 for host-side tools) and `.env.example` (committed template). Added `!.env.example` to `.gitignore`.
- Persistence proof #1: inserted a marker table, ran `docker compose down` then `up`, marker survived, dropped it. Webpage opened at localhost:3002.

### 4. Prisma and the five models
- Installed `prisma@6` and `@prisma/client@6` (major pinned for stability). npm's install-scripts approval held back Prisma's postinstall scripts (warnings shown); migration and client generation worked anyway.
- First migration attempt failed schema validation (P1012): the `InventoryTransaction.purchaseOrder` relation had no opposite field on `PurchaseOrder`. Added the `inventoryTransactions` back-relation, then migration `20261204070159_init_five_models` applied cleanly.
- Verified through psql that all five tables plus `_prisma_migrations` exist.

### 5. Seed data
- `prisma/seed.js` written as plain JavaScript (no extra dependencies) and registered in `package.json`. Prisma warned this config location is deprecated in Prisma 7 - acceptable on v6.
- Idempotency: each record is looked up by natural key first (supplier name, product SKU, PO marker inside notes). Seed was run twice: second run created 0 and skipped everything.
- Created: 3 suppliers, 6 products, 5 purchase orders across all four statuses, 10 ledger rows (6 opening-stock adjustments + 4 receipt rows).
- Verified: every product's `stockQty` equals the sum of its ledger entries (all MATCH). Two products left below reorder point for demos (Cookies 15/36, Water 30/60).

### 6. Prisma Studio
- Started as a hidden background process (`npx prisma studio`) at localhost:5555 for manual data browsing.

### 7. Suppliers feature
- Built: GET/POST `/api/suppliers`, GET/PUT/DELETE `/api/suppliers/[id]`, a validation helper, a shared Prisma client (`src/lib/prisma.ts`), and the suppliers page with success/error banners.
- Problem A: the running dev server did not see newly created files through the Windows-to-Docker bind mount - `/api/suppliers` returned 404 until the app container was restarted. Restarting after adding files became routine.
- Problem B: Next 16 defaults to Turbopack, which has no polling fallback for Docker-on-Windows file watching. Switched the dev script to `next dev --webpack` and set `WATCHPACK_POLLING=true` in compose; hot reload worked correctly from then on.
- Problem C: CSS Modules rejected a bare `button` selector ("Selector button is not pure"); the broken compile briefly caused 500s on API routes too. Button styles were scoped under local classes and everything returned to 200.
- Delete rule: a supplier with purchase orders cannot be deleted - the API returns 409 with a written explanation, and the database's restrict rule backs it up.
- Verified: list, invalid create (400 with per-field messages), create, update, delete, blocked delete. Test supplier removed afterwards.

### 8. Products feature
- Fields: name, unique SKU, read-only current stock, reorder point. New products always start at 0 stock.
- API rejects any payload containing `stockQty` ("Stock cannot be set here..."), requires a positive whole-number reorder point, and refuses duplicate SKUs case-insensitively (409).
- Delete guard: products with purchase-order lines or inventory records are refused (409) with exact counts.
- Verified end to end with curl (JSON sent through temp files after PowerShell mangled inline quotes): blocked delete of Cola (1 PO line + 2 inventory records), allowed delete of an untouched test product, stock unchanged by create/edit. Test data cleaned up afterwards.

### 9. Purchase order drafts
- Endpoints: GET/POST `/api/purchase-orders`, GET/PUT/DELETE `/api/purchase-orders/[id]`, plus a page with a supplier dropdown and a multi-line product editor (quantity + unit cost per line, optional notes).
- Rules enforced server-side: supplier and at least one product required; quantities must be positive whole numbers; unit costs 0 to 99999999; each product only once per order (also a database unique constraint on purchaseOrderId + productId).
- Editing a draft replaces all its lines inside a single `$transaction`. Only DRAFT orders can be edited or deleted (409 otherwise).
- Verified stock never moves for draft operations: identical stock snapshots before create, after create, and after edit/delete.

### 10. Submit action
- `POST /api/purchase-orders/[id]/submit`. The guard is atomic: `updateMany(... where status = "DRAFT")`, so double clicks or simultaneous requests cannot submit twice.
- Verified: submit 200 (DRAFT -> SUBMITTED), re-submit 409, edit 409, delete 409, unknown id 404, ledger count and all stock quantities unchanged.
- Small test hiccup: assumed the new draft would get id 7 but the sequence was at 8 - the first call correctly returned 404, which accidentally verified the not-found path.
- The test order was later removed by direct SQL because the API (by design) refuses to delete submitted orders.

### 11. Receive action
- `POST /api/purchase-orders/[id]/receive`. All work happens in one `$transaction`: claim the order (`updateMany ... where status = "SUBMITTED"`, set RECEIVED + receivedAt), then per line create a RECEIVE ledger row and increment the product stock. Any failure rolls the whole thing back.
- Verified:
  - Receive a DRAFT order -> 409.
  - Receive a SUBMITTED order -> 200: status RECEIVED, receipt time stamped, stock +30/+24, exactly 2 ledger rows.
  - Receive the same order again -> 409, stock unchanged.
  - Two simultaneous receive requests -> exactly one 200 and one 409; stock applied exactly once (checked ledger rows).
  - All-or-nothing: forced a failure by setting a test product's stock to the 32-bit integer maximum so the +100 increment overflowed -> HTTP 500 "Receiving failed. Nothing was changed", order still SUBMITTED, no ledger rows, no partial stock.
- Test orders were reversed by hand afterwards (stock decremented, test ledger rows and orders deleted) so the seed data stayed pristine.

### 12. Inventory history page and navigation
- `GET /api/inventory-transactions` returns the ledger newest first with product name/SKU and the linked order.
- The page is view-only (no edit or delete UI, and no mutation endpoints exist for the ledger) and links each record to `/purchase-orders?order=N`, which auto-opens that order's detail panel.
- Added a site-wide navigation bar (Home, Products, Suppliers, Purchase orders, Inventory history) in `layout.tsx` and renamed the browser title to StockFlow.

### 13. Low-stock dashboard (home page)
- `GET /api/dashboard/low-stock` compares `stockQty <= reorderPoint` inside the database query and joins SUBMITTED order lines (supplier + quantity) to help avoid duplicate purchasing.
- Replaced the create-next-app boilerplate home page. Each row has a Reorder button that opens `/purchase-orders?reorder=<productId>`; the purchase orders page pre-fills that product as the first line and cleans the URL so refreshing does not wipe the draft in progress.
- Verified: API returned the correct two low products with on-order context; boilerplate removed; reorder link target loads. (The table renders client-side after the data fetch, so command-line checks see the page shell only.)

### 14. Persistence check (with real data)
- Snapshotted all five table counts, every product stock, and order #9's status; ran `docker compose down` (without `-v`) then `up`; compared snapshots line by line: identical. Webpage returned 200 after the restart.
- Reconfirmed: plain `down` always keeps the data volume (`stockflow_stockflow_pgdata`); adding `-v` would delete it.

### 15. Code quality (TypeScript, ESLint, production build)
- `tsc --noEmit`: clean from the start.
- ESLint: 9 errors found and fixed:
  - `prisma/seed.js` uses `require()` (valid for a plain Node script) -> added to the ESLint ignore list.
  - Unescaped apostrophe in dashboard text -> reworded.
  - The new `react-hooks/set-state-in-effect` rule flagged setState reachable from effects on four pages -> mount effects were restructured into inline async functions (setState only after awaits); the purchase-orders page's three effects were merged into one; a leftover unused state variable and dead function were removed.
- Production build passed before and after the fixes; every API route is dynamic, so no data is frozen into the build.
- Final state: tsc 0 errors, ESLint 0 errors / 0 warnings, build exit 0. App re-verified running afterwards.

### 16. README
- Rewritten for a fresh downloader: purpose, intended users, stack, quick start, migration and seed commands, page URLs, both workflows, daily commands, data model, troubleshooting.
- Fixed `.env.example` port mismatch (said 5432; the actual setup uses 5435).
- Second audit pass: added the missing `npm install` step, a "wait until the db container is healthy" note, the Windows `copy` alternative, removed overclaims ("tamper-evident" softened; Prisma Studio edit warning added; GitHub wording adjusted because no remote exists yet).

### 17. Architecture and ER diagrams
- `docs/architecture.svg` + `docs/ARCHITECTURE.md`: browser -> app container (pages, API routes, Prisma Client) -> db container -> named volume, plus the Prisma CLI path through host port 5435.
- Problem: the first SVG used typographic characters (em dash, bullet, arrow) that appeared garbled in the user's viewer -> rebuilt as pure ASCII with hyphens and commas (verified 0 non-ASCII bytes).
- Problem: the Docker boundary rectangle was painted after the browser and Prisma CLI arrows, hiding parts of them -> layers reordered so connections draw on top; the storage note was reworded and later trimmed to one sentence.
- `docs/er-diagram.svg` generated from the actual schema: five entities with PK/FK markers and enum values, the composite unique on PurchaseOrderItem, all five one-to-many relationships, and the optional link drawn as a dashed purple line with 0..1 next to PurchaseOrder and 0..N next to InventoryTransaction.

## Checks run (summary)

- Page loads (HTTP 200) after every feature.
- API happy paths plus validation failures (400/404/409) for suppliers, products, and purchase orders.
- Delete guards: referenced suppliers/products and non-draft orders are refused.
- Stock invariance for all non-receiving operations (snapshots before/after).
- Exactly-once receiving: repeated clicks and simultaneous requests.
- All-or-nothing receiving: forced failure produced a full rollback.
- Restart persistence: marker table first, then a full snapshot comparison with real data.
- Seed idempotency: run twice, second run created nothing.
- TypeScript check, ESLint, production build.
