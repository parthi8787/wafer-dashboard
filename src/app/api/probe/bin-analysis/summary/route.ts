import { NextResponse } from 'next/server'
import { isExcludedSuffixLot } from '@/lib/bin-analysis/types'
import {
  availableMonthsFromWafers,
  buildProbeBinCommonality,
  buildProbeBinFallout,
  filterWafersByFailPct,
  filterWafersByMonths,
  probeFailBinCatalog,
  waferFailPct,
} from '@/lib/probe/binAnalysis'
import {
  ensureProbeLoaded,
  getProbeDies,
  getProbeState,
} from '@/lib/probe/csvStore'
import { SDE_LCODE, SDS_LCODE, SDT_LCODE } from '@/lib/probe/lcode'
import type { ProbeWaferSummary } from '@/lib/probe/types'

export const runtime = 'nodejs'

const FLOW_CODES: Record<string, string> = {
  SDS: SDS_LCODE,
  SDT: SDT_LCODE,
  SDE: SDE_LCODE,
}

function parseList(raw: string | null) {
  if (!raw?.trim()) return []
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function filterWafers(
  wafers: ProbeWaferSummary[],
  params: URLSearchParams,
): ProbeWaferSummary[] {
  const lotids = new Set(parseList(params.get('lotids')))
  const prgnm = params.get('prgnm') || ''
  const prdct = params.get('prdct') || ''
  const dateFrom = params.get('dateFrom') || ''
  const dateTo = params.get('dateTo') || ''
  const flowsRaw = parseList(params.get('flows') || params.get('lcodes'))
  const flowSet = new Set(
    flowsRaw.map((f) => FLOW_CODES[f.toUpperCase()] || f).filter(Boolean),
  )

  return wafers.filter((w) => {
    if (isExcludedSuffixLot(w.lotid)) return false
    if (lotids.size && !lotids.has(w.lotid)) return false
    if (prgnm && w.prgnm !== prgnm) return false
    if (prdct && w.prdct !== prdct) return false
    if (flowSet.size && !flowSet.has(w.lcode)) return false
    if (dateFrom && w.endDay < dateFrom) return false
    if (dateTo && w.endDay > dateTo) return false
    return true
  })
}

export async function GET(req: Request) {
  try {
    await ensureProbeLoaded()
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Probe CSV not loaded' },
      { status: 503 },
    )
  }

  try {
    const state = getProbeState()
    const url = new URL(req.url)
    const filtered = filterWafers(state.wafers, url.searchParams)
    const catalog = probeFailBinCatalog(filtered, 80)

    const falloutBinsRaw = parseList(
      url.searchParams.get('falloutBins') || url.searchParams.get('bins'),
    )
    let falloutBins = falloutBinsRaw
      .map((s) => Number(s))
      .filter((n) => Number.isFinite(n) && n !== 1)
    if (!falloutBins.length) {
      falloutBins = catalog.slice(0, 5).map((b) => b.bin)
    }

    const fallout = buildProbeBinFallout(filtered, falloutBins)

    const availableMonths = availableMonthsFromWafers(filtered)

    // Map-only filters: fail% + available months
    const mapFailPcts = parseList(
      url.searchParams.get('mapFailPcts') || url.searchParams.get('failPcts'),
    )
      .map((s) => Number(s))
      .filter((n) => Number.isFinite(n) && n > 0)
    const mapMonths = parseList(
      url.searchParams.get('mapMonths') || url.searchParams.get('months'),
    )
    let mapWafers = filterWafersByFailPct(filtered, mapFailPcts)
    mapWafers = filterWafersByMonths(mapWafers, mapMonths)
    const commonality = buildProbeBinCommonality(
      mapWafers,
      getProbeDies,
      falloutBins,
    )

    const lots = new Set(filtered.map((w) => w.lotid))
    const dies = filtered.reduce((s, w) => s + w.dieCount, 0)
    const days = filtered.map((w) => w.endDay).filter(Boolean).sort()
    const flowsParam = parseList(url.searchParams.get('flows'))

    return NextResponse.json({
      meta: {
        csvPath: state.csvPath,
        rowCount: state.rowCount,
        fileBytes: state.fileBytes,
        loadedAt: state.loadedAt,
        filteredWafers: filtered.length,
        mapWafers: mapWafers.length,
        falloutBins,
        flows: flowsParam.length ? flowsParam : ['SDS', 'SDT', 'SDE'],
        mapFailPcts,
        mapFailPctMin: mapFailPcts.length ? Math.min(...mapFailPcts) : null,
        mapMonths,
      },
      filters: state.filters,
      availableMonths,
      kpis: {
        lots: lots.size,
        wafers: filtered.length,
        dies,
        dateMin: days[0] || null,
        dateMax: days[days.length - 1] || null,
      },
      failBinCatalog: catalog,
      falloutWeekly: fallout.weekly,
      falloutMonthly: fallout.monthly,
      commonality,
      mapWaferPreview: mapWafers.slice(0, 40).map((w) => ({
        id: w.id,
        lotid: w.lotid,
        wafscribe: w.wafscribe,
        lcode: w.lcode,
        dieCount: w.dieCount,
        failPct: waferFailPct(w),
      })),
    })

  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    )
  }
}
