# Stock CSV Importer

Python 3 ETL script that validates and idempotently loads historical stock market data into PostgreSQL using `pandas` and `psycopg` (v3).

## Expected CSV Location

Place the company-provided CSV at:

```text
importer/data/stocks.csv
```

Required columns (case-insensitive, trimmed):
`date`, `symbol`, `name`, `sector`, `open`, `high`, `low`, `close`, `volume`

## Setup

```bash
cd importer
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
```

Update `DIRECT_URL` / `DATABASE_URL` in `importer/.env` (or export them in your shell; the script also falls back to `backend/.env`).

### Supabase PostgreSQL Notes
- Prefer `DIRECT_URL` pointing to the Supabase **Session pooler** (port `5432`, IPv4-compatible) or **Direct connection** (`db.<ref>.supabase.co:5432`) with `?sslmode=require`.
- If you pass a Prisma Transaction Pooler URL (`:6543?pgbouncer=true&sslmode=require`), the importer automatically strips Prisma-only query parameters (`pgbouncer`, `connection_limit`, `pool_timeout`, `schema`) and disables server-side prepared statements (`prepare_threshold=None`) for `psycopg` compatibility.

## Running

```bash
# Validate only (no database connection required)
python scripts/import_stocks.py --dry-run

# Import into PostgreSQL
python scripts/import_stocks.py

# Import a custom CSV path
python scripts/import_stocks.py --csv path/to/stocks.csv
```

## Validation & Duplicate Policy

1. **Row-level validation** runs first so a corrupt row never invalidates a valid record for the same `(date, symbol)`:
   - Rejects missing/invalid dates (`YYYY-MM-DD` / `YYYY/MM/DD`).
   - Rejects missing `symbol`, `name`, or `sector`.
   - Rejects missing, non-numeric, zero, or negative prices.
   - Rejects missing, non-integer, or negative volume.
   - Rejects OHLC violations (`high < low`, `high < open`, `high < close`, `low > open`, `low > close`).
2. **Duplicate `(date, symbol)` handling** across valid rows:
   - **Exact duplicates** (identical OHLCV, name, sector): keeps the first occurrence deterministically and logs extra rows as skipped duplicates.
   - **Conflicting duplicates** (differing values): rejects the entire ambiguous group and logs every row in the group.
3. **Transaction & Idempotency**:
   - Valid rows are sorted by `(symbol, date)`.
   - All instrument and price-history upserts execute inside a single PostgreSQL transaction (`ON CONFLICT ... DO UPDATE`).
   - Re-running the same CSV never creates duplicate rows.

## Tests

```bash
pytest -v
```
