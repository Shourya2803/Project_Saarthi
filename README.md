# Mini Morning Brief

A deterministic, full-stack web application that converts raw historical stock price data into a concise, accurate, rule-based daily briefing for a single user's personal watchlist.

> **Deterministic guarantee:** No generative AI or LLM APIs are used. Every metric, alert flag, severity classification, prose observation, and card order is computed explicitly in the backend using decimal-safe business logic.

---

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Folder Structure](#folder-structure)
- [Database Design](#database-design)
- [Data Import Instructions](#data-import-instructions)
- [Business Logic](#business-logic)
- [API Documentation](#api-documentation)
- [Local Setup](#local-setup)
- [Environment Variables](#environment-variables)
- [Running Tests](#running-tests)
- [Design Decisions & Trade-offs](#design-decisions--trade-offs)
- [Limitations](#limitations)
- [Future Improvements](#future-improvements)
- [Deployment](#deployment)

---

## Features

- **Available Instruments Browser**: View and search all fictional stocks imported from the company dataset by symbol, company name, or sector.
- **Personal Watchlist Management**: Add and remove stocks with duplicate prevention and immediate feedback. Deleting a watchlist entry never removes the underlying instrument or price history.
- **Daily Morning Brief Dashboard**:
  - Summary cards showing watchlist total, Critical, Caution, and Info alert counts derived from backend responses.
  - Detailed stock cards displaying close, previous close (and its actual prior trading date), daily percentage change, volume, 20-day average volume, volume ratio, previous 20-day closing high, previous 20-day closing low, severity badges (text + icon + color), and factual observations.
  - Date picker and trading-session selector to inspect historical dates or verify missing-date handling.
  - Severity filter chips that preserve the server-defined ordering.
- **Honest Data Representation**: Missing values render as `—` (never `0`). Stocks with fewer than 21 total records clearly display `Not enough history` without fabricating 20-day metrics or flags. Missing dates display `No data available for this date.`
- **Responsive & Accessible UI**: Desktop sidebar, mobile slide-over drawer, keyboard-accessible modal dialogs, semantic HTML, tabular numerals, and non-color-only severity indicators.
- **Idempotent Python CSV Importer**: Strict validation, OHLC integrity checks, duplicate detection, transaction-safe upserts, and structured import summaries.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide React |
| Backend | Node.js, Express 4, TypeScript, Zod, `decimal.js` |
| Database | PostgreSQL 16, Prisma ORM 6, Prisma Migrations |
| Data Importer | Python 3, `pandas`, `psycopg` (v3), `python-dotenv` |
| Testing | Vitest, Supertest, React Testing Library, `pytest` |
| Local Infra & Hosting | Docker Compose, Vercel (frontend), Render (backend), Neon (PostgreSQL) |

---

## Architecture

```mermaid
flowchart LR
  CSV["importer/data/stocks.csv"] --> IMP["Python CSV Importer (pandas + psycopg)"]
  IMP -->|"Single-transaction upsert"| DB[("PostgreSQL (Docker / Neon)")]
  FE["Next.js Frontend (Vercel)"] <-->|"REST JSON (/api)"| BE["Express + TypeScript API (Render)"]
  BE <-->|"Prisma + window SQL query"| DB
```

See [docs/architecture.md](docs/architecture.md) for detailed architectural decisions.

---

## Folder Structure

```text
mini-morning-brief/
├── frontend/                  # Next.js App Router dashboard & watchlist UI
│   ├── src/
│   │   ├── app/               # Routes: /, /watchlist, layout, globals.css
│   │   ├── components/        # layout/, dashboard/, watchlist/, ui/
│   │   ├── hooks/             # useBrief, useWatchlist
│   │   ├── lib/               # api.ts, constants.ts, utils.ts
│   │   └── types/             # TypeScript API types
│   ├── Dockerfile
│   ├── vercel.json
│   └── .env.example
├── backend/                   # Express + TypeScript REST API
│   ├── prisma/
│   │   ├── schema.prisma      # Normalized schema
│   │   └── migrations/        # Versioned SQL migrations + CHECK constraints
│   ├── src/
│   │   ├── config/            # env validation, Prisma singleton
│   │   ├── controllers/       # HTTP request/response handlers
│   │   ├── middleware/        # validation, logging, error, 404
│   │   ├── repositories/      # Prisma data access + interfaces
│   │   ├── routes/            # /instruments, /watchlist, /brief
│   │   ├── services/          # business logic & calculation.service.ts
│   │   ├── types/             # domain DTOs & interfaces
│   │   ├── utils/             # date, error, response helpers
│   │   ├── app.ts             # Express app factory (testable via DI)
│   │   └── server.ts          # HTTP server entrypoint
│   ├── tests/                 # calculation, brief API, watchlist API tests
│   ├── Dockerfile
│   └── .env.example
├── importer/                  # Python CSV ETL script
│   ├── data/
│   │   └── stocks.csv         # Actual company-provided dataset (445 rows)
│   ├── scripts/
│   │   └── import_stocks.py
│   ├── tests/
│   │   └── test_importer.py
│   ├── requirements.txt
│   ├── .env.example
│   └── README.md
├── docs/
│   ├── architecture.md
│   └── business-logic.md
├── docker-compose.yml
├── render.yaml
├── package.json
└── README.md
```

---

## Database Design

Normalized across three PostgreSQL tables:

### `instruments`
| Column | Type | Constraints |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `symbol` | `VARCHAR(32)` | `UNIQUE NOT NULL` |
| `name` | `VARCHAR(255)` | `NOT NULL` |
| `sector` | `VARCHAR(128)` | `NOT NULL` |
| `created_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP` |
| `updated_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP` |

### `price_history`
| Column | Type | Constraints |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `instrument_id` | `INTEGER` | `FK -> instruments(id) ON DELETE CASCADE` |
| `date` | `DATE` | `NOT NULL` |
| `open`, `high`, `low`, `close` | `DECIMAL(14,4)` | `NOT NULL`, `> 0`, OHLC integrity `CHECK` |
| `volume` | `BIGINT` | `NOT NULL`, `>= 0` |
| `created_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP` |

- Unique constraint on `(instrument_id, date)`.
- Composite index on `(instrument_id, date DESC)` and index on `date`.

### `watchlist`
| Column | Type | Constraints |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `instrument_id` | `INTEGER` | `UNIQUE NOT NULL`, `FK -> instruments(id) ON DELETE CASCADE` |
| `created_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP` |

Removing a row from `watchlist` never deletes the corresponding `instruments` or `price_history` rows.

---

## Data Import Instructions

### Dataset Location
The company-provided dataset is downloaded from Google Sheets and stored at:

```text
importer/data/stocks.csv
```

Expected columns: `date`, `symbol`, `name`, `sector`, `open`, `high`, `low`, `close`, `volume`.

### Running the Importer

```bash
cd importer
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env

# Dry run (validate CSV only, no DB required)
python scripts/import_stocks.py --dry-run

# Import into PostgreSQL
python scripts/import_stocks.py
```

### Validation & Duplicate Policy
1. **Row-level validation runs first** (before duplicate grouping) so a corrupted row never invalidates a clean record for the same `(date, symbol)`:
   - Rejects missing/invalid dates (e.g., `2026-13-01`).
   - Rejects missing `symbol`, `name`, or `sector`.
   - Rejects missing, non-numeric, zero, or negative prices.
   - Rejects missing, non-integer, or negative volume.
   - Rejects OHLC violations (`high < low`, `high < open`, `high < close`, `low > open`, `low > close`).
2. **Duplicate `(date, symbol)` handling** among valid rows:
   - **Exact duplicates** (all fields identical): retains the first occurrence deterministically and logs extra row(s) as skipped.
   - **Conflicting duplicates** (differing values): rejects the entire ambiguous group and logs every row in it.
3. **Sorting & Transaction Safety**:
   - Valid rows are sorted by `(symbol, date)`.
   - All instrument and price-history upserts execute inside a single PostgreSQL transaction using `ON CONFLICT ... DO UPDATE`.
4. **Idempotency**:
   - Re-running the same CSV updates existing rows in place and creates zero duplicates.

### Actual Company Dataset Dry-Run Result
Verified against `importer/data/stocks.csv`:
- **Total CSV rows:** `445`
- **Valid unique rows:** `441` across `8` instruments (`ALPHAENG`, `BHARATCHEM`, `CORALBANK`, `DELTAPOWER`, `EVERGREENFMCG`, `FALCONIT`, `GANGAPHARMA`, `HORIZONAUTO`)
- **Rejected rows:** `3`
  - Row `145` (`BHARATCHEM`, `2026-12-11`): missing volume (valid duplicate row `176` preserved)
  - Row `322` (`CORALBANK`, `2026-13-01`): invalid date
  - Row `395` (`EVERGREENFMCG`, `2026-12-04`): negative close `-5` & OHLC violations (valid duplicate row `177` preserved)
- **Duplicate rows skipped:** `1`
  - Row `153` (`ALPHAENG`, `2026-11-04`): exact duplicate of row `7`
- Notable dataset gaps preserved honestly:
  - `GANGAPHARMA` has no record on `2026-12-04` (`60` sessions).
  - `HORIZONAUTO` has `15` sessions (`2026-11-27` to `2026-12-17`) — triggers `Not enough history`.

---

## Business Logic

Full specification: [docs/business-logic.md](docs/business-logic.md)

- **Daily Change %**: `((close - previousClose) / previousClose) * 100` using the stock's previous **available** trading record (never calendar-day subtraction).
- **Previous 20-Day Avg Volume**: `SUM(previous 20 volumes) / 20` (excludes current date).
- **Volume Ratio**: `currentVolume / averagePrevious20DayVolume` (unavailable if zero or `< 20` prior sessions).
- **Previous 20-Day High / Low**: `MAX` / `MIN` of closing prices over the previous 20 available trading records (excludes current date).
- **Minimum History Requirement**: `21` stock-specific records (current + 20 prior). Otherwise status is `INSUFFICIENT_HISTORY`, `Not enough history` is displayed, and **no flags** are emitted (20-day metrics are omitted).
- **Alert Thresholds** (evaluated on unrounded `Decimal` values):
  - `LARGE_MOVE` (`CRITICAL`): `ABS(dailyChangePercent) >= 5`
  - `NOTABLE_MOVE` (`CAUTION`): `2 <= ABS(dailyChangePercent) < 5`
  - `VOLUME_SPIKE` (`CAUTION`): `volumeRatio >= 2.0`
  - `NEW_20_DAY_HIGH` (`INFO`): `close > previous20DayHigh`
  - `NEW_20_DAY_LOW` (`INFO`): `close < previous20DayLow`
- **Ordering**: `CRITICAL > CAUTION > INFO > NONE`, then available daily change before `null`, then unrounded `ABS(dailyChangePercent)` descending, then `symbol` ascending.

---

## API Documentation

Base URL: `/api`

### Health Check
`GET /health`
```json
{ "success": true, "status": "ok", "timestamp": "2026-12-25T12:00:00.000Z" }
```

### List Instruments
`GET /api/instruments?search=optional`
```json
{
  "success": true,
  "data": [
    { "symbol": "ALPHAENG", "name": "Alpha Engineering Ltd", "sector": "Capital Goods" }
  ]
}
```

### Get Watchlist
`GET /api/watchlist`
```json
{
  "success": true,
  "data": [
    {
      "symbol": "ALPHAENG",
      "name": "Alpha Engineering Ltd",
      "sector": "Capital Goods",
      "addedAt": "2026-12-17T08:00:00.000Z"
    }
  ]
}
```

### Add to Watchlist
`POST /api/watchlist`
```json
{ "symbol": "ALPHAENG" }
```
- `201 Created` on success.
- `400 Bad Request` on invalid symbol payload.
- `404 Not Found` if symbol does not exist.
- `409 Conflict` if already in watchlist.

### Remove from Watchlist
`DELETE /api/watchlist/:symbol`
- `200 OK` on success (`{ "success": true, "data": { "symbol": "ALPHAENG", "removed": true } }`).
- `404 Not Found` if not currently in the watchlist.

### Get Morning Brief
`GET /api/brief?date=YYYY-MM-DD`
- When `date` is omitted, defaults to the latest available trading date in PostgreSQL (never blindly uses the current system date).
- Returns `400 Bad Request` for malformed or impossible calendar dates (e.g., `2026-13-01`).
- Unavailable metrics are returned as `null`.

```json
{
  "success": true,
  "data": {
    "date": "2026-12-17",
    "latestAvailableDate": "2026-12-17",
    "availableDates": ["2026-12-17", "2026-12-16"],
    "generatedAt": "2026-12-25T12:00:00.000Z",
    "summary": {
      "totalStocks": 1,
      "critical": 1,
      "caution": 0,
      "info": 0,
      "noFlag": 0
    },
    "stocks": [
      {
        "symbol": "ALPHAENG",
        "name": "Alpha Engineering Ltd",
        "sector": "Capital Goods",
        "status": "AVAILABLE",
        "statusMessage": null,
        "historyCount": 21,
        "requiredHistoryCount": 21,
        "unavailableMetrics": [],
        "highestSeverity": "CRITICAL",
        "metrics": {
          "close": 1260.5,
          "previousClose": 1200,
          "previousCloseDate": "2026-12-16",
          "dailyChangePercent": 5.04,
          "volume": 420000,
          "averagePrevious20DayVolume": 180000,
          "volumeRatio": 2.33,
          "previous20DayHigh": 1240,
          "previous20DayLow": 1150
        },
        "flags": [
          {
            "type": "LARGE_MOVE",
            "severity": "CRITICAL",
            "message": "ALPHAENG gained 5.0% compared with its previous trading session."
          }
        ],
        "observations": [
          "ALPHAENG gained 5.0% compared with its previous trading session."
        ]
      }
    ]
  }
}
```

---

## Local Setup

```bash
# 1. Start PostgreSQL
docker compose up -d db

# 2. Configure & migrate backend
cd backend
cp .env.example .env
npm install
npx prisma migrate deploy
npx prisma generate

# 3. Import the company CSV
cd ../importer
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python scripts/import_stocks.py

# 4. Start backend (http://localhost:5000)
cd ../backend
npm run dev

# 5. Start frontend (http://localhost:3000)
cd ../frontend
cp .env.example .env.local
npm install
npm run dev
```

To run all three services in Docker with one command:

```bash
docker compose up --build
```

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Description | Example |
|---|---|---|
| `NODE_ENV` | Runtime environment | `development` / `production` |
| `PORT` | HTTP port | `5000` |
| `DATABASE_URL` | PostgreSQL runtime connection string (Supabase Transaction Pooler `:6543?pgbouncer=true&sslmode=require` or local Docker) | `postgresql://morning_user:morning_password@localhost:5432/morning_brief` |
| `DIRECT_URL` | PostgreSQL direct/session connection string used by Prisma migrations (Supabase Session Pooler `:5432?sslmode=require` or Direct `:5432`) | `postgresql://morning_user:morning_password@localhost:5432/morning_brief` |
| `FRONTEND_URL` | Allowed CORS origin(s), comma-separated | `http://localhost:3000` |

### Frontend (`frontend/.env.local`)
| Variable | Description | Example |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend REST API base URL | `http://localhost:5000/api` |

### Importer (`importer/.env`)
| Variable | Description | Example |
|---|---|---|
| `DIRECT_URL` | Preferred PostgreSQL connection string for bulk import (Supabase `:5432`) | `postgresql://morning_user:morning_password@localhost:5432/morning_brief` |
| `DATABASE_URL` | Fallback PostgreSQL connection string (`pgbouncer=true` is auto-stripped; port `6543` disables prepared statements) | `postgresql://morning_user:morning_password@localhost:5432/morning_brief` |

---

## Running Tests

```bash
# Backend unit + API tests
cd backend && npm test

# Frontend React Testing Library tests
cd frontend && npm test

# Python importer tests
cd importer && .venv/Scripts/pytest -v   # macOS/Linux: .venv/bin/pytest -v
```

---

## Design Decisions & Trade-offs

- **No authentication / multi-tenancy**: Matches the single-user specification while keeping the normalized schema ready to add a `user_id` column and composite unique key `(user_id, instrument_id)` on `watchlist` later.
- **Prisma 6 + `decimal.js`**: Ensures exact decimal financial math without floating-point rounding drift before threshold comparisons.
- **Single window SQL query for brief generation**: Prevents N+1 queries when fetching 21 sessions per watchlisted stock.
- **Exact-duplicate deduplication + conflicting-duplicate rejection**: Preserves unambiguous records from dirty vendor feeds while refusing to guess on conflicting records.

---

## Limitations

- Single-user application (no login or per-user watchlists).
- Powered by a static fictional dataset (`2026-09-21` to `2026-12-17`); no live market data feed.
- Strictly deterministic rule-based insights — no AI analysis, news attribution, price predictions, or trade execution.
- Historical metrics require at least 21 stock-specific trading records (`HORIZONAUTO` has only 15).

---

## Future Improvements

- Add optional multi-user authentication and per-user watchlists.
- Add scheduled ingestion pipelines and import audit history table in PostgreSQL.
- Add interactive historical price/volume sparklines using actual stored OHLCV rows.
- Add email/Slack daily digest delivery once a brief is generated.
- Add end-to-end Playwright tests against a containerized PostgreSQL instance.

---

## Time Spent

- Approximately **6–8 hours** end-to-end *(update this to your exact time before submitting)* covering schema design, idempotent Python CSV importer, deterministic brief engine & unit tests, Express API, Next.js dashboard, and Supabase/deployment setup.

---

## Deployment

### 1. Database — Supabase PostgreSQL
1. Create a new project on [Supabase](https://supabase.com).
2. Open **Project Settings → Connect** and copy **two** connection URIs (replace `[YOUR-PASSWORD]` with your DB password; URL-encode special characters like `@`, `#`, `/`):
   - **Transaction pooler (port `6543`)** → use as `DATABASE_URL` and append `?pgbouncer=true&sslmode=require` (Prisma runtime).
   - **Session pooler (port `5432`)** *(recommended for IPv4 networks like Render/local Windows)* or **Direct connection (`db.<ref>.supabase.co:5432`)** → use as `DIRECT_URL` with `?sslmode=require` (Prisma migrations & Python importer).
3. Run migrations from `backend/`:
   ```bash
   DATABASE_URL="<transaction-pooler-url>" DIRECT_URL="<session-or-direct-url>" npx prisma migrate deploy
   ```
4. Import the company CSV from `importer/`:
   ```bash
   DIRECT_URL="<session-or-direct-url>" python scripts/import_stocks.py
   ```
   *(The importer automatically prefers `DIRECT_URL`, strips Prisma-only query params like `pgbouncer=true`, and disables server-side prepared statements if given a port `6543` pooler URL.)*
5. **Security note**: The frontend never connects directly to Supabase — all access goes through the Express API. Keep these tables private (do not expose them through Supabase's public anon Data API).

*(Alternatively, Neon PostgreSQL also works with the same `DATABASE_URL` and `DIRECT_URL` setup.)*

### 2. Backend — Render
1. Push the repository to GitHub.
2. Create a new **Blueprint** or **Web Service** on [Render](https://render.com) (configured in [render.yaml](render.yaml)).
   - Root directory: `backend`
   - Build command: `npm ci && npx prisma generate && npm run build`
   - Start command: `npx prisma migrate deploy && node dist/server.js`
   - Health check path: `/health`
3. Set environment variables: `NODE_ENV=production`, `PORT=5000`, `DATABASE_URL=<supabase-transaction-pooler-url>`, `DIRECT_URL=<supabase-session-pooler-url>`, `FRONTEND_URL=<vercel-url>`.

### 3. Frontend — Vercel
1. Import the GitHub repository in [Vercel](https://vercel.com).
2. Set Root Directory to `frontend` (uses [frontend/vercel.json](frontend/vercel.json)).
3. Set environment variable: `NEXT_PUBLIC_API_URL=<render-url>/api`.
4. Deploy and copy the resulting URL back into Render's `FRONTEND_URL` variable for CORS.
