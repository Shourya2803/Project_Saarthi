# Architecture — Mini Morning Brief

## Overview

Mini Morning Brief is a deterministic, single-user full-stack web application designed as a clean monorepo with strict separation of concerns across four components:

1. **Python CSV Importer (`importer/`)** — Validates, deduplicates, sorts, and idempotently upserts historical stock data into PostgreSQL.
2. **PostgreSQL Database (`backend/prisma/`)** — Normalized relational schema with `DECIMAL(14,4)` prices, `BIGINT` volume, foreign keys, unique constraints, indexes, and DB-level `CHECK` constraints.
3. **Express + TypeScript REST API (`backend/`)** — Layered architecture (`routes -> controllers -> services -> repositories`). All calculations, alert rules, sentence templates, and sorting live exclusively in `src/services/calculation.service.ts`.
4. **Next.js App Router Frontend (`frontend/`)** — Responsive SaaS dashboard and watchlist manager consuming the REST API with zero duplicated business logic.

## System Diagram

```mermaid
flowchart LR
  CSV["importer/data/stocks.csv"] --> IMP["Python Importer (pandas + psycopg)"]
  IMP -->|"Transactional upserts"| DB[("PostgreSQL (Neon / Docker)")]
  UI["Next.js Frontend (Vercel)"] <-->|"REST JSON (/api)"| API["Express + TS API (Render)"]
  API <-->|"Prisma + parameterized window SQL"| DB
```

## Key Architectural Decisions

### 1. Repository Interfaces & Zero N+1 Queries
The backend defines explicit repository interfaces (`InstrumentRepository`, `PriceRepository`, `WatchlistRepository`). Production wires Prisma implementations; tests inject in-memory repositories through the `createApp(deps)` factory so API routes, validation, services, and error handlers are tested together without needing a live database container.

For brief generation, `PrismaPriceRepository.getRecentPricesByInstrument` executes a single parameterized PostgreSQL window query:

```sql
ROW_NUMBER() OVER (PARTITION BY instrument_id ORDER BY date DESC) AS rn
```

fetching at most `21` rows per watchlisted instrument in one database round trip.

### 2. Financial Arithmetic Precision
Prices are stored as PostgreSQL `DECIMAL(14,4)` and volumes as `BIGINT`. Inside `calculation.service.ts`, all calculations and threshold comparisons use `decimal.js` on **unrounded** values. Rounding occurs strictly at presentation time (`2` decimals for prices/percentages/ratios, `1` decimal in generated prose templates).

### 3. UTC-Safe Date Handling
All trading dates use PostgreSQL `DATE` columns and are parsed/formatted using explicit UTC helpers (`date.utils.ts`) to prevent timezone off-by-one shifts across server regions.

### 4. Transaction Strategy in the Importer
Row-level validation runs in memory before duplicate grouping and before opening a database transaction. Invalid rows and ambiguous duplicate groups are logged and skipped without poisoning valid rows. All valid, deduplicated records are then upserted inside a single PostgreSQL transaction so a DB failure never leaves a partial import committed.

### 5. Frontend Stale-Data Prevention
`useBrief` aborts in-flight requests via `AbortController` and clears previous brief state immediately when the selected date changes, ensuring metrics from a prior date are never displayed under a newly chosen date.
