# StockFlow

StockFlow is an inventory and purchasing web application for a **small retail store**. It answers one everyday question — *what is running low, who do I order it from, and what has arrived?* — with two connected workflows and a complete audit trail of every stock movement (view-only inside the app).

Built as a course project (ISBA2438, Santa Clara University).

## Who it is for

A store owner or stock clerk who needs to:

- see at a glance which products are at or below their reorder point,
- create purchase orders for a supplier without ordering the same thing twice,
- record deliveries exactly as they arrive, and
- keep an audit trail of every stock movement.

StockFlow intentionally has **no sales features** — it covers buying and stocking only.

## Technologies

| Layer | Choice |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, CSS Modules |
| Backend | Next.js API route handlers (TypeScript) |
| Database access | Prisma 6 ORM |
| Database | PostgreSQL 16 |
| Infrastructure | Docker Compose (app + database containers) |
| Version control | Git (GitHub remote added when publishing) |

## Quick start (from a fresh download)

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (running)
- [Node.js LTS](https://nodejs.org) (includes `npm`) — used for Prisma command-line tools
- [Git](https://git-scm.com)

### 1. Get the code

```bash
git clone https://github.com/yzhang56-scu/ISBA2438_Final_StockFlow.git
cd ISBA2438_Final_StockFlow
```

### 2. Configure the environment

```bash
cp .env.example .env
```

(On Windows Command Prompt, use `copy .env.example .env` instead. In PowerShell, `cp` works as-is.)

The example values work out of the box because they match `docker-compose.yml`:

```env
DATABASE_URL="postgresql://stockflow:stockflow@localhost:5435/stockflow?schema=public"
```

(`stockflow:stockflow` are local development credentials defined in `docker-compose.yml` — they are examples only, not secrets. Change them in both files if you like.)

> **Why port 5435 and not 5432?** On the developer's machine, ports 3000 and 5432 were already occupied, so the app is published on **3002** and the database on **5435**. If those conflict with something on your machine, change the *left-hand* port numbers in `docker-compose.yml` (and the port in `.env` to match the database).

### 3. Install Node dependencies

```bash
npm install
npx prisma generate
```

The app itself runs inside Docker, but the Prisma command-line tools (migrations, seed, Studio) come from these local dependencies, pinned to the project's Prisma version. The second command prepares the Prisma Client from the schema for those tools — some newer npm versions skip package install scripts during `npm install`, which would otherwise leave it ungenerated.

### 4. Start both containers

```bash
docker compose up -d --build
```

This starts the PostgreSQL database and the Next.js app together. The first start takes a minute (dependencies install inside the app container).

### 5. Create the database tables

```bash
npx prisma migrate deploy
```

> If this says it cannot reach the database, the database container is still starting up. Run `docker compose ps` and wait until `stockflow-db` shows `(healthy)`, then try again.

### 6. Load sample data (optional but recommended)

```bash
npx prisma db seed
```

Adds 3 suppliers, 6 products, and 5 purchase orders in different statuses — including two products below their reorder point so the dashboard has something to show. The seed is **idempotent**: running it again skips everything that already exists and never edits or deletes your data.

### 7. Open StockFlow

| Page | URL |
|---|---|
| Dashboard (low stock + reorder) | http://localhost:3002/ |
| Products | http://localhost:3002/products |
| Suppliers | http://localhost:3002/suppliers |
| Purchase orders | http://localhost:3002/purchase-orders |
| Inventory history | http://localhost:3002/inventory-history |

A navigation bar at the top links to all pages.

## The two main workflows

### Workflow 1 — Reorder low stock

1. Open the **Dashboard** (home page). Products whose stock is at or below their reorder point are listed with their stock in red, each showing how many units are *already on order* from a submitted purchase order (so you don't double-order).
2. Click **Reorder** on a product. The purchase order page opens with that product pre-selected as the first line.
3. Choose a **supplier**, enter a **quantity** and **unit cost** per line (add as many products as you need), and click **Save draft**.
4. Drafts can be edited or deleted freely. When you are ready to commit, click **Submit** and confirm — a submitted order can no longer be changed or deleted.

**Validation built in:** quantities must be positive whole numbers, unit costs cannot be negative, each product may appear only once per order, and SKUs must be unique.

### Workflow 2 — Receive a delivery

1. Open **Purchase orders** and find a **SUBMITTED** order (amber pill).
2. Click **Receive** and confirm.
3. In one all-or-nothing step, StockFlow: increases each product's stock, writes one RECEIVE record per line into the inventory ledger, marks the order **RECEIVED**, and stamps the receipt time.

Receiving is designed to be safe under pressure: a repeated click or two simultaneous requests cannot add stock twice, and if any step fails, nothing changes at all.

### Checking the history

The **Inventory history** page is a view-only ledger of every stock movement — date, product, movement type, signed quantity, and a link to the purchase order that caused it. Ledger records cannot be edited or deleted, which is what keeps the stock numbers trustworthy.

## Daily commands

All commands run in the project folder.

| Task | Command |
|---|---|
| Start app + database | `docker compose up -d --build` |
| Stop (keeps all data) | `docker compose down` |
| Start again later | `docker compose up -d` |
| Restart just the app | `docker compose restart app` |
| Apply pending migrations | `npx prisma migrate deploy` |
| Create a migration after schema changes | `npx prisma migrate dev --name <change-name>` |
| Re-run sample data (safe) | `npx prisma db seed` |
| Browse data visually | `npx prisma studio` → http://localhost:5555 (bypasses app rules and can edit data — use with care) |
| App logs | `docker compose logs -f app` |

> **Never** run `docker compose down -v` — the `-v` flag deletes the database volume and with it all your data. Plain `down` is always safe.

## Data model

```
Supplier ──1───*──> PurchaseOrder ──1───*──> PurchaseOrderItem <──*───1── Product
                                                                      │
                                                                      1
                                                                      *
                                                           InventoryTransaction
```

| Model | Purpose | Key fields |
|---|---|---|
| Product | Something the store stocks | `name`, `sku` (unique), `stockQty`, `reorderPoint` |
| Supplier | Who you buy from | `name`, contact details |
| PurchaseOrder | One order to one supplier | `status`: DRAFT → SUBMITTED → RECEIVED (or CANCELLED), `receivedAt` |
| PurchaseOrderItem | One line on an order | `quantity`, `unitCost`; one product per order |
| InventoryTransaction | Immutable stock ledger entry | `type`: RECEIVE / ADJUSTMENT, signed `quantityDelta`, optional order link |

**Rules worth knowing:**

- Product stock changes **only** through recorded ledger entries — receiving deliveries, plus opening-stock adjustments (used by the seed). There is no screen for editing stock directly, so the current stock always equals the sum of the ledger entries.
- Suppliers and products with purchase or stock history cannot be deleted, so records always stay traceable.
- Stock only moves when an order is **received**; creating, editing, or deleting drafts and submitting never touch stock.

## Project structure

```
StockFlow/
├── docker-compose.yml        # app + PostgreSQL, named volume for data
├── Dockerfile                # packages the Next.js app
├── prisma/
│   ├── schema.prisma         # the 5 models
│   ├── migrations/           # database change history
│   └── seed.js               # idempotent sample data
└── src/
    ├── app/                  # pages + API route handlers
    │   ├── page.tsx          # low-stock dashboard (home)
    │   ├── products/  suppliers/  purchase-orders/  inventory-history/
    │   └── api/              # REST endpoints used by the pages
    └── lib/                  # Prisma client + input validation
```

## Troubleshooting

- **"Cannot connect to the Docker daemon"** — start Docker Desktop first.
- **Port already in use** — change the published ports in `docker-compose.yml` (e.g. `"3003:3000"`) and the port in `.env`, then `docker compose up -d`.
- **First start is slow** — the app container installs its npm dependencies on boot; later starts are faster.
- **PowerShell blocks `npm` with a "running scripts is disabled" error (Windows)** — a script-execution policy quirk. Run the command in a regular Command Prompt window, or use `npm.cmd` instead of `npm`.
- **Seed fails with "@prisma/client did not initialize yet"** — the Prisma Client was not generated (newer npm versions can skip the install scripts that generate it). Run `npx prisma generate`, then retry the seed.
- **Database seems empty after a restart** — make sure you did not run `docker compose down -v`; plain `down` keeps the data volume.
