# Class bin analysis CSV

Pure **class** data. Place export files in this folder and select them in the Bin Analysis UI.

## Real export columns (example: `pparumjo_*.csv`)

| Column | Used as |
|--------|---------|
| `lotid` | Lot — **only lots starting with `M`** are kept; `EN` / `CR` suffixes still removed |
| `enddate` | Test date |
| `prgnm` | Test program (TP) — program-family ticks match `X88` / `FP88` inside this string |
| `curfbin` | Class **hard** bin — pass = any **3-digit `1xx`** (100–199), collapsed to **Bin 1** on share charts |
| `lcode` | Temp/op: `6261` = CHOT, `6212` = CCOLD |
| `tiuid` | **Hardware part** for HW ↔ bin commonality |
| `siteid` | Optional site id |

`curibin` is only a fallback if `curfbin` is missing. `tfail` is scanned for E400G codes then discarded — full payload is not stored.

## E400G EDC (Bin Analysis)

Both charts are locked to **FP88** (weekly / monthly qty + fallout %):

| Chart | `tfail` code |
|-------|----------------|
| **E400G EDC Verify fail** | `54870700` |
| **E400G EDC Fabric Config fail** | `54870344` |

## Pass / fail on charts

- Passing: curfbin `1` or `100–199` → chart series **Bin 1 (passing bins)**
- Fail pareto / fail series: all other curfbins (1xx removed as fails)

## Temp filter

UI checkboxes: **CHOT** (`lcode` 6261), **CCOLD** (`lcode` 6212).

**Bin 7299** on CCOLD (`6212`) means a prior CHOT fail carried into cold. Those rows are **dropped from CCOLD only** (not added to CHOT).

Example lot A: CHOT 50 tested / 2 fail → 96%; CCOLD has 2× bin 7299 → exclude them → 48/48 = 100%.

## Pull code without CSV overwrite

```bat
pull-main.bat
```

This runs `git checkout main` + `git pull origin main`, then restores your local `data\**\*.csv` files.

## Program family filter

UI checkboxes: FP88, FP82, FP84, FP83, FP80, FP87.

A program matches FP88 when `prgnm` contains `FP88` or `X88` (e.g. `FP8SX88B0H82B00S647`).

## Lot filter

Only `lotid` values starting with **M** (case-insensitive) are kept, e.g. `M646J723`.

Any lot ending with **EN** or **CR** is still dropped (e.g. `P648100CR`, `M123EN`).

## Sample files

- `pparumjo_20261130_070108_20261130_150112_d033.csv` — real class export
- `class-units.csv` — synthetic sample
