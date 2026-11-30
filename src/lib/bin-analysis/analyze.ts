import {
  chartBinId,
  isPassBin,
  programMatchesFpFamily,
  type ClassUnitRow,
} from './types'
import {
  formatMonthLabel,
  formatQuarterLabel,
  formatWeekLabel,
  monthKeyFromDay,
  quarterKeyFromDay,
  weekKeyFromDay,
} from '@/lib/probe/periods'

export type PeriodRow = {
  key: string
  label: string
  wafers: number
  dies: number
  yieldPct: number
  avgTtime: number
  tpName: string
}

type PeriodAgg = {
  key: string
  label: string
  units: number
  pass: number
  binCounts: Record<string, number>
  tpCounts: Record<string, number>
}

function emptyPeriod(key: string, label: string): PeriodAgg {
  return { key, label, units: 0, pass: 0, binCounts: {}, tpCounts: {} }
}

function primaryTp(tpCounts: Record<string, number>): string {
  const entries = Object.entries(tpCounts).sort((a, b) => b[1] - a[1])
  if (!entries.length) return '—'
  if (entries.length === 1) return entries[0][0]
  return entries
    .slice(0, 3)
    .map(([name]) => name)
    .join(' · ')
}

function addUnit(agg: PeriodAgg, u: ClassUnitRow) {
  agg.units += 1
  if (isPassBin(u.classBin)) agg.pass += 1
  // Collapse all 1xx pass hardbins into chart Bin 1 (passing bins)
  const chartBin = chartBinId(u.classBin)
  agg.binCounts[String(chartBin)] = (agg.binCounts[String(chartBin)] || 0) + 1
  if (u.prgnm) agg.tpCounts[u.prgnm] = (agg.tpCounts[u.prgnm] || 0) + 1
}

function finalizePeriod(agg: PeriodAgg): PeriodRow {
  return {
    key: agg.key,
    label: agg.label,
    wafers: agg.units,
    dies: agg.units,
    yieldPct: agg.units ? (100 * agg.pass) / agg.units : 0,
    avgTtime: 0,
    tpName: primaryTp(agg.tpCounts),
  }
}

function topBins(
  binCounts: Record<string, number>,
  limit = 10,
  excludeBins: Set<string> = new Set(),
) {
  return Object.entries(binCounts)
    .filter(([bin]) => !excludeBins.has(bin))
    .map(([bin, count]) => ({ bin: Number(bin), count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}

export function buildPeriodSummaries(units: ClassUnitRow[]) {
  const byWeek = new Map<string, PeriodAgg>()
  const byMonth = new Map<string, PeriodAgg>()
  const byQuarter = new Map<string, PeriodAgg>()
  const binTotals = new Map<string, number>()

  for (const u of units) {
    const wk = weekKeyFromDay(u.endDay)
    const mk = monthKeyFromDay(u.endDay)
    const qk = quarterKeyFromDay(u.endDay)
    if (!byWeek.has(wk)) byWeek.set(wk, emptyPeriod(wk, formatWeekLabel(wk)))
    if (!byMonth.has(mk)) byMonth.set(mk, emptyPeriod(mk, formatMonthLabel(mk)))
    if (!byQuarter.has(qk))
      byQuarter.set(qk, emptyPeriod(qk, formatQuarterLabel(qk)))
    addUnit(byWeek.get(wk)!, u)
    addUnit(byMonth.get(mk)!, u)
    addUnit(byQuarter.get(qk)!, u)
    const chartBin = chartBinId(u.classBin)
    binTotals.set(String(chartBin), (binTotals.get(String(chartBin)) || 0) + 1)
  }

  const weekly = [...byWeek.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(finalizePeriod)
  const monthly = [...byMonth.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(finalizePeriod)
  const quarterly = [...byQuarter.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(finalizePeriod)

  const actualColumns: Array<PeriodRow & { kind: 'month' | 'quarter' }> = []
  for (const m of monthly) {
    actualColumns.push({ ...m, kind: 'month' })
    const monthNum = Number(m.key.slice(5, 7))
    if (monthNum % 3 === 0) {
      const q = quarterly.find((x) => x.key === `${m.key.slice(0, 4)}-Q${monthNum / 3}`)
      if (q) actualColumns.push({ ...q, kind: 'quarter' })
    }
  }
  if (monthly.length) {
    const last = monthly[monthly.length - 1]
    const monthNum = Number(last.key.slice(5, 7))
    if (monthNum % 3 !== 0) {
      const qKey = `${last.key.slice(0, 4)}-Q${Math.ceil(monthNum / 3)}`
      const q = quarterly.find((x) => x.key === qKey)
      if (q && !actualColumns.some((c) => c.key === q.key)) {
        actualColumns.push({ ...q, kind: 'quarter' })
      }
    }
  }

  const toSharePeriod = (p: PeriodAgg) => ({
    key: p.key,
    label: p.label,
    dies: p.units,
    yieldDenom: p.units,
    pass: p.pass,
    // Include Bin 1 (collapsed pass) + fail bins
    bins: topBins(p.binCounts, 40),
  })

  // Fail-only overall ranking (no 1xx / Bin 1) for fail pareto context
  const failOnlyTotals = Object.fromEntries(
    [...binTotals.entries()].filter(([bin]) => Number(bin) !== 1 && !isPassBin(Number(bin))),
  )

  return {
    weekly,
    monthly,
    actualColumns,
    binParetoWeekly: [...byWeek.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map(toSharePeriod),
    binParetoMonthly: [...byMonth.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map(toSharePeriod),
    /** Share chart overall: Bin 1 (all 1xx pass) + top fail bins */
    binsOverall: topBins(Object.fromEntries(binTotals.entries()), 10),
    /** Fail bins only (1xx removed) */
    binsFailOverall: topBins(failOnlyTotals, 10),
    /** Full fail-bin catalog for Bin Analysis dropdown */
    failBinCatalog: topBins(failOnlyTotals, 80),
  }
}

export type FalloutPeriod = {
  key: string
  label: string
  volume: number
  /** count per selected bin id */
  bins: Record<string, number>
  /** fallout % of period volume per selected bin */
  rates: Record<string, number>
}

/** Weekly / monthly fallout for explicitly selected fail bins. */
export function buildBinFallout(
  units: ClassUnitRow[],
  selectedBins: number[],
): { weekly: FalloutPeriod[]; monthly: FalloutPeriod[] } {
  const selected = selectedBins.filter((b) => Number.isFinite(b) && !isPassBin(b))
  const byWeek = new Map<
    string,
    { key: string; label: string; volume: number; bins: Record<string, number> }
  >()
  const byMonth = new Map<
    string,
    { key: string; label: string; volume: number; bins: Record<string, number> }
  >()

  function touch(
    map: Map<
      string,
      { key: string; label: string; volume: number; bins: Record<string, number> }
    >,
    key: string,
    label: string,
    u: ClassUnitRow,
  ) {
    if (!map.has(key)) map.set(key, { key, label, volume: 0, bins: {} })
    const agg = map.get(key)!
    agg.volume += 1
    for (const b of selected) {
      if (u.classBin === b) {
        agg.bins[String(b)] = (agg.bins[String(b)] || 0) + 1
      }
    }
  }

  for (const u of units) {
    const wk = weekKeyFromDay(u.endDay)
    const mk = monthKeyFromDay(u.endDay)
    touch(byWeek, wk, formatWeekLabel(wk), u)
    touch(byMonth, mk, formatMonthLabel(mk), u)
  }

  function finalize(
    map: Map<
      string,
      { key: string; label: string; volume: number; bins: Record<string, number> }
    >,
  ): FalloutPeriod[] {
    return [...map.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((p) => {
        const rates: Record<string, number> = {}
        for (const b of selected) {
          const c = p.bins[String(b)] || 0
          rates[String(b)] = p.volume ? (100 * c) / p.volume : 0
        }
        return {
          key: p.key,
          label: p.label,
          volume: p.volume,
          bins: p.bins,
          rates,
        }
      })
  }

  return {
    weekly: finalize(byWeek),
    monthly: finalize(byMonth),
  }
}

export type TokenFalloutPeriod = {
  key: string
  label: string
  /** FP88 units in period */
  volume: number
  /** Units whose tfail contains the fail code */
  qty: number
  /** Fallout % = 100 * qty / volume */
  falloutPct: number
}

export type E400gEdcFailKind = 'verify' | 'fabricConfig'

function unitHasE400gEdcFail(u: ClassUnitRow, kind: E400gEdcFailKind): boolean {
  return kind === 'fabricConfig'
    ? u.hasE400gEdcFabricConfigFail
    : u.hasE400gEdcVerifyFail
}

/**
 * E400G EDC fallouts for FP88 only (weekly / monthly qty + fallout %).
 * kind: verify (54870700) or fabricConfig (54870344).
 */
export function buildE400gEdcFallout(
  units: ClassUnitRow[],
  kind: E400gEdcFailKind = 'verify',
): { weekly: TokenFalloutPeriod[]; monthly: TokenFalloutPeriod[]; totals: TokenFalloutPeriod } {
  const fp88 = units.filter((u) => programMatchesFpFamily(u.prgnm, 'FP88'))
  const byWeek = new Map<string, { key: string; label: string; volume: number; qty: number }>()
  const byMonth = new Map<string, { key: string; label: string; volume: number; qty: number }>()

  function touch(
    map: Map<string, { key: string; label: string; volume: number; qty: number }>,
    key: string,
    label: string,
    u: ClassUnitRow,
  ) {
    if (!map.has(key)) map.set(key, { key, label, volume: 0, qty: 0 })
    const agg = map.get(key)!
    agg.volume += 1
    if (unitHasE400gEdcFail(u, kind)) agg.qty += 1
  }

  for (const u of fp88) {
    const wk = weekKeyFromDay(u.endDay)
    const mk = monthKeyFromDay(u.endDay)
    touch(byWeek, wk, formatWeekLabel(wk), u)
    touch(byMonth, mk, formatMonthLabel(mk), u)
  }

  function finalize(
    map: Map<string, { key: string; label: string; volume: number; qty: number }>,
  ): TokenFalloutPeriod[] {
    return [...map.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((p) => ({
        key: p.key,
        label: p.label,
        volume: p.volume,
        qty: p.qty,
        falloutPct: p.volume ? (100 * p.qty) / p.volume : 0,
      }))
  }

  const volume = fp88.length
  const qty = fp88.filter((u) => unitHasE400gEdcFail(u, kind)).length
  return {
    weekly: finalize(byWeek),
    monthly: finalize(byMonth),
    totals: {
      key: 'all',
      label: 'All',
      volume,
      qty,
      falloutPct: volume ? (100 * qty) / volume : 0,
    },
  }
}

export type HardwareStat = {
  key: string
  dimension: string
  tested: number
  fails: number
  failRate: number
  topClassBin: string
}

function topBinName(units: ClassUnitRow[]) {
  const counts = new Map<string, number>()
  for (const u of units) {
    if (isPassBin(u.classBin)) continue
    const label = `${u.classBin} ${u.classBinName}`
    counts.set(label, (counts.get(label) || 0) + 1)
  }
  let best = '—'
  let n = 0
  for (const [k, v] of counts) {
    if (v > n) {
      best = k
      n = v
    }
  }
  return best
}

export type HwDimension = 'tiuid' | 'siteId'

function hwKey(u: ClassUnitRow, dimension: HwDimension): string {
  return String(u[dimension] || '')
}

export function hardwareAnalysis(
  units: ClassUnitRow[],
  dimension: HwDimension = 'tiuid',
  limit = 40,
): HardwareStat[] {
  const groups = new Map<string, ClassUnitRow[]>()
  for (const u of units) {
    const key = hwKey(u, dimension)
    if (!key || key === '—') continue
    const list = groups.get(key) || []
    list.push(u)
    groups.set(key, list)
  }

  return [...groups.entries()]
    .map(([key, list]) => {
      const fails = list.filter((u) => !isPassBin(u.classBin)).length
      return {
        key,
        dimension,
        tested: list.length,
        fails,
        failRate: list.length ? (100 * fails) / list.length : 0,
        topClassBin: topBinName(list),
      }
    })
    .sort((a, b) => b.tested - a.tested || b.failRate - a.failRate)
    .slice(0, limit)
}

export type HwBinCell = {
  hwKey: string
  bin: number
  binName: string
  count: number
  tested: number
  rate: number
}

export type HwBinCommonality = {
  dimension: string
  topBins: Array<{ bin: number; name: string }>
  rows: Array<{
    hwKey: string
    tested: number
    failRate: number
    bins: Record<string, { count: number; rate: number }>
  }>
  hotAssociations: HwBinCell[]
}

/** HW × fail-bin rates: which hardware keys share the same bin signatures. */
export function hwBinCommonality(
  units: ClassUnitRow[],
  dimension: HwDimension = 'tiuid',
  topN = 8,
): HwBinCommonality {
  const failUnits = units.filter((u) => !isPassBin(u.classBin))
  const binTotals = new Map<number, { name: string; count: number }>()
  for (const u of failUnits) {
    const cur = binTotals.get(u.classBin) || { name: u.classBinName, count: 0 }
    cur.count += 1
    cur.name = u.classBinName
    binTotals.set(u.classBin, cur)
  }
  const topBins = [...binTotals.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, topN)
    .map(([bin, v]) => ({ bin, name: v.name }))

  const groups = new Map<string, ClassUnitRow[]>()
  for (const u of units) {
    const key = hwKey(u, dimension)
    if (!key || key === '—') continue
    const list = groups.get(key) || []
    list.push(u)
    groups.set(key, list)
  }

  const rows = [...groups.entries()]
    .map(([hwKey, list]) => {
      const tested = list.length
      const fails = list.filter((u) => !isPassBin(u.classBin)).length
      const bins: Record<string, { count: number; rate: number }> = {}
      for (const b of topBins) {
        const count = list.filter((u) => u.classBin === b.bin).length
        bins[String(b.bin)] = {
          count,
          rate: tested ? (100 * count) / tested : 0,
        }
      }
      return {
        hwKey,
        tested,
        failRate: tested ? (100 * fails) / tested : 0,
        bins,
      }
    })
    // Prefer parts with meaningful volume, then higher fail rate
    .sort((a, b) => b.tested - a.tested || b.failRate - a.failRate)
    .slice(0, 40)

  const hotAssociations: HwBinCell[] = []
  for (const row of rows) {
    for (const b of topBins) {
      const cell = row.bins[String(b.bin)]
      if (!cell || cell.count === 0) continue
      hotAssociations.push({
        hwKey: row.hwKey,
        bin: b.bin,
        binName: b.name,
        count: cell.count,
        tested: row.tested,
        rate: cell.rate,
      })
    }
  }
  hotAssociations.sort((a, b) => b.rate - a.rate || b.count - a.count)

  return {
    dimension,
    topBins,
    rows,
    hotAssociations: hotAssociations.slice(0, 20),
  }
}
