# Business Logic Specification — Mini Morning Brief

Every number, flag, severity classification, sentence, and card order in Mini Morning Brief is **100% deterministic**. No generative AI or LLM APIs are used.

## 1. Historical Window Definition

For a given instrument and selected `briefDate`:

- Look up strictly prior trading records for **that same instrument** (`date < briefDate`), ordered newest first.
- Calendar-day subtraction is **never** used. If a stock missed a trading day (e.g., `GANGAPHARMA` has no record on `2026-12-04`), its previous trading session on `2026-12-07` is `2026-12-03`.
- A complete brief requires **21 total records** for that stock:
  - 1 record on `briefDate`.
  - 20 strictly prior available trading records.

## 2. Core Metrics

| Metric | Formula | Availability Requirement |
|---|---|---|
| Closing Price | `close` on `briefDate` | Current-day record exists |
| Previous Close | `close` of most recent prior record (`date < briefDate`) | ≥ 1 prior record |
| Daily Change % | `((close - previousClose) / previousClose) * 100` | ≥ 1 prior record and `previousClose > 0` |
| Current Volume | `volume` on `briefDate` | Current-day record exists |
| Previous 20-Day Avg Volume | `SUM(volume of previous 20 records) / 20` | ≥ 20 prior records (excludes `briefDate`) |
| Volume Ratio | `currentVolume / averagePrevious20DayVolume` | ≥ 20 prior records and `averagePrevious20DayVolume > 0` |
| Previous 20-Day High | `MAX(close of previous 20 records)` | ≥ 20 prior records (excludes `briefDate`) |
| Previous 20-Day Low | `MIN(close of previous 20 records)` | ≥ 20 prior records (excludes `briefDate`) |

All unavailable metrics are returned as `null` in JSON and displayed as `—` in the UI — never as `0`.

## 3. Data Availability Statuses

- `AVAILABLE`: Current-day record and at least 20 prior trading records exist.
- `INSUFFICIENT_HISTORY`: Current-day record exists, but fewer than 20 prior records exist (`< 21` total). Displays `Not enough history`, withholds all 20-day metrics and dependent flags, and lists unavailable metrics explicitly.
- `NO_DATA_FOR_DATE`: No record exists for that instrument on `briefDate`. Displays `No data available for this date.` and returns `null` for all metrics.

## 4. Flag Classification Rules

All comparisons evaluate **unrounded `Decimal` values**. Every rule is evaluated independently; a single stock may receive multiple flags.

| Rule | Flag Type | Condition | Severity | Observation Template |
|---|---|---|---|---|
| Large Move | `LARGE_MOVE` | `ABS(dailyChangePercent) >= 5` | `CRITICAL` | `{SYMBOL} gained\|declined {X.X}% compared with its previous trading session.` |
| Notable Move | `NOTABLE_MOVE` | `2 <= ABS(dailyChangePercent) < 5` | `CAUTION` | `{SYMBOL} gained\|declined {X.X}% compared with its previous trading session.` |
| Volume Spike | `VOLUME_SPIKE` | `volumeRatio >= 2.0` | `CAUTION` | `{SYMBOL} traded at {X.X}x its average volume over the previous 20 trading sessions.` |
| New 20-Day High | `NEW_20_DAY_HIGH` | `close > previous20DayHigh` | `INFO` | `{SYMBOL} closed above its previous 20-day closing high.` |
| New 20-Day Low | `NEW_20_DAY_LOW` | `close < previous20DayLow` | `INFO` | `{SYMBOL} closed below its previous 20-day closing low.` |

Notes:
- Threshold comparisons are strict for highs/lows (`>` and `<`): closing equal to the 20-day high/low does **not** trigger a breakout flag.
- Thresholds for moves and volume are inclusive at the boundary (`>= 2`, `>= 5`, `>= 2.0`), e.g. `4.999%` is `CAUTION`, not `CRITICAL`, and `1.999%` triggers no move flag.

## 5. Deterministic Ordering

Cards returned by `GET /api/brief` are sorted in this exact order:

1. Highest severity descending: `CRITICAL` > `CAUTION` > `INFO` > `NONE`.
2. Within the same severity: stocks with an available `dailyChangePercent` come before stocks with `null`.
3. Within the same severity: unrounded `ABS(dailyChangePercent)` descending.
4. Deterministic tie-breaker: `symbol` ascending alphabetically.

The frontend displays cards strictly in this server-returned order.

## 6. Summary Counts

Each watchlist stock contributes **once** to the summary count corresponding to its highest severity:

```text
totalStocks = critical + caution + info + noFlag
```
