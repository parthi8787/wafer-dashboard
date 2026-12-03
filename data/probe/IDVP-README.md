# IDVP parametric data

Optional source for **Sort Bin Analysis > IDVP parametrics**.

Place the die-level export here as `idvp-data.csv` (or set `IDVP_CSV_PATH`).
OneDrive location for auto-sync: `wafer dashboard/probe/idvp-data.csv`.

- Failing bin is **701**, read from `curfbin` (falls back to `curibin`).
- Measurement columns are `<name>_AVE|MAX|MEDIAN|MIN|STDDEV`.
- Test date comes from `enddate` (ISO or `d/m/yyyy h:mm`); lot from `lotid`; die position from `wafxloc` / `wafyloc`; flow from `lcode`.
- EN / CR lots are excluded, same as the other pages.
