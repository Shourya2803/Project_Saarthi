from __future__ import annotations

import sys
from contextlib import contextmanager
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest

SCRIPTS_DIR = Path(__file__).resolve().parent.parent / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from import_stocks import (  # noqa: E402
    DEFAULT_CSV_PATH,
    MissingColumnsError,
    MissingCsvError,
    load_and_validate_csv,
    normalize_psycopg_url,
    upsert_records_with_connection,
)

HEADER = "date,symbol,name,sector,open,high,low,close,volume\n"


def write_csv(tmp_path: Path, body: str, name: str = "test.csv") -> Path:
    csv_file = tmp_path / name
    csv_file.write_text(HEADER + body, encoding="utf-8")
    return csv_file


class FakeCursor:
    def __init__(self, conn: FakeConnection) -> None:
        self.conn = conn
        self._last_result: tuple[Any, ...] | None = None

    def __enter__(self) -> FakeCursor:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def execute(self, sql: str, params: tuple[Any, ...]) -> None:
        if "INSERT INTO instruments" in sql:
            symbol, name, sector = params
            if symbol in self.conn.instruments:
                inst = self.conn.instruments[symbol]
                inst["name"] = name
                inst["sector"] = sector
                self._last_result = (inst["id"], False)
            else:
                inst_id = self.conn.next_id
                self.conn.next_id += 1
                self.conn.instruments[symbol] = {
                    "id": inst_id,
                    "symbol": symbol,
                    "name": name,
                    "sector": sector,
                }
                self._last_result = (inst_id, True)
        elif "INSERT INTO price_history" in sql:
            inst_id, dt, o, h, l, c, vol = params
            key = (inst_id, dt)
            if key in self.conn.prices:
                self.conn.prices[key] = (o, h, l, c, vol)
                self._last_result = (False,)
            else:
                self.conn.prices[key] = (o, h, l, c, vol)
                self._last_result = (True,)
        else:
            raise AssertionError(f"Unexpected SQL: {sql}")

    def fetchone(self) -> tuple[Any, ...]:
        assert self._last_result is not None
        return self._last_result


class FakeConnection:
    def __init__(self) -> None:
        self.instruments: dict[str, dict[str, Any]] = {}
        self.prices: dict[tuple[int, date], tuple[Any, ...]] = {}
        self.next_id = 1
        self.tx_count = 0

    @contextmanager
    def transaction(self):
        self.tx_count += 1
        yield

    def cursor(self) -> FakeCursor:
        return FakeCursor(self)


class TestCsvValidation:
    def test_valid_rows_sorted_and_trimmed(self, tmp_path: Path) -> None:
        csv_file = write_csv(
            tmp_path,
            (
                "2026-10-02, abc , Alpha Co , Tech ,100,105,99,102,1000\n"
                "2026-10-01,abc,Alpha Co,Tech,98,101,97,100,900\n"
            ),
        )
        res = load_and_validate_csv(csv_file)
        assert res.total_rows == 2
        assert len(res.valid_rows) == 2
        assert len(res.rejected_rows) == 0
        assert res.duplicate_rows == 0
        assert res.valid_rows[0].date == date(2026, 10, 1)
        assert res.valid_rows[0].symbol == "ABC"
        assert res.valid_rows[0].name == "Alpha Co"
        assert res.valid_rows[0].sector == "Tech"

    def test_missing_file_raises(self, tmp_path: Path) -> None:
        with pytest.raises(MissingCsvError):
            load_and_validate_csv(tmp_path / "does_not_exist.csv")

    def test_missing_required_columns_raises(self, tmp_path: Path) -> None:
        csv_file = tmp_path / "bad_header.csv"
        csv_file.write_text("date,symbol,close\n2026-10-01,ABC,100\n", encoding="utf-8")
        with pytest.raises(MissingColumnsError) as exc_info:
            load_and_validate_csv(csv_file)
        assert "volume" in str(exc_info.value)

    def test_empty_csv_returns_zero_rows(self, tmp_path: Path) -> None:
        csv_file = write_csv(tmp_path, "")
        res = load_and_validate_csv(csv_file)
        assert res.total_rows == 0
        assert res.valid_rows == []
        assert res.rejected_rows == []

    def test_invalid_date_rejected(self, tmp_path: Path) -> None:
        csv_file = write_csv(
            tmp_path,
            "2026-13-01,ABC,Alpha,Tech,100,105,99,102,1000\n",
        )
        res = load_and_validate_csv(csv_file)
        assert len(res.valid_rows) == 0
        assert len(res.rejected_rows) == 1
        assert res.rejected_rows[0].csv_row == 2
        assert res.rejected_rows[0].symbol == "ABC"
        assert "invalid date" in res.rejected_rows[0].reason

    def test_negative_and_zero_prices_rejected(self, tmp_path: Path) -> None:
        csv_file = write_csv(
            tmp_path,
            (
                "2026-10-01,ABC,Alpha,Tech,-10,105,99,102,1000\n"
                "2026-10-02,ABC,Alpha,Tech,0,105,99,102,1000\n"
            ),
        )
        res = load_and_validate_csv(csv_file)
        assert len(res.valid_rows) == 0
        assert len(res.rejected_rows) == 2

    def test_negative_and_non_integer_volume_rejected(self, tmp_path: Path) -> None:
        csv_file = write_csv(
            tmp_path,
            (
                "2026-10-01,ABC,Alpha,Tech,100,105,99,102,-5\n"
                "2026-10-02,ABC,Alpha,Tech,100,105,99,102,12.5\n"
            ),
        )
        res = load_and_validate_csv(csv_file)
        assert len(res.valid_rows) == 0
        assert len(res.rejected_rows) == 2

    def test_invalid_ohlc_relationships_rejected(self, tmp_path: Path) -> None:
        csv_file = write_csv(
            tmp_path,
            (
                "2026-10-01,ABC,Alpha,Tech,100,90,95,98,1000\n"   # high < low, open, close
                "2026-10-02,ABC,Alpha,Tech,100,105,103,104,1000\n" # low > open
                "2026-10-03,ABC,Alpha,Tech,100,105,99,98,1000\n"   # low > close
                "2026-10-04,ABC,Alpha,Tech,100,99,95,98,1000\n"    # high < open
                "2026-10-05,ABC,Alpha,Tech,100,101,95,102,1000\n"  # high < close
            ),
        )
        res = load_and_validate_csv(csv_file)
        assert len(res.valid_rows) == 0
        assert len(res.rejected_rows) == 5

    def test_exact_duplicate_deduplicated(self, tmp_path: Path) -> None:
        csv_file = write_csv(
            tmp_path,
            (
                "2026-10-01,ABC,Alpha,Tech,100,105,99,102,1000\n"
                "2026-10-01,ABC,Alpha,Tech,100,105,99,102,1000\n"
            ),
        )
        res = load_and_validate_csv(csv_file)
        assert len(res.valid_rows) == 1
        assert res.duplicate_rows == 1
        assert res.exact_duplicates_skipped == 1
        assert len(res.rejected_rows) == 0

    def test_conflicting_duplicate_group_rejected(self, tmp_path: Path) -> None:
        csv_file = write_csv(
            tmp_path,
            (
                "2026-10-01,ABC,Alpha,Tech,100,105,99,102,1000\n"
                "2026-10-01,ABC,Alpha,Tech,100,108,99,107,1500\n"
            ),
        )
        res = load_and_validate_csv(csv_file)
        assert len(res.valid_rows) == 0
        assert res.duplicate_rows == 2
        assert res.conflicting_duplicate_rows == 2
        assert len(res.rejected_rows) == 2

    def test_corrupt_duplicate_does_not_poison_valid_row(self, tmp_path: Path) -> None:
        csv_file = write_csv(
            tmp_path,
            (
                "2026-12-11,BHARATCHEM,Bharat Chemicals Ltd,Chemicals,600.1,604,596.2,601.5,\n"
                "2026-12-11,BHARATCHEM,Bharat Chemicals Ltd,Chemicals,687.09,687.69,683.82,684.39,447803\n"
            ),
        )
        res = load_and_validate_csv(csv_file)
        assert len(res.valid_rows) == 1
        assert res.valid_rows[0].close == Decimal("684.39")
        assert len(res.rejected_rows) == 1
        assert "missing volume" in res.rejected_rows[0].reason

    def test_idempotent_repeated_upsert(self, tmp_path: Path) -> None:
        csv_file = write_csv(
            tmp_path,
            (
                "2026-10-01,ABC,Alpha,Tech,100,105,99,102,1000\n"
                "2026-10-02,ABC,Alpha,Tech,102,108,101,106,1200\n"
            ),
        )
        res = load_and_validate_csv(csv_file)
        conn = FakeConnection()

        first = upsert_records_with_connection(conn, res.valid_rows)
        assert first == (1, 2, 0)
        assert len(conn.instruments) == 1
        assert len(conn.prices) == 2

        second = upsert_records_with_connection(conn, res.valid_rows)
        assert second == (0, 0, 2)
        assert len(conn.instruments) == 1
        assert len(conn.prices) == 2
        assert conn.tx_count == 2

    def test_company_dataset_validation(self) -> None:
        if not DEFAULT_CSV_PATH.exists():
            pytest.skip("Company dataset CSV not present")
        res = load_and_validate_csv(DEFAULT_CSV_PATH)
        assert res.total_rows == 445
        assert len(res.valid_rows) == 441
        assert len(res.rejected_rows) == 3
        assert res.duplicate_rows == 1
        symbols = {r.symbol for r in res.valid_rows}
        assert len(symbols) == 8

    def test_supabase_transaction_pooler_url_normalization(self) -> None:
        raw_url = (
            "postgresql://postgres.abc123:secret@aws-0-ap-south-1.pooler.supabase.com:6543"
            "/postgres?pgbouncer=true&connection_limit=1&sslmode=require"
        )
        cleaned, is_pooler = normalize_psycopg_url(raw_url)
        assert is_pooler is True
        assert "pgbouncer" not in cleaned
        assert "connection_limit" not in cleaned
        assert "sslmode=require" in cleaned

    def test_supabase_session_pooler_url_normalization(self) -> None:
        raw_url = (
            "postgresql://postgres.abc123:secret@aws-0-ap-south-1.pooler.supabase.com:5432"
            "/postgres?sslmode=require"
        )
        cleaned, is_pooler = normalize_psycopg_url(raw_url)
        assert is_pooler is False
        assert cleaned == raw_url
