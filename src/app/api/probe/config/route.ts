import { NextResponse } from 'next/server'
import { listCsvFiles } from '@/lib/listCsvFiles'
import {
  ensureProbeLoaded,
  getDefaultProbeCsvPath,
  getProbeState,
  setProbeCsvPath,
} from '@/lib/probe/csvStore'

export const runtime = 'nodejs'

const DEFAULT_PROBE_REL = 'data/probe/wafer-data.csv'

export async function GET() {
  try {
    await ensureProbeLoaded()
  } catch {
    // return current error state
  }
  const state = getProbeState()
  return NextResponse.json({
    ...state,
    defaultPath: DEFAULT_PROBE_REL,
    availableFiles: listCsvFiles('probe').filter(
      (f) => f.label === 'wafer-data.csv',
    ),
  })
}

export async function POST() {
  try {
    // Always load the default probe export; ignore client path picks.
    await setProbeCsvPath(getDefaultProbeCsvPath())
    const state = getProbeState()
    return NextResponse.json({
      ok: true,
      csvPath: state.csvPath,
      rowCount: state.rowCount,
      wafers: state.wafers.length,
      loadedAt: state.loadedAt,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 400 },
    )
  }
}
