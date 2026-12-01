import { NextResponse } from 'next/server'
import {
  ensureProbeLoaded,
  getProbeDies,
  getProbeState,
  getProbeWafer,
} from '@/lib/probe/csvStore'
import { yieldPct } from '@/lib/probe/lcode'

export const runtime = 'nodejs'

export async function GET(
  _req: Request,
  context: { params: Promise<{ lotid: string; wafscribe: string }> },
) {
  try {
    await ensureProbeLoaded()
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Data not loaded' },
      { status: 503 },
    )
  }

  const { lotid, wafscribe } = await context.params
  const lot = decodeURIComponent(lotid)
  const scribe = decodeURIComponent(wafscribe)
  const lcode = new URL(_req.url).searchParams.get('lcode') || ''
  const id = lcode ? `${lot}|${scribe}|${lcode}` : `${lot}|${scribe}`
  let wafer = getProbeWafer(id)
  // Legacy callers without lcode: match first wafer for lot+scribe.
  if (!wafer && !lcode) {
    wafer =
      getProbeState().wafers.find((w) => w.lotid === lot && w.wafscribe === scribe) ||
      null
  }
  if (!wafer) {
    return NextResponse.json({ error: 'Wafer not found' }, { status: 404 })
  }

  const dies = getProbeDies(wafer.id)
  return NextResponse.json({
    wafer: {
      id: wafer.id,
      lotid: wafer.lotid,
      wafscribe: wafer.wafscribe,
      prdct: wafer.prdct,
      prgnm: wafer.prgnm,
      lcode: wafer.lcode,
      begindt: wafer.begindt,
      enddate: wafer.enddate,
      dieCount: wafer.dieCount,
      passCount: wafer.passCount,
      yieldPct: yieldPct(
        wafer.lcode,
        wafer.passCount,
        wafer.dieCount,
        wafer.binCounts,
      ),
      avgTtime: wafer.passCount ? wafer.sumGoodTtime / wafer.passCount : 0,
      minTtime: wafer.minTtime,
      maxTtime: wafer.maxTtime,
      tempr: wafer.tempr,
      total: wafer.total,
      binCounts: wafer.binCounts,
    },
    dies,
  })
}
