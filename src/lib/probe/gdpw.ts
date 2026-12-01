/**
 * Cascade AVG GDPW from Sort Yield flows:
 *   SDS GDPW = good dies / wafers (absolute)
 *   SDT / SDE stay as yield %
 *   AVG GDPW = SDS_GDPW × (SDT_yield/100) × (SDE_yield/100)
 *
 * Example: 1000 die wafer, SDS pass 800 → GDPW 800
 *   SDT 96% → 768/800 still shown as 96%
 *   SDE 97% → 744/768 still shown as 97%
 *   AVG GDPW = 800 × 0.96 × 0.97 = 744.96 ≈ 744
 *
 * Across wafers, SDS GDPW is already wafer-weighted (total pass ÷ wafers).
 */
export function avgGdpwFromFlows(
  sdsGdpw: number | null | undefined,
  sdtYieldPct: number | null | undefined,
  sdeYieldPct: number | null | undefined,
): number | null {
  if (sdsGdpw == null || !Number.isFinite(sdsGdpw)) return null
  if (sdtYieldPct == null || !Number.isFinite(sdtYieldPct)) return null
  if (sdeYieldPct == null || !Number.isFinite(sdeYieldPct)) return null
  return sdsGdpw * (sdtYieldPct / 100) * (sdeYieldPct / 100)
}
