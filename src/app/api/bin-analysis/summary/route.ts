import { NextResponse } from 'next/server'
import {
  buildPeriodSummaries,
  hardwareAnalysis,
  hwBinCommonality,
} from '@/lib/bin-analysis/analyze'
import { getBinAnalysisStore } from '@/lib/bin-analysis/csvStore'
import type { ClassUnitRow } from '@/lib/bin-analysis/types'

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
  const tester = params.get('tester') || ''
  const handler = params.get('handler') || ''
  const chamber = params.get('chamber') || ''
  const prober = params.get('prober') || ''
  const testSite = params.get('testSite') || ''
  const dateFrom = params.get('dateFrom') || ''
  const dateTo = params.get('dateTo') || ''

  return units.filter((u) => {
    if (lotids.size && !lotids.has(u.lotid)) return false
    if (prgnm && u.prgnm !== prgnm) return false
    if (tester && u.testerId !== tester) return false
    if (handler && u.handlerId !== handler) return false
    if (chamber && u.chamber !== chamber) return false
    if (prober && u.proberId !== prober) return false
    if (testSite && String(u.testSite) !== testSite) return false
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
    const hwDimRaw = url.searchParams.get('hwDim') || 'tester'
    const hwDimMap = {
      tester: 'testerId',
      testSite: 'testSite',
      handler: 'handlerId',
      chamber: 'chamber',
      prober: 'proberId',
    } as const
    const hwDim =
      hwDimMap[hwDimRaw as keyof typeof hwDimMap] || ('testerId' as const)

    const lots = new Set(filtered.map((u) => u.lotid))
    const programs = new Set(filtered.map((u) => u.prgnm).filter(Boolean))
    const tested = filtered.length
    const pass = filtered.filter((u) => u.classBin === 1).length
    const days = filtered.map((u) => u.endDay).filter(Boolean).sort()

    const periods = buildPeriodSummaries(filtered)

    return NextResponse.json({
      meta: {
        csvPath: snap.csvPath,
        rowCount: snap.rowCount,
        fileBytes: snap.fileBytes,
        loadedAt: snap.loadedAt,
        filteredRows: filtered.length,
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
      hardware: {
        tester: hardwareAnalysis(filtered, 'testerId'),
        testSite: hardwareAnalysis(filtered, 'testSite'),
        handler: hardwareAnalysis(filtered, 'handlerId'),
        chamber: hardwareAnalysis(filtered, 'chamber'),
        prober: hardwareAnalysis(filtered, 'proberId'),
      },
      hwBinCommonality: hwBinCommonality(filtered, hwDim, 8),
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    )
  }
}
