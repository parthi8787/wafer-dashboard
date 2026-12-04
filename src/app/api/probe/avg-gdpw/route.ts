import { NextRequest, NextResponse } from 'next/server'
import { ensureProbeLoaded, getProbeState } from '@/lib/probe/csvStore'
import { computeCompletedAvgGdpw } from '@/lib/probe/avgGdpw'

export const runtime = 'nodejs'

function parseListParam(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export async function GET(req: NextRequest) {
  try {
    await ensureProbeLoaded()
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Data not loaded' },
      { status: 503 },
    )
  }

  const state = getProbeState()
  if (!state.loaded) {
    return NextResponse.json(
      { error: state.error || 'Data not loaded' },
      { status: 503 },
    )
  }

  const params = req.nextUrl.searchParams
  const dateFrom = params.get('dateFrom') || ''
  const dateTo = params.get('dateTo') || ''
  const lotids = parseListParam(params.get('lotids') || '')
  const prdct = params.get('prdct') || ''
  const prgnm = params.get('prgnm') || ''

  const wafers = state.wafers.filter((w) => {
    if (dateFrom && w.endDay < dateFrom) return false
    if (dateTo && w.endDay > dateTo) return false
    if (lotids.length && !lotids.includes(w.lotid)) return false
    if (prdct && w.prdct !== prdct) return false
    if (prgnm && w.prgnm !== prgnm) return false
    return true
  })

  return NextResponse.json(computeCompletedAvgGdpw(wafers))
}
