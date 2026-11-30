# Class bin analysis CSV

Pure **class** data. Place export files in this folder and select them in the Bin Analysis UI.

## Real export columns (example: `pparumjo_*.csv`)

| Column | Used as |
|--------|---------|
| `lotid` | Lot (lots ending `EN` / `CR` are **removed** from analysis) |
| `enddate` | Test date |
| `prgnm` | Test program (TP) — program-family ticks match `X88` / `FP88` inside this string |
| `curfbin` | Class **hard** bin (pass = `193`, also accepts `1`) |
| `tiuid` | **Hardware part** for HW ↔ bin commonality |
| `siteid` | Optional site id |

`curibin` is only a fallback if `curfbin` is missing. Heavy columns (`tfail`, …) are ignored.

## Program family filter

UI checkboxes: FP88, FP82, FP84, FP83, FP80, FP87.

A program matches FP88 when `prgnm` contains `FP88` or `X88` (e.g. `FP8SX88B0H82B00S647`).

## Lot exclusion

Any `lotid` ending with **EN** or **CR** (case-insensitive), e.g. `P648100CR`, is dropped at load.

## Sample files

- `pparumjo_20261130_070108_20261130_150112_d033.csv` — real class export
- `class-units.csv` — synthetic sample
