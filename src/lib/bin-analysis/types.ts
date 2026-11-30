/** One class-test unit/die row (not wafer-map oriented). */
export interface ClassUnitRow {
  lotid: string
  /** Test program name (TP). */
  prgnm: string
  /** Operation / temp code: 6261=CHOT, 6212=CCOLD. */
  lcode: string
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
 * Passing curfbin:
 * - soft/synthetic: 1
 * - hard bin: any 3-digit code starting with 1 (100–199), e.g. 193, 142, 150
 */
export function isPassBin(bin: number): boolean {
  if (!Number.isFinite(bin)) return false
  if (bin === 1) return true
  return bin >= 100 && bin <= 199
}

/** Chart key: collapse all 1xx pass bins into Bin 1. */
export function chartBinId(bin: number): number {
  return isPassBin(bin) ? 1 : bin
}

/** Temp / op filters from lcode. */
export const LCODE_TEMP_FILTERS = [
  { id: 'CHOT', label: 'CHOT', lcode: '6261' },
  { id: 'CCOLD', label: 'CCOLD', lcode: '6212' },
] as const

export type LcodeTempId = (typeof LCODE_TEMP_FILTERS)[number]['id']

export function lcodeMatchesTemp(lcode: string, tempIds: string[]): boolean {
  if (!tempIds.length) return true
  const wanted = new Set<string>(
    LCODE_TEMP_FILTERS.filter((t) => tempIds.includes(t.id)).map((t) => t.lcode),
  )
  if (!wanted.size) return true
  return wanted.has(String(lcode).trim())
}

/** CHOT fail hardbin — must not count under CCOLD (lcode 6212). */
export const CHOT_FAIL_BIN = 7299
export const LCODE_CHOT = '6261'
export const LCODE_CCOLD = '6212'

/**
 * Bin 7299 is a CHOT failure. If it appears on a CCOLD (6212) row,
 * attribute it to CHOT (6261) so it is removed from CCOLD calculations.
 */
export function normalizeUnitTemp(u: ClassUnitRow): ClassUnitRow {
  if (u.classBin === CHOT_FAIL_BIN && String(u.lcode).trim() === LCODE_CCOLD) {
    return { ...u, lcode: LCODE_CHOT }
  }
  return u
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
