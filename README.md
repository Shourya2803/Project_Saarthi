# Mini Morning Brief

A deterministic, full-stack web application that converts end-of-day stock price data into a concise, fact-only daily briefing for a personal watchlist.

> **Strictly factual & deterministic:** No generative AI, no LLM calls, and no investment advice (never buy/sell/hold, targets, or predictions). Every metric, flag, severity level, summary sentence, and card order is computed in code from exact `decimal.js` business rules.

**Live Demo:** `<ADD_VERCEL_URL_AFTER_DEPLOY>`  
**API Base URL:** `<ADD_RENDER_URL_AFTER_DEPLOY>/api`

---

## Table of Contents

- [Overview & Features](#overview--features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Where Things Live (Code Map)](#where-things-live-code-map)
- [Quick Start](#quick-start)
  - [Option 1: One-Command Docker Setup](#option-1-one-command-docker-setup)
  - [Option 2: Local Dev with Supabase PostgreSQL](#option-2-local-dev-with-supabase-postgresql)
- [Data Import & Bad-Row Policy](#data-import--bad-row-policy)
- [Brief Engine & Rules](#brief-engine--rules)
- [API Reference](#api-reference)
- [Database Schema](#database-schema)
- [Environment Variables](#environment-variables)
- [Running Tests](#running-tests)
- [Key Design Decisions & Trade-offs](#key-design-decisions--trade-offs)
- [Limitations](#limitations)
- [What I Would Improve With More Time](#what-i-would-improve-with-more-time)
- [Time Spent](#time-spent)
- [Deployment](#deployment)

---

## Overview & Features

- **Available Instruments Browser**: View and search all 8 fictional instruments imported from the sample dataset by symbol, name, or sector.
- **Personal Watchlist Management**: Add and remove stocks with duplicate prevention (`409 Conflict`), optimistic instant UI updates with automatic rollback on error, and non-destructive deletes (removing from `watchlist` never deletes the instrument or its price history).
- **Daily Morning Brief Dashboard**:
  - Displays the data date clearly (e.g., **`Data as of 17 Dec 2026`**) along with a date picker and trading-session selector to inspect historical dates.
  - Summary cards showing watchlist total and `Critical` / `Caution` / `Info` counts derived strictly from backend responses.
  - One responsive card per watchlisted stock with `₹` INR formatting, closing price, previous close (and its actual prior trading date), daily change %, volume, previous 20-day average volume, volume ratio, previous 20-day closing high/low, a **plain-fact summary sentence** generated from a code template, and colour-coded + icon + text flag badges.
- **Honest Edge-Case Handling**:
  - Missing values render as `—` (never `0`).
  - Stocks with fewer than `21` stock-specific trading records display **`Not enough history`**, omit 20-day metrics, and emit **no flags**.
  - Dates with no price row display **`No data available for this date.`**
- **Idempotent Python CSV Importer**: Strict validation, OHLC integrity checks, duplicate/conflict resolution, single-transaction upserts, and a structured summary log.
- **Responsive & Accessible UI**: Desktop sidebar, mobile drawer, keyboard-accessible modal dialogs, semantic HTML, tabular numerals, and non-color-only severity indicators.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide React |
| Backend | Node.js, Express 4, TypeScript, Zod, `decimal.js` |
| Database | PostgreSQL 16 (Docker locally / Supabase in production), Prisma ORM 6 with migrations |
| Data Importer | Python 3, `pandas`, `psycopg` (v3), `python-dotenv` |
| Testing | Vitest, Supertest, React Testing Library, `pytest` |
| Deployment | Vercel (frontend), Render (backend), Supabase (PostgreSQL), Docker Compose (local) |

---

## Architecture

```mermaid
flowchart LR
  CSV["importer/data/stocks.csv"] --> IMP["Python CSV Importer (pandas + psycopg)"]
  IMP -->|"Single-transaction upsert"| DB[("PostgreSQL (Docker / Supabase)")]
  FE["Next.js App (Vercel)"] <-->|"REST JSON (/api)"| BE["Express + TypeScript API (Render)"]
  BE <-->|"Prisma + single-query SQL"| DB
```

See [docs/architecture.md](docs/architecture.md) and [docs/business-logic.md](docs/business-logic.md) for deeper technical notes.

---

## Where Things Live (Code Map)

| Area | Key Files | Responsibility |
|---|---|---|
| **Data Importer** | [importer/scripts/import_stocks.py](importer/scripts/import_stocks.py) | CSV validation, OHLC checks, duplicate detection, URL normalization, single-transaction PostgreSQL upserts |
| **Sample Dataset** | [importer/data/stocks.csv](importer/data/stocks.csv) | 445 rows covering 8 fictional stocks (`2026-09-21` to `2026-12-17`) |
| **Database Schema & Migrations** | [backend/prisma/schema.prisma](backend/prisma/schema.prisma), [migration.sql](backend/prisma/migrations/20261225000000_init/migration.sql) | Normalized tables (`instruments`, `price_history`, `watchlist`), indexes, and SQL `CHECK` constraints |
| **Brief Engine (Core Logic)** | [backend/src/services/calculation.service.ts](backend/src/services/calculation.service.ts) | Decimal-safe metric math, flag rules, `< 21` days guard, summary sentence template, deterministic sorting, summary counts |
| **Brief Orchestration** | [backend/src/services/brief.service.ts](backend/src/services/brief.service.ts) | Fetches available dates, watchlist, and recent 21 sessions in one window query, then invokes `calculation.service.ts` |
| **API Routes & Controllers** | [backend/src/routes/](backend/src/routes/), [backend/src/controllers/](backend/src/controllers/) | `/api/instruments`, `/api/watchlist`, `/api/brief`, Zod request validation, centralized error envelope |
| **Data Access (Repositories)** | [backend/src/repositories/](backend/src/repositories/) | Prisma repositories including atomic single-round-trip CTE SQL for watchlist add/remove |
| **Web App Pages** | [frontend/src/app/page.tsx](frontend/src/app/page.tsx), [frontend/src/app/watchlist/page.tsx](frontend/src/app/watchlist/page.tsx) | Morning Brief dashboard and Watchlist management routes |
| **UI Components & Hooks** | [frontend/src/components/](frontend/src/components/), [frontend/src/hooks/](frontend/src/hooks/) | `BriefHeader`, `SummaryCards`, `StockBriefCard`, `WatchlistTable`, `AddStockDialog`, `useBrief`, `useWatchlist` (optimistic updates) |
| **Formatting & API Client** | [frontend/src/lib/utils.ts](frontend/src/lib/utils.ts), [frontend/src/lib/api.ts](frontend/src/lib/api.ts) | `₹` INR formatting (`en-IN`), `17 Dec 2026` date formatting, typed fetch wrapper |
| **Tests** | [backend/tests/](backend/tests/), [importer/tests/test_importer.py](importer/tests/test_importer.py), `frontend/src/components/**/*.test.tsx` | Brief engine unit tests, API integration tests, importer tests, React component tests |

---

## Quick Start

### Option 1: One-Command Docker Setup

Starts **PostgreSQL**, **backend API** (with automatic Prisma migration), and **frontend** together:

```bash
docker compose up --build
```

Then in a separate terminal, seed the sample CSV into PostgreSQL:

```bash
cd importer
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python scripts/import_stocks.py
```

Open `http://localhost:3000` (API health check: `http://localhost:5000/health`).

### Option 2: Local Dev with Supabase PostgreSQL

If you don't have Docker installed locally:

```bash
# 1. Backend env, dependencies, migrations & Prisma client
cd backend
cp .env.example .env          # set DATABASE_URL (:6543?pgbouncer=true&sslmode=require) & DIRECT_URL (:5432?sslmode=require)
npm install
npx prisma migrate deploy
npx prisma generate

# 2. Importer env & CSV seed
cd ../importer
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # match Supabase DIRECT_URL / DATABASE_URL
python scripts/import_stocks.py

# 3. Frontend env & dependencies
cd ../frontend
cp .env.example .env.local    # NEXT_PUBLIC_API_URL=http://localhost:5000/api
npm install
```

Start both servers in two terminals from the repo root:

```bash
npm run backend:dev    # http://localhost:5000
npm run frontend:dev   # http://localhost:3000
```

> **URL-encoding tip:** If your Supabase DB password contains special characters (e.g., `@`, `#`, `/`), URL-encode them in `.env` (`@` → `%40`, `#` → `%23`, `/` → `%2F`). Always run `npx prisma` commands from inside `backend/` so Prisma reads `backend/.env`.

---

## Data Import & Bad-Row Policy

Run the importer directly or in validation-only dry-run mode:

```bash
cd importer
python scripts/import_stocks.py --dry-run   # validate CSV only, no DB required
python scripts/import_stocks.py             # idempotent single-transaction upsert
```

### How Bad Rows & Duplicates Are Handled

1. **Row-level validation runs first** (before duplicate grouping) so a corrupted row never poisons a clean row for the same `(date, symbol)`:
   - Rejects missing or impossible dates (e.g., `2026-13-01`).
   - Rejects missing `symbol`, `name`, or `sector`.
   - Rejects missing, non-numeric, zero, or negative OHLC prices.
   - Rejects missing, non-integer, or negative `volume`.
   - Rejects OHLC integrity violations (`high < low`, `high < open`, `high < close`, `low > open`, `low > close`).
2. **Duplicate `(date, symbol)` handling** among valid rows:
   - **Exact duplicates** (all columns identical): keeps the first row deterministically and logs extra row(s) as skipped.
   - **Conflicting duplicates** (same key, different values): rejects the entire ambiguous group and logs every row in it rather than guessing.
3. **Sorting & single-transaction upsert**:
   - Valid rows are sorted by `(symbol, date)` and upserted inside one PostgreSQL transaction via `ON CONFLICT ... DO UPDATE`.
   - Re-running the importer updates existing rows in place and creates zero duplicates.

### Actual Sample Dataset Result (`importer/data/stocks.csv`)

| Metric | Count | Details |
|---|---:|---|
| Total CSV rows | `445` | 8 fictional stocks (`2026-09-21` to `2026-12-17`) |
| Valid unique rows | `441` | Inserted idempotently |
| Rejected rows | `3` | Row `145` (`BHARATCHEM`, `2026-12-11`): missing volume (valid duplicate row `176` kept) · Row `322` (`CORALBANK`, `2026-13-01`): invalid date · Row `395` (`EVERGREENFMCG`, `2026-12-04`): negative close `-5` (valid duplicate row `177` kept) |
| Exact duplicates skipped | `1` | Row `153` (`ALPHAENG`, `2026-11-04`): identical to row `7` |

Dataset gaps preserved honestly:
- `GANGAPHARMA` has no record on `2026-12-04` (`60` sessions).
- `HORIZONAUTO` has only `15` sessions (`2026-11-27` to `2026-12-17`) → triggers **`Not enough history`** with zero flags.

---

## Brief Engine & Rules

All calculations run on unrounded `Decimal` values in [calculation.service.ts](backend/src/services/calculation.service.ts). Rounding is applied only when serializing display fields and building sentences.

| Fact | Formula |
|---|---|
| Close | Closing price on the brief date |
| Day change % | `((close - previousClose) / previousClose) * 100` using the stock's **previous available trading session** (never calendar-day subtraction) |
| 20-day avg volume | `SUM(previous 20 volumes) / 20` (excludes brief date) |
| Volume ratio | `volume / averagePrevious20DayVolume` (unavailable if average is `0`) |
| 20-day high / low | `MAX` / `MIN` of closing prices over the previous 20 available trading sessions (excludes brief date) |

| Flag | Level | Rule |
|---|---|---|
| `LARGE_MOVE` | `CRITICAL` | `ABS(dayChangePercent) >= 5` |
| `NOTABLE_MOVE` | `CAUTION` | `2 <= ABS(dayChangePercent) < 5` |
| `VOLUME_SPIKE` | `CAUTION` | `volumeRatio >= 2.0` |
| `NEW_20_DAY_HIGH` | `INFO` | `close > previous20DayHigh` (strict inequality) |
| `NEW_20_DAY_LOW` | `INFO` | `close < previous20DayLow` (strict inequality) |

- **Minimum history rule:** A stock must have at least `21` trading records up to the brief date (`current + 20 prior`). Otherwise status is `INSUFFICIENT_HISTORY`, **`Not enough history`** is shown, 20-day metrics are `null` (`—`), and **no flags are emitted**.
- **Card ordering:** Highest flag level (`CRITICAL > CAUTION > INFO > NONE`), then unrounded `ABS(dayChangePercent)` descending (`null` last), then `symbol` ascending as a deterministic tie-breaker.
- **Template sentence:** Built strictly from calculated facts (no AI), e.g.:
  > `ALPHAENG closed at ₹1,412.71, up 3.20%, on 2.6 times its 20-day average volume.`

---

## API Reference

Base path: `/api` (all endpoints return `{ success: true, data: ... }` or `{ success: false, error: { code, message } }`).

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Service health check |
| `GET` | `/api/instruments?search=` | List/filter available instruments by symbol, name, or sector |
| `GET` | `/api/watchlist` | List current watchlisted instruments |
| `POST` | `/api/watchlist` | Body `{ "symbol": "ALPHAENG" }` → `201 Created`, `400` invalid, `404` unknown, `409` duplicate |
| `DELETE` | `/api/watchlist/:symbol` | Remove from watchlist (`200 OK` or `404 Not Found`) |
| `GET` | `/api/brief?date=YYYY-MM-DD` | Generate brief for date (defaults to latest available date in DB; `400` on invalid/impossible dates) |

### Example `GET /api/brief` Stock Entry

```json
{
  "symbol": "ALPHAENG",
  "name": "Alpha Engineering Ltd",
  "sector": "Capital Goods",
  "status": "AVAILABLE",
  "statusMessage": null,
  "historyCount": 21,
  "requiredHistoryCount": 21,
  "unavailableMetrics": [],
  "highestSeverity": "CAUTION",
  "summarySentence": "ALPHAENG closed at ₹1,412.71, up 3.20%, on 2.6 times its 20-day average volume.",
  "metrics": {
    "close": 1412.71,
    "previousClose": 1368.91,
    "previousCloseDate": "2026-12-16",
    "dailyChangePercent": 3.2,
    "volume": 468000,
    "averagePrevious20DayVolume": 177126,
    "volumeRatio": 2.64,
    "previous20DayHigh": 1385.55,
    "previous20DayLow": 1274
  },
  "flags": [
    {
      "type": "NOTABLE_MOVE",
      "severity": "CAUTION",
      "message": "ALPHAENG gained 3.2% compared with its previous trading session."
    },
    {
      "type": "VOLUME_SPIKE",
      "severity": "CAUTION",
      "message": "ALPHAENG traded at 2.6x its average volume over the previous 20 trading sessions."
    },
    {
      "type": "NEW_20_DAY_HIGH",
      "severity": "INFO",
      "message": "ALPHAENG closed above its previous 20-day closing high."
    }
  ]
}
```

---

## Database Schema

Normalized across three PostgreSQL tables (created exclusively via Prisma migrations):

- **`instruments`**: `id`, `symbol` (`UNIQUE`), `name`, `sector`, timestamps
- **`price_history`**: `id`, `instrument_id` (`FK → instruments`), `date`, `open`, `high`, `low`, `close` (`DECIMAL(14,4)` with `> 0` and OHLC `CHECK` constraints), `volume` (`BIGINT >= 0`), unique `(instrument_id, date)`, index `(instrument_id, date DESC)` and `(date)`
- **`watchlist`**: `id`, `instrument_id` (`UNIQUE FK → instruments`), `created_at`

---

## Environment Variables

Only `.env.example` templates are committed; real `.env` / `.env.local` files are gitignored.

| File | Variable | Purpose |
|---|---|---|
| `backend/.env` | `NODE_ENV`, `PORT`, `FRONTEND_URL` | Runtime config & comma-separated CORS allowlist |
| `backend/.env` | `DATABASE_URL` | PostgreSQL runtime URL (Supabase `:6543?pgbouncer=true&sslmode=require` or local Docker) |
| `backend/.env` | `DIRECT_URL` | Direct/session URL for Prisma migrations (`:5432?sslmode=require` or local Docker) |
| `importer/.env` | `DIRECT_URL`, `DATABASE_URL` | Importer DB connection (`DIRECT_URL` preferred; `pgbouncer=true` auto-stripped) |
| `frontend/.env.local` | `NEXT_PUBLIC_API_URL` | Backend API base URL including `/api` (e.g., `http://localhost:5000/api`) |

---

## Running Tests

```bash
# Backend unit + API tests (21 tests)
npm run backend:test

# Frontend React Testing Library tests (5 tests)
npm run frontend:test

# Python importer tests (15 tests)
importer/.venv/Scripts/pytest -v importer/tests    # macOS/Linux: importer/.venv/bin/pytest -v importer/tests

# Typechecks & lint
npm --prefix backend run typecheck
npm --prefix backend run lint
npm --prefix frontend run typecheck
```

---

## Key Design Decisions & Trade-offs

- **Express instead of NestJS**: Kept the API lightweight and easy to trace in a 4–8 hour scope while preserving clean layered separation (`routes → controllers → services → repositories`) and dependency injection for fast in-memory tests.
- **`decimal.js` + unrounded threshold evaluation**: Prevents floating-point edge bugs (e.g., `1.999%` rounding up to `2.0%` and falsely triggering `NOTABLE_MOVE`, or `4.999%` falsely triggering `CRITICAL`).
- **Single-round-trip SQL for remote DB latency**:
  - Brief generation uses a single PostgreSQL window query to fetch up to `21` sessions per watchlisted stock (no N+1 queries).
  - Watchlist add uses one atomic CTE (`INSERT ... ON CONFLICT DO NOTHING RETURNING`) and delete uses one `DELETE ... USING ... RETURNING`, cutting remote Supabase round-trips from ~6 → 1 and ~4 → 1 while removing duplicate-insert race conditions.
- **Optimistic UI updates on Watchlist**: Adding/removing stocks updates immediately with automatic rollback and an error toast on failure, keeping interactions snappy even against a remote database.
- **Single-user schema (ready for multi-user)**: Matches the assignment scope without unnecessary auth boilerplate; adding `user_id` and changing the unique key to `(user_id, instrument_id)` on `watchlist` extends it cleanly later.
- **Exact-duplicate dedup + conflicting-duplicate rejection**: Preserves unambiguous records from messy vendor feeds while refusing to guess when two rows disagree on the same `(date, symbol)`.
- **Static dataset date default**: When `?date=` is omitted, the API defaults to the latest available trading date in PostgreSQL rather than today's system clock.

---

## Limitations

- Single-user app (no authentication or per-user watchlists).
- Static fictional dataset (`2026-09-21` to `2026-12-17`); no live market feed.
- Strictly deterministic rules — no news attribution, predictions, or trade execution.
- Stocks with fewer than `21` sessions (`HORIZONAUTO` has `15`) cannot produce 20-day metrics or flags.

---

## What I Would Improve With More Time

- Add a **sector summary bar** (stocks up/down per sector) and lightweight **price/volume sparklines** using actual OHLCV history.
- Add **GitHub Actions CI** running Vitest, `pytest`, typechecks, and ESLint on every push.
- Add **multi-user authentication** with per-user watchlists.
- Add **batch `executemany` / `COPY`** in the Python importer for much faster large-CSV loads over remote connections, plus an `import_runs` audit table.
- Add **Playwright end-to-end tests** against a containerized PostgreSQL instance.
- Host PostgreSQL in a closer region (e.g., `ap-south-1` Mumbai instead of `eu-west-2` London) to reduce raw round-trip latency from ~300 ms to ~20–50 ms.

---

## Time Spent

- Approximately **6–8 hours** end-to-end *(update with your exact time before submitting)* — covering schema design, idempotent Python CSV importer, deterministic brief engine & unit tests, Express API, Next.js dashboard, performance optimization, and Supabase/deployment setup.

---

## Deployment

### 1. Database — Supabase PostgreSQL
1. Create a project on [Supabase](https://supabase.com) (choose a region close to your users/API, e.g., `ap-south-1` or `eu-west-2`).
2. Copy the **Transaction pooler (`:6543`)** URI as `DATABASE_URL` (append `?pgbouncer=true&sslmode=require`) and the **Session pooler (`:5432`)** URI as `DIRECT_URL` (append `?sslmode=require`).
3. Apply migrations from `backend/`: `npx prisma migrate deploy`.
4. Seed data from `importer/`: `python scripts/import_stocks.py`.

### 2. Backend — Render
1. Push this repository to GitHub (private repo).
2. Create a Web Service / Blueprint on [Render](https://render.com) using [render.yaml](render.yaml) (root directory: `backend`, health check: `/health`).
3. Set env vars: `NODE_ENV=production`, `PORT=5000`, `DATABASE_URL`, `DIRECT_URL`, `FRONTEND_URL=<your-vercel-url>`.

### 3. Frontend — Vercel
1. Import the GitHub repository in [Vercel](https://vercel.com) with Root Directory set to `frontend` (uses [frontend/vercel.json](frontend/vercel.json)).
2. Set `NEXT_PUBLIC_API_URL=<your-render-url>/api` and deploy.
3. Copy the live Vercel URL back into Render's `FRONTEND_URL` env var (for CORS) and into the top of this README.
