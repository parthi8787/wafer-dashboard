import {
  formatMonthLabel,
  formatWeekLabel,
  monthKeyFromDay,
  weekKeyFromDay,
} from '@/lib/probe/periods'
import { PARETO_EXCLUDE_BINS, yieldPct } from '@/lib/probe/lcode'
import type { ProbeDie, ProbeWaferSummary } from '@/lib/probe/types'

export type ProbeFalloutPeriod = {
  key: string
  label: string
  volume: number
  bins: Record<string, number>
  rates: Record<string, number>
}

export type CommonalityCell = {
  x: number
  y: number
  failCount: number
  waferCount: number
  rate: number
}

function topFailBins(binCounts: Record<string, number>, limit = 80) {
  return Object.entries(binCounts)
    .filter(([bin]) => bin !== '1' && !PARETO_EXCLUDE_BINS.has(bin))
    .map(([bin, count]) => ({ bin: Number(bin), count }))
    .filter((b) => Number.isFinite(b.bin))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}

/** Aggregate fail-bin catalog across wafers (softbin curibin). */
export function probeFailBinCatalog(wafers: ProbeWaferSummary[], limit = 80) {
  const totals: Record<string, number> = {}
  for (const w of wafers) {
    for (const [bin, count] of Object.entries(w.binCounts)) {
      if (bin === '1' || PARETO_EXCLUDE_BINS.has(bin)) continue
      totals[bin] = (totals[bin] || 0) + count
    }
  }
  return topFailBins(totals, limit)
}

/** Weekly / monthly fallout for selected fail softbins (die counts). */
export function buildProbeBinFallout(
  wafers: ProbeWaferSummary[],
  selectedBins: number[],
): { weekly: ProbeFalloutPeriod[]; monthly: ProbeFalloutPeriod[] } {
  const selected = selectedBins.filter(
    (b) => Number.isFinite(b) && b !== 1 && !PARETO_EXCLUDE_BINS.has(String(b)),
  )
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
    w: ProbeWaferSummary,
  ) {
    if (!map.has(key)) map.set(key, { key, label, volume: 0, bins: {} })
    const agg = map.get(key)!
    agg.volume += w.dieCount
    for (const b of selected) {
      const c = w.binCounts[String(b)] || 0
      if (c) agg.bins[String(b)] = (agg.bins[String(b)] || 0) + c
    }
  }

  for (const w of wafers) {
    if (!w.endDay) continue
    const wk = weekKeyFromDay(w.endDay)
    const mk = monthKeyFromDay(w.endDay)
    touch(byWeek, wk, formatWeekLabel(wk), w)
    touch(byMonth, mk, formatMonthLabel(mk), w)
  }

  function finalize(
    map: Map<
      string,
      { key: string; label: string; volume: number; bins: Record<string, number> }
    >,
  ): ProbeFalloutPeriod[] {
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

  return { weekly: finalize(byWeek), monthly: finalize(byMonth) }
}

/**
 * Overall wafer fail % = 100 − yield %
 * (SDS: all dies; SDT/SDE: yield denom excludes bin 93).
 */
export function waferFailPct(w: ProbeWaferSummary): number {
  const y = yieldPct(w.lcode, w.passCount, w.dieCount, w.binCounts)
  return Math.max(0, 100 - y)
}

/**
 * Keep wafers whose overall fail % meets the chosen threshold(s)
 * (100 / 98 / 96 / 95 → failPct >= min selected). Empty = keep all.
 */
export function filterWafersByFailPct(
  wafers: ProbeWaferSummary[],
  failPctThresholds: number[],
): ProbeWaferSummary[] {
  const thresholds = failPctThresholds
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0)
  if (!thresholds.length) return wafers
  const minPct = Math.min(...thresholds)
  return wafers.filter((w) => waferFailPct(w) + 1e-9 >= minPct)
}

/** Available YYYY-MM keys (+ labels) from wafer endDay. */
export function availableMonthsFromWafers(
  wafers: ProbeWaferSummary[],
): Array<{ key: string; label: string; wafers: number }> {
  const counts = new Map<string, number>()
  for (const w of wafers) {
    if (!w.endDay || w.endDay.length < 7) continue
    const key = monthKeyFromDay(w.endDay)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, n]) => ({ key, label: formatMonthLabel(key), wafers: n }))
}

/** Keep wafers in any of the selected months (YYYY-MM). Empty = keep all. */
export function filterWafersByMonths(
  wafers: ProbeWaferSummary[],
  monthKeys: string[],
): ProbeWaferSummary[] {
  const wanted = new Set(monthKeys.filter(Boolean))
  if (!wanted.size) return wafers
  return wafers.filter((w) => w.endDay && wanted.has(monthKeyFromDay(w.endDay)))
}

/**
 * Spatial commonality of selected fail bins across wafers.
 * Per (x,y): waferCount = wafers with a die there; failCount = those that match selected bins.
 */
export function buildProbeBinCommonality(
  wafers: ProbeWaferSummary[],
  getDies: (waferId: string) => ProbeDie[],
  selectedBins: number[],
  hotspotLimit = 15,
): {
  cells: CommonalityCell[]
  hotspots: CommonalityCell[]
  maxFail: number
  waferCount: number
} {
  const binSet = new Set(
    selectedBins
      .filter((b) => Number.isFinite(b) && b !== 1 && !PARETO_EXCLUDE_BINS.has(String(b)))
      .map(String),
  )
  if (!binSet.size || !wafers.length) {
    return { cells: [], hotspots: [], maxFail: 0, waferCount: 0 }
  }

  const sites = new Map<string, { x: number; y: number; failCount: number; waferCount: number }>()

  for (const w of wafers) {
    const dies = getDies(w.id)
    const present = new Set<string>()
    const failed = new Set<string>()
    for (const d of dies) {
      if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) continue
      const key = `${d.x},${d.y}`
      if (!sites.has(key)) {
        sites.set(key, { x: d.x, y: d.y, failCount: 0, waferCount: 0 })
      }
      present.add(key)
      const bin = d.curibin != null ? String(d.curibin) : ''
      if (bin && binSet.has(bin)) failed.add(key)
    }
    for (const key of present) {
      sites.get(key)!.waferCount += 1
    }
    for (const key of failed) {
      sites.get(key)!.failCount += 1
    }
  }

  const cells: CommonalityCell[] = [...sites.values()].map((c) => ({
    ...c,
    rate: c.waferCount ? c.failCount / c.waferCount : 0,
  }))
  const maxFail = cells.reduce((m, c) => Math.max(m, c.failCount), 0)
  const hotspots = [...cells]
    .filter((c) => c.failCount > 0)
    .sort((a, b) => b.rate - a.rate || b.failCount - a.failCount)
    .slice(0, hotspotLimit)

  return {
    cells,
    hotspots,
    maxFail,
    waferCount: wafers.length,
  }
}
