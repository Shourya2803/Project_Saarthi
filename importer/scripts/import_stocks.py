"""
Mini Morning Brief - Deterministic CSV Stock Importer

Reads historical stock market data from importer/data/stocks.csv, validates
every row strictly (dates, symbols, numeric prices, OHLC integrity, volume,
and duplicate (date, symbol) detection), and performs idempotent upserts into
PostgreSQL using psycopg v3 within a single transaction.

Usage:
    python scripts/import_stocks.py
    python scripts/import_stocks.py --csv path/to/stocks.csv
    python scripts/import_stocks.py --dry-run
"""

from __future__ import annotations

import argparse
import logging
import os
import sys
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any, Mapping, Sequence
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import pandas as pd
from dotenv import load_dotenv

# Query parameters understood by Prisma but rejected by libpq / psycopg.
PRISMA_ONLY_QUERY_PARAMS = frozenset({"pgbouncer", "connection_limit", "pool_timeout", "schema"})

REQUIRED_COLUMNS = (
    "date",
    "symbol",
    "name",
    "sector",
    "open",
    "high",
    "low",
    "close",
    "volume",
)

IMPORTER_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CSV_PATH = IMPORTER_ROOT / "data" / "stocks.csv"

logger = logging.getLogger("mini_morning_brief.importer")


class ImportErrorBase(Exception):
    """Base error for importer failures."""


class MissingCsvError(ImportErrorBase):
    """Raised when the input CSV file does not exist."""


class MissingColumnsError(ImportErrorBase):
    """Raised when the CSV is missing required columns."""


@dataclass(frozen=True)
class ValidStockRow:
    csv_row: int
    date: date
    symbol: str
    name: str
    sector: str
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: int

    def data_signature(self) -> tuple[str, str, Decimal, Decimal, Decimal, Decimal, int]:
        """Tuple used to distinguish exact duplicates from conflicting duplicates."""
        return (
            self.name,
            self.sector,
            self.open,
            self.high,
            self.low,
            self.close,
            self.volume,
        )


@dataclass(frozen=True)
class RejectedRow:
    csv_row: int
    symbol: str | None
    reason: str


@dataclass
class ValidationResult:
    total_rows: int = 0
    valid_rows: list[ValidStockRow] = field(default_factory=list)
    rejected_rows: list[RejectedRow] = field(default_factory=list)
    duplicate_rows: int = 0
    exact_duplicates_skipped: int = 0
    conflicting_duplicate_rows: int = 0


@dataclass
class ImportSummary:
    total_rows: int = 0
    valid_rows: int = 0
    rejected_rows: int = 0
    duplicate_rows: int = 0
    new_instruments: int = 0
    inserted_records: int = 0
    updated_records: int = 0

    def format(self) -> str:
        lines = [
            "========== IMPORT SUMMARY ==========",
            "",
            f"Total CSV rows:      {self.total_rows}",
            f"Valid rows:          {self.valid_rows}",
            f"Rejected rows:       {self.rejected_rows}",
            f"Duplicate rows:      {self.duplicate_rows}",
            f"New instruments:     {self.new_instruments}",
            f"Inserted records:    {self.inserted_records}",
            f"Updated records:     {self.updated_records}",
            "",
            "===================================",
        ]
        return "\n".join(lines)


def _normalize_text(value: Any) -> str:
    if value is None or pd.isna(value):
        return ""
    return " ".join(str(value).strip().split())


def _parse_iso_date(raw: str) -> date | None:
    if not raw:
        return None
    for fmt in ("%Y-%m-%d", "%Y/%m/%d"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    return None


def _parse_decimal(raw: str) -> Decimal | None:
    if not raw:
        return None
    cleaned = raw.replace(",", "")
    try:
        dec = Decimal(cleaned)
    except InvalidOperation:
        return None
    if not dec.is_finite():
        return None
    return dec


def _parse_volume(raw: str) -> int | None:
    dec = _parse_decimal(raw)
    if dec is None:
        return None
    if dec != dec.to_integral_value():
        return None
    return int(dec)


def validate_row(csv_row: int, row: Mapping[str, Any]) -> tuple[ValidStockRow | None, RejectedRow | None]:
    """Validate a single normalized CSV row dictionary."""
    reasons: list[str] = []

    raw_date = _normalize_text(row.get("date"))
    raw_symbol = _normalize_text(row.get("symbol")).upper()
    raw_name = _normalize_text(row.get("name"))
    raw_sector = _normalize_text(row.get("sector"))
    symbol_for_log = raw_symbol if raw_symbol else None

    parsed_date = _parse_iso_date(raw_date)
    if not raw_date:
        reasons.append("missing date")
    elif parsed_date is None:
        reasons.append(f"invalid date '{raw_date}' (expected YYYY-MM-DD)")

    if not raw_symbol:
        reasons.append("missing symbol")
    if not raw_name:
        reasons.append("missing name")
    if not raw_sector:
        reasons.append("missing sector")

    prices: dict[str, Decimal | None] = {}
    for col in ("open", "high", "low", "close"):
        raw_val = _normalize_text(row.get(col))
        if not raw_val:
            reasons.append(f"missing {col} price")
            prices[col] = None
            continue
        dec = _parse_decimal(raw_val)
        if dec is None:
            reasons.append(f"non-numeric {col} price '{raw_val}'")
            prices[col] = None
        elif dec <= Decimal("0"):
            reasons.append(f"{col} price must be positive (got {dec})")
            prices[col] = None
        else:
            prices[col] = dec

    raw_volume = _normalize_text(row.get("volume"))
    parsed_volume: int | None = None
    if not raw_volume:
        reasons.append("missing volume")
    else:
        parsed_volume = _parse_volume(raw_volume)
        if parsed_volume is None:
            reasons.append(f"invalid integer volume '{raw_volume}'")
        elif parsed_volume < 0:
            reasons.append(f"volume must be non-negative (got {parsed_volume})")

    o = prices["open"]
    h = prices["high"]
    l = prices["low"]
    c = prices["close"]
    if o is not None and h is not None and l is not None and c is not None:
        if h < l:
            reasons.append(f"high ({h}) is lower than low ({l})")
        if h < o:
            reasons.append(f"high ({h}) is lower than open ({o})")
        if h < c:
            reasons.append(f"high ({h}) is lower than close ({c})")
        if l > o:
            reasons.append(f"low ({l}) is higher than open ({o})")
        if l > c:
            reasons.append(f"low ({l}) is higher than close ({c})")

    if reasons or parsed_date is None or o is None or h is None or l is None or c is None or parsed_volume is None:
        return None, RejectedRow(
            csv_row=csv_row,
            symbol=symbol_for_log,
            reason="; ".join(reasons),
        )

    return (
        ValidStockRow(
            csv_row=csv_row,
            date=parsed_date,
            symbol=raw_symbol,
            name=raw_name,
            sector=raw_sector,
            open=o,
            high=h,
            low=l,
            close=c,
            volume=parsed_volume,
        ),
        None,
    )


def load_and_validate_csv(csv_path: Path) -> ValidationResult:
    """
    Read CSV using pandas, normalize column names, validate all rows, resolve
    duplicates deterministically, and return sorted valid rows.

    Duplicate resolution policy for valid rows sharing (date, symbol):
    - Exact duplicates (identical name, sector, open, high, low, close, volume):
      keep the first occurrence deterministically and log subsequent rows as
      exact duplicates skipped.
    - Conflicting duplicates (any differing field value):
      reject the entire ambiguous group and log every row in the group.

    Invalid rows are rejected BEFORE duplicate grouping so a corrupted row
    never poisons a valid record for the same (date, symbol).
    """
    if not csv_path.exists():
        raise MissingCsvError(f"CSV file not found at: {csv_path}")

    df = pd.read_csv(
        csv_path,
        dtype=str,
        keep_default_na=False,
        encoding="utf-8-sig",
    )

    df.columns = [str(col).strip().lower() for col in df.columns]
    missing = [col for col in REQUIRED_COLUMNS if col not in df.columns]
    if missing:
        raise MissingColumnsError(
            f"CSV is missing required column(s): {', '.join(missing)}"
        )

    result = ValidationResult(total_rows=len(df))
    grouped_valid: dict[tuple[date, str], list[ValidStockRow]] = {}

    for idx, series in enumerate(df.to_dict(orient="records"), start=2):
        valid_row, rejected_row = validate_row(csv_row=idx, row=series)
        if rejected_row is not None:
            result.rejected_rows.append(rejected_row)
            logger.warning(
                "REJECTED row %d (symbol=%s): %s",
                rejected_row.csv_row,
                rejected_row.symbol or "UNKNOWN",
                rejected_row.reason,
            )
            continue
        assert valid_row is not None
        grouped_valid.setdefault((valid_row.date, valid_row.symbol), []).append(valid_row)

    for key in sorted(grouped_valid.keys()):
        group = grouped_valid[key]
        if len(group) == 1:
            result.valid_rows.append(group[0])
            continue

        signatures = {item.data_signature() for item in group}
        if len(signatures) == 1:
            kept = group[0]
            result.valid_rows.append(kept)
            for dup in group[1:]:
                result.duplicate_rows += 1
                result.exact_duplicates_skipped += 1
                logger.warning(
                    "DUPLICATE (exact) row %d (symbol=%s, date=%s): matches row %d, skipped",
                    dup.csv_row,
                    dup.symbol,
                    dup.date.isoformat(),
                    kept.csv_row,
                )
        else:
            for item in group:
                result.duplicate_rows += 1
                result.conflicting_duplicate_rows += 1
                rejected = RejectedRow(
                    csv_row=item.csv_row,
                    symbol=item.symbol,
                    reason=(
                        f"conflicting duplicate record for ({item.date.isoformat()}, {item.symbol}); "
                        f"entire ambiguous group rejected"
                    ),
                )
                result.rejected_rows.append(rejected)
                logger.warning(
                    "REJECTED row %d (symbol=%s): %s",
                    rejected.csv_row,
                    rejected.symbol,
                    rejected.reason,
                )

    result.valid_rows.sort(key=lambda r: (r.symbol, r.date))
    return result


def upsert_records_with_connection(conn: Any, valid_rows: Sequence[ValidStockRow]) -> tuple[int, int, int]:
    """
    Upsert instruments and price_history records within a single transaction.

    Returns (new_instruments, inserted_records, updated_records).
    Uses PostgreSQL's `RETURNING (xmax = 0)` idiom to distinguish inserts from updates.
    """
    new_instruments = 0
    inserted_records = 0
    updated_records = 0

    # Derive unique instruments deterministically (latest valid row per symbol for name/sector)
    instruments_by_symbol: dict[str, ValidStockRow] = {}
    for row in valid_rows:
        instruments_by_symbol[row.symbol] = row

    instrument_ids: dict[str, int] = {}

    with conn.transaction():
        with conn.cursor() as cur:
            for symbol in sorted(instruments_by_symbol.keys()):
                meta = instruments_by_symbol[symbol]
                cur.execute(
                    """
                    INSERT INTO instruments (symbol, name, sector, updated_at)
                    VALUES (%s, %s, %s, CURRENT_TIMESTAMP)
                    ON CONFLICT (symbol) DO UPDATE SET
                        name = EXCLUDED.name,
                        sector = EXCLUDED.sector,
                        updated_at = CURRENT_TIMESTAMP
                    RETURNING id, (xmax = 0) AS is_inserted
                    """,
                    (meta.symbol, meta.name, meta.sector),
                )
                row_result = cur.fetchone()
                instrument_id, is_inserted = row_result[0], bool(row_result[1])
                instrument_ids[symbol] = instrument_id
                if is_inserted:
                    new_instruments += 1

            for row in valid_rows:
                cur.execute(
                    """
                    INSERT INTO price_history (instrument_id, date, open, high, low, close, volume)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (instrument_id, date) DO UPDATE SET
                        open = EXCLUDED.open,
                        high = EXCLUDED.high,
                        low = EXCLUDED.low,
                        close = EXCLUDED.close,
                        volume = EXCLUDED.volume
                    RETURNING (xmax = 0) AS is_inserted
                    """,
                    (
                        instrument_ids[row.symbol],
                        row.date,
                        row.open,
                        row.high,
                        row.low,
                        row.close,
                        row.volume,
                    ),
                )
                is_inserted = bool(cur.fetchone()[0])
                if is_inserted:
                    inserted_records += 1
                else:
                    updated_records += 1

    return new_instruments, inserted_records, updated_records


def normalize_psycopg_url(database_url: str) -> tuple[str, bool]:
    """
    Sanitize a PostgreSQL connection URL for psycopg/libpq compatibility.

    - Strips Prisma-only query params (e.g. `pgbouncer=true`, `connection_limit`).
    - Detects transaction-pooler connections (Supabase port 6543 or `pgbouncer=true`)
      so callers can disable server-side prepared statements.

    Returns (cleaned_url, is_transaction_pooler).
    """
    parts = urlsplit(database_url.strip())
    query_pairs = parse_qsl(parts.query, keep_blank_values=True)

    had_pgbouncer = any(k.lower() == "pgbouncer" and v.lower() in ("true", "1") for k, v in query_pairs)
    filtered_pairs = [(k, v) for k, v in query_pairs if k.lower() not in PRISMA_ONLY_QUERY_PARAMS]

    cleaned_url = urlunsplit(
        (parts.scheme, parts.netloc, parts.path, urlencode(filtered_pairs), parts.fragment)
    )
    is_transaction_pooler = had_pgbouncer or parts.port == 6543
    return cleaned_url, is_transaction_pooler


def run_import(
    csv_path: Path = DEFAULT_CSV_PATH,
    database_url: str | None = None,
    dry_run: bool = False,
) -> ImportSummary:
    """Execute full validation and optional database upsert."""
    validation = load_and_validate_csv(csv_path)

    summary = ImportSummary(
        total_rows=validation.total_rows,
        valid_rows=len(validation.valid_rows),
        rejected_rows=len(validation.rejected_rows),
        duplicate_rows=validation.duplicate_rows,
    )

    if dry_run:
        logger.info("Dry-run mode enabled: skipping database writes.")
        return summary

    if not validation.valid_rows:
        logger.warning("No valid rows found to import.")
        return summary

    if not database_url:
        raise ImportErrorBase(
            "DIRECT_URL or DATABASE_URL is not set. Configure importer/.env or export it before importing."
        )

    cleaned_url, is_transaction_pooler = normalize_psycopg_url(database_url)

    import psycopg  # Imported lazily so CSV validation tests work without DB driver

    connect_kwargs: dict[str, Any] = {}
    if is_transaction_pooler:
        # Supabase / PgBouncer transaction mode does not support server-side prepared statements.
        connect_kwargs["prepare_threshold"] = None

    try:
        with psycopg.connect(cleaned_url, **connect_kwargs) as conn:
            new_instruments, inserted_records, updated_records = upsert_records_with_connection(
                conn, validation.valid_rows
            )
    except psycopg.Error as exc:
        raise ImportErrorBase(
            "Failed to connect to or write to PostgreSQL. Verify database availability, SSL settings, and migrations."
        ) from exc

    summary.new_instruments = new_instruments
    summary.inserted_records = inserted_records
    summary.updated_records = updated_records
    return summary


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Validate and idempotently import stock CSV data into PostgreSQL."
    )
    parser.add_argument(
        "--csv",
        type=Path,
        default=DEFAULT_CSV_PATH,
        help=f"Path to input CSV file (default: {DEFAULT_CSV_PATH})",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate CSV and print summary without connecting to PostgreSQL.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(levelname)s: %(message)s",
    )
    load_dotenv(IMPORTER_ROOT / ".env")
    load_dotenv(IMPORTER_ROOT.parent / "backend" / ".env")

    args = build_arg_parser().parse_args(argv)
    # Prefer DIRECT_URL (port 5432) for Supabase compatibility, falling back to DATABASE_URL.
    database_url = os.environ.get("DIRECT_URL") or os.environ.get("DATABASE_URL")

    try:
        summary = run_import(
            csv_path=args.csv,
            database_url=database_url,
            dry_run=args.dry_run,
        )
    except ImportErrorBase as exc:
        logger.error("%s", exc)
        return 1
    except Exception:
        logger.exception("Unexpected error during stock import.")
        return 1

    print()
    print(summary.format())
    return 0


if __name__ == "__main__":
    sys.exit(main())
