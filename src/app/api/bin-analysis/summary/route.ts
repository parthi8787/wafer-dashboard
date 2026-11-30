import { NextResponse } from 'next/server'
import {
  buildBinFallout,
  buildE400gEdcFallout,
  buildPeriodSummaries,
  hardwareAnalysis,
  hwBinCommonality,
} from '@/lib/bin-analysis/analyze'
import { getBinAnalysisStore } from '@/lib/bin-analysis/csvStore'
import {
  E400G_EDC_TFAIL_CODE,
  isCcoldPriorChotFail,
  isPassBin,
  lcodeMatchesTemp,
  programMatchesAnyFpFamily,
  programMatchesFpFamily,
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

    const falloutBinsRaw = parseList(
      url.searchParams.get('falloutBins') || url.searchParams.get('bins'),
    )
    let falloutBins = falloutBinsRaw
      .map((s) => Number(s))
      .filter((n) => Number.isFinite(n) && !isPassBin(n))
    if (!falloutBins.length) {
      falloutBins = (periods.failBinCatalog || periods.binsFailOverall || [])
        .slice(0, 5)
        .map((b) => b.bin)
    }
    const fallout = buildBinFallout(filtered, falloutBins)

    // E400G EDC chart is locked to FP88 — apply date/lot/temp filters but ignore UI FP ticks
    const e400gParams = new URLSearchParams(url.searchParams)
    e400gParams.delete('fpFamilies')
    e400gParams.delete('fp')
    const e400gBase = filterUnits(snap.units, e400gParams).filter((u) =>
      programMatchesFpFamily(u.prgnm, 'FP88'),
    )
    const e400gEdc = buildE400gEdcFallout(e400gBase)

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
        falloutBins,
        e400gEdcCode: E400G_EDC_TFAIL_CODE,
        e400gEdcFamily: 'FP88',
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
      failBinCatalog: periods.failBinCatalog,
      falloutWeekly: fallout.weekly,
      falloutMonthly: fallout.monthly,
      e400gEdcWeekly: e400gEdc.weekly,
      e400gEdcMonthly: e400gEdc.monthly,
      e400gEdcTotals: e400gEdc.totals,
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
