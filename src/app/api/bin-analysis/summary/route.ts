import { NextResponse } from 'next/server'
import {
  buildPeriodSummaries,
  hardwareAnalysis,
  hwBinCommonality,
} from '@/lib/bin-analysis/analyze'
import { getBinAnalysisStore } from '@/lib/bin-analysis/csvStore'
import {
  isCcoldPriorChotFail,
  isPassBin,
  lcodeMatchesTemp,
  programMatchesAnyFpFamily,
  type ClassUnitRow,
} from '@/lib/bin-analysis/types'

export const runtime = 'nodejs'

function parseList(raw: string | null) {
  if (!raw?.trim()) return []
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function filterUnits(units: ClassUnitRow[], params: URLSearchParams) {
  const lotids = new Set(parseList(params.get('lotids')))
  const prgnm = params.get('prgnm') || ''
  const tiuid = params.get('tiuid') || ''
  const fpFamilies = parseList(params.get('fpFamilies') || params.get('fp'))
  const temps = parseList(params.get('temps') || params.get('lcodeTemps'))
  const dateFrom = params.get('dateFrom') || ''
  const dateTo = params.get('dateTo') || ''

  return units.filter((u) => {
    // Drop CCOLD rows with bin 7299 (prior CHOT fail — not a cold result)
    if (isCcoldPriorChotFail(u)) return false
    if (lotids.size && !lotids.has(u.lotid)) return false
    if (prgnm && u.prgnm !== prgnm) return false
    if (tiuid && u.tiuid !== tiuid) return false
    if (fpFamilies.length && !programMatchesAnyFpFamily(u.prgnm, fpFamilies)) {
      return false
    }
    if (!lcodeMatchesTemp(u.lcode, temps)) return false
    if (dateFrom && u.endDay < dateFrom) return false
    if (dateTo && u.endDay > dateTo) return false
    return true
  })
}

export async function GET(req: Request) {
  try {
    const store = getBinAnalysisStore()
    const snap = await store.ensureLoaded()
    if (snap.error) {
      return NextResponse.json({ error: snap.error }, { status: 400 })
    }

    const url = new URL(req.url)
    const filtered = filterUnits(snap.units, url.searchParams)

    const lots = new Set(filtered.map((u) => u.lotid))
    const programs = new Set(filtered.map((u) => u.prgnm).filter(Boolean))
    const tested = filtered.length
    const pass = filtered.filter((u) => isPassBin(u.classBin)).length
    const days = filtered.map((u) => u.endDay).filter(Boolean).sort()
    const tiuidPresent = filtered.filter((u) => u.tiuid && u.tiuid !== '—').length

    const periods = buildPeriodSummaries(filtered)

    return NextResponse.json({
      meta: {
        csvPath: snap.csvPath,
        rowCount: snap.rowCount,
        rawRowCount: snap.rawRowCount,
        excludedLotCount: snap.excludedLotCount,
        excludedLotids: snap.excludedLotids,
        fileBytes: snap.fileBytes,
        loadedAt: snap.loadedAt,
        filteredRows: filtered.length,
        tiuidPresent,
        binField: 'curfbin',
        passBins: [1],
        passRule: 'curfbin 1 or 1xx (100–199)',
      },
      filters: snap.filters,
      kpis: {
        lots: lots.size,
        programs: programs.size,
        volume: tested,
        yieldPct: tested ? (100 * pass) / tested : 0,
        dateMin: days[0] || null,
        dateMax: days[days.length - 1] || null,
      },
      weekly: periods.weekly,
      monthly: periods.monthly,
      actualColumns: periods.actualColumns,
      binParetoWeekly: periods.binParetoWeekly,
      binParetoMonthly: periods.binParetoMonthly,
      binsOverall: periods.binsOverall,
      binsFailOverall: periods.binsFailOverall,
      hardware: {
        tiuid: hardwareAnalysis(filtered, 'tiuid'),
      },
      hwBinCommonality: hwBinCommonality(filtered, 'tiuid', 8),
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    )
  }
}
