import { avgGdpwFromFlows } from './gdpw'
import { SDE_LCODE, SDS_LCODE, SDT_LCODE, yieldDenominator } from './lcode'
import type { ProbeWaferSummary } from './types'

export type CompletedAvgGdpw = {
  physicalWafers: number
  sdsWafers: number
  completedWafers: number
  incompleteWafers: number
  sdsGdpw: number | null
  sdtYieldPct: number | null
  sdeYieldPct: number | null
  avgGdpw: number | null
}

/**
 * Avg GDPW on the wafers that finished SDS, SDT and SDE in the same filter.
 * Wafers are matched across flows by wafid (falls back to lotid + wafscribe
 * for exports without a wafid column).
 */
export function computeCompletedAvgGdpw(wafers: ProbeWaferSummary[]): CompletedAvgGdpw {
  const byPhysical = new Map<string, Partial<Record<string, ProbeWaferSummary>>>()
  for (const w of wafers) {
    const key = w.wafid ? `wafid|${w.wafid}` : `${w.lotid}|${w.wafscribe}`
    let group = byPhysical.get(key)
    if (!group) {
      group = {}
      byPhysical.set(key, group)
    }
    group[w.lcode] = w
  }

  let sdsWafers = 0
  let completedWafers = 0
  let incompleteWafers = 0
  let sdsPass = 0
  let sdtPass = 0
  let sdtDenom = 0
  let sdePass = 0
  let sdeDenom = 0

  for (const group of byPhysical.values()) {
    const sds = group[SDS_LCODE]
    const sdt = group[SDT_LCODE]
    const sde = group[SDE_LCODE]
    if (sds) sdsWafers += 1
    if (!sds || !sdt || !sde) {
      if (sds || sdt || sde) incompleteWafers += 1
      continue
    }
    completedWafers += 1
    sdsPass += sds.passCount
    sdtPass += sdt.passCount
    sdtDenom += yieldDenominator(sdt.lcode, sdt.dieCount, sdt.binCounts)
    sdePass += sde.passCount
    sdeDenom += yieldDenominator(sde.lcode, sde.dieCount, sde.binCounts)
  }

  const sdsGdpw = completedWafers ? sdsPass / completedWafers : null
  const sdtYieldPct = sdtDenom ? (100 * sdtPass) / sdtDenom : null
  const sdeYieldPct = sdeDenom ? (100 * sdePass) / sdeDenom : null

  return {
    physicalWafers: byPhysical.size,
    sdsWafers,
    completedWafers,
    incompleteWafers,
    sdsGdpw,
    sdtYieldPct,
    sdeYieldPct,
    avgGdpw: avgGdpwFromFlows(sdsGdpw, sdtYieldPct, sdeYieldPct),
  }
}
