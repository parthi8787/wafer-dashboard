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
  E400G_EDC_FABRIC_CONFIG_TFAIL_CODE,
  E400G_EDC_VERIFY_TFAIL_CODE,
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

    // E400G EDC charts locked to FP88 — date/lot/temp filters apply; UI FP ticks ignored
    const e400gParams = new URLSearchParams(url.searchParams)
    e400gParams.delete('fpFamilies')
    e400gParams.delete('fp')
    const e400gBase = filterUnits(snap.units, e400gParams).filter((u) =>
      programMatchesFpFamily(u.prgnm, 'FP88'),
    )
    const e400gVerify = buildE400gEdcFallout(e400gBase, 'verify')
    const e400gFabric = buildE400gEdcFallout(e400gBase, 'fabricConfig')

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
        e400gEdcFamily: 'FP88',
        e400gEdcVerifyCode: E400G_EDC_VERIFY_TFAIL_CODE,
        e400gEdcFabricConfigCode: E400G_EDC_FABRIC_CONFIG_TFAIL_CODE,
        /** @deprecated alias of verify code */
        e400gEdcCode: E400G_EDC_VERIFY_TFAIL_CODE,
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
      e400gEdcVerifyWeekly: e400gVerify.weekly,
      e400gEdcVerifyMonthly: e400gVerify.monthly,
      e400gEdcVerifyTotals: e400gVerify.totals,
      e400gEdcFabricConfigWeekly: e400gFabric.weekly,
      e400gEdcFabricConfigMonthly: e400gFabric.monthly,
      e400gEdcFabricConfigTotals: e400gFabric.totals,
      /** @deprecated aliases → Verify */
      e400gEdcWeekly: e400gVerify.weekly,
      e400gEdcMonthly: e400gVerify.monthly,
      e400gEdcTotals: e400gVerify.totals,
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
