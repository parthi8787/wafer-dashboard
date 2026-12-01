import { NextResponse } from 'next/server'
import {
  DEFAULT_BIN_ANALYSIS_CSV,
  getBinAnalysisStore,
} from '@/lib/bin-analysis/csvStore'
import { listCsvFiles } from '@/lib/listCsvFiles'

export const runtime = 'nodejs'

export async function GET() {
  const store = getBinAnalysisStore()
  let snap = await store.ensureLoaded()

  // If auto-load failed, retry only the supported default (never legacy samples).
  if (!snap.loaded || snap.error) {
    snap = await store.loadFromPath(DEFAULT_BIN_ANALYSIS_CSV)
  }

  return NextResponse.json({
    csvPath: snap.csvPath,
    defaultPath: DEFAULT_BIN_ANALYSIS_CSV,
    loaded: snap.loaded,
    rowCount: snap.rowCount,
    rawRowCount: snap.rawRowCount,
    excludedLotCount: snap.excludedLotCount,
    excludedLotids: snap.excludedLotids,
    fileBytes: snap.fileBytes,
    loadedAt: snap.loadedAt,
    error: snap.error,
    availableFiles: listCsvFiles('bin-analysis').filter(
      (f) => f.label === 'class-units.csv',
    ),
  })
}

export async function POST() {
  try {
    // Always load the default class export; ignore client path picks.
    const store = getBinAnalysisStore()
    const snap = await store.loadFromPath(DEFAULT_BIN_ANALYSIS_CSV)
    if (snap.error) {
      return NextResponse.json({ error: snap.error }, { status: 400 })
    }
    return NextResponse.json({
      ok: true,
      csvPath: snap.csvPath,
      rowCount: snap.rowCount,
      rawRowCount: snap.rawRowCount,
      excludedLotCount: snap.excludedLotCount,
      excludedLotids: snap.excludedLotids,
      fileBytes: snap.fileBytes,
      loadedAt: snap.loadedAt,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    )
  }
}
