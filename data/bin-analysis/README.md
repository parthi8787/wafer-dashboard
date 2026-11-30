# Class bin analysis CSV

Pure **class** data (not wafer-map / GDR die maps). Place files in this folder and select them in the Bin Analysis UI.

Local example path:

`C:\Users\parthiban.parumjoth\wafer-dashboard\data\bin-analysis`

## Required columns

| Column | Description |
|--------|-------------|
| `lotid` | Lot id |
| `prgnm` | Test program (TP name) |
| `class_bin` | Class soft bin (pass = `1`) |
| `class_bin_name` | Bin label |
| `tester_id` | Class tester |
| `test_site` | Multi-site number |
| `handler_id` | Handler |
| `chamber` | Chamber |
| `prober_id` | Prober / probe card |
| `tested_at` | ISO timestamp or `YYYY-MM-DD…` |

Aliases accepted: `test_program` / `program` → `prgnm`; `curibin` → `class_bin`; `enddate` / `date` → `tested_at`; `tester` / `handler` / `site`.

## Sample

- `class-units.csv` — synthetic class units for yield / volume / TP / pareto / HW↔bin demos
- `class-gdr-dies.csv` — legacy sample (still loads if present; wafer/GDR columns ignored for maps)
