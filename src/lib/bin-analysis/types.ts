/** One class-test unit/die row (not wafer-map oriented). */
export interface ClassUnitRow {
  lotid: string
  /** Test program name (TP). */
  prgnm: string
  classBin: number
  classBinName: string
  /** Hardware part id (CSV column `tiuid`). */
  tiuid: string
  /** Tester / site id from export (`siteid`), optional. */
  siteId: string
  testedAt: string
  /** YYYY-MM-DD derived from testedAt */
  endDay: string
}

export interface BinAnalysisFiltersMeta {
  lotids: string[]
  prgnms: string[]
  classBins: Array<{ value: number; label: string }>
  tiuids: string[]
}

export interface BinAnalysisSnapshot {
  csvPath: string | null
  loaded: boolean
  loading: boolean
  error: string | null
  loadedAt: string | null
  /** Rows kept after parse + EN/CR exclusion. */
  rowCount: number
  /** Raw rows parsed before EN/CR exclusion. */
  rawRowCount: number
  /** Lots dropped because lotid ends with EN or CR. */
  excludedLotCount: number
  excludedLotids: string[]
  fileBytes: number
  filters: BinAnalysisFiltersMeta
  units: ClassUnitRow[]
}

/**
 * Production lot picker / analysis exclude engineering (EN) and
 * customer-return (CR) lots. Matches suffix only, case-insensitive
 * (e.g. P648100CR, LOT123en).
 */
export function isExcludedLot(lotid: string): boolean {
  const u = lotid.trim().toUpperCase()
  if (!u) return false
  return u.endsWith('EN') || u.endsWith('CR')
}

/**
 * Hard-bin / soft-bin pass codes.
 * Real class exports use curfbin 193 as PASS; synthetic samples use 1.
 */
export function isPassBin(bin: number): boolean {
  return bin === 1 || bin === 193
}

/** Program-family chips: match token inside prgnm (FP88 → X88 / FP88). */
export const FP_PROGRAM_FAMILIES = [
  'FP88',
  'FP82',
  'FP84',
  'FP83',
  'FP80',
  'FP87',
] as const

export type FpProgramFamily = (typeof FP_PROGRAM_FAMILIES)[number]

export function programMatchesFpFamily(prgnm: string, family: string): boolean {
  const p = prgnm.toUpperCase()
  const fam = family.trim().toUpperCase()
  if (!p || !fam) return false
  if (p.includes(fam)) return true
  // FP88 → X88 (encoded inside names like FP8SX88B0H…)
  const digits = fam.replace(/^FP/, '')
  if (/^\d{2}$/.test(digits) && p.includes(`X${digits}`)) return true
  return false
}

export function programMatchesAnyFpFamily(
  prgnm: string,
  families: string[],
): boolean {
  if (!families.length) return true
  return families.some((f) => programMatchesFpFamily(prgnm, f))
}
