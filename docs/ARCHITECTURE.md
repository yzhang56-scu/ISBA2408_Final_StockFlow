# StockFlow — System Architecture

![StockFlow system architecture](./architecture.svg)

*(Open `docs/architecture.svg` in any browser to view the diagram full-size — GitHub also renders it automatically.)*

## How data flows

1. **You open a page** — the browser requests `http://localhost:3002`, which Docker publishes to the app container's port 3000.
2. **Pages call the API** — every page is a React page inside the same Next.js server, and it reads its data by calling that server's own API route handlers (`fetch("/api/...")`).
3. **API handlers talk to the database through Prisma** — the handlers import one shared, typed Prisma Client (`src/lib/prisma.ts`), which sends SQL to PostgreSQL over Docker's internal network using the hostname `db` and port 5432. The database is never exposed to the browser — the API layer is the only way in.
4. **Everything is recorded** — writes go to PostgreSQL, which stores its files in the Docker **named volume** `stockflow_stockflow_pgdata`. Product stock is always the sum of the immutable `InventoryTransaction` ledger.
5. **Tools on your computer** — the Prisma CLI (migrations, seed, Prisma Studio) connects through the published host port 5435 using the `.env` file.

## Docker's role

`docker-compose.yml` defines exactly two services, and one command — `docker compose up -d --build` — starts both of them together:

- **`db` (PostgreSQL 16)** — the database engine. It has a healthcheck (`pg_isready`), and the app is not started until the database reports healthy.
- **`app` (Next.js)** — the application. It receives the database connection string as an environment variable (`DATABASE_URL=...db:5432...`), so inside Docker the app reaches the database by its service name, not `localhost`.

What Docker gives this project:

- **One-command startup** — no local PostgreSQL installation; anyone with Docker runs the whole stack identically.
- **Isolation** — dependencies install inside the app container, so your computer stays clean and versions are consistent.
- **Persistence** — the database's files live in a named volume, separate from the containers. Restarting, stopping, or rebuilding containers never loses data; only `docker compose down -v` deletes the volume.
- **Port publishing** — the host ports (app **3002**, database **5435**) were chosen because 3000/5432 were already in use; they can be changed in `docker-compose.yml` if needed.
