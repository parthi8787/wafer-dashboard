# Class bin analysis CSV

Pure **class** data. Place export files in this folder and select them in the Bin Analysis UI.

## Real export columns (example: `pparumjo_*.csv`)

| Column | Used as |
|--------|---------|
| `lotid` | Lot (lots ending `EN` / `CR` are **removed** from analysis) |
| `enddate` | Test date |
| `prgnm` | Test program (TP) |
| `curibin` | Class soft bin (pass = `1`) |
| `tiuid` | **Hardware part** for HW ↔ bin commonality |
| `siteid` | Optional site id (parsed, not primary HW key) |

Other columns (`tfail`, `hndid`, …) are ignored to keep loads fast. Multiline quoted `tfail` fields are supported by the parser.

## Lot exclusion

Any `lotid` ending with **EN** or **CR** (case-insensitive), e.g. `P648100CR`, is dropped at load. They do not appear in the lot picker, KPIs, charts, or HW tables.

## Sample files

- `pparumjo_20261130_070108_20261130_150112_d033.csv` — real class export
- `class-units.csv` — synthetic sample
