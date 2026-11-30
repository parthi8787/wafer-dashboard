# Class bin analysis CSV

Pure **class** data (not wafer-map / GDR die maps). Place files in this folder and select them in the Bin Analysis UI.

Local example path:

`C:\Users\parthiban.parumjoth\wafer-dashboard\data\bin-analysis`

## Required columns

| Column | Description |
|--------|-------------|
| `lotid` | Lot id (lots ending with `EN` or `CR` are excluded) |
| `prgnm` | Test program (TP name) |
| `class_bin` | Class soft bin (pass = `1`) |
| `class_bin_name` | Bin label |
| `tiuid` | Hardware part id (used for HW ↔ bin commonality) |
| `tested_at` | ISO timestamp or `YYYY-MM-DD…` |

Optional / legacy: `tester_id`, `test_site`, `handler_id`, `chamber`, `prober_id` (still parsed; if `tiuid` is missing, a fallback key is built from them).

Aliases accepted: `test_program` / `program` → `prgnm`; `curibin` → `class_bin`; `enddate` / `date` → `tested_at`; `TIUID` / `hw_part` → `tiuid`.

## Lot exclusion

Any `lotid` ending with **EN** or **CR** (case-insensitive) is omitted from the lot selector and from all KPIs / charts / HW analysis.

## Sample

- `class-units.csv` — synthetic class units for yield / volume / TP / pareto / TIUID demos
- `class-gdr-dies.csv` — legacy sample (still loads if present)
