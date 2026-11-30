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
  /**
   * tfail code flags (full tfail payload is not retained after parse).
   * - verify: 54870700 — E400G EDC Verify fail
   * - fabricConfig: 54870344 — E400G EDC Fabric Config fail
   */
  hasE400gEdcVerifyFail: boolean
  hasE400gEdcFabricConfigFail: boolean
}

/** E400G EDC Verify fail — tfail code. */
export const E400G_EDC_VERIFY_TFAIL_CODE = '54870700'
/** E400G EDC Fabric Config fail — tfail code. */
export const E400G_EDC_FABRIC_CONFIG_TFAIL_CODE = '54870344'

/** @deprecated use E400G_EDC_VERIFY_TFAIL_CODE */
export const E400G_EDC_TFAIL_CODE = E400G_EDC_VERIFY_TFAIL_CODE

/** Whole-token match so codes do not hit longer numbers. */
export function tfailHasCode(tfailRaw: unknown, code: string): boolean {
  if (tfailRaw == null || tfailRaw === '') return false
  const text = String(tfailRaw)
  if (!text.includes(code)) return false
  const re = new RegExp(`(?<!\\d)${code}(?!\\d)`)
  return re.test(text)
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
  /** Rows kept after parse + lot filters (M* only; EN/CR dropped). */
  rowCount: number
  /** Raw rows parsed before lot filters. */
  rawRowCount: number
  /** Lots dropped (non-M prefix and/or EN/CR suffix). */
  excludedLotCount: number
  excludedLotids: string[]
  fileBytes: number
  filters: BinAnalysisFiltersMeta
  units: ClassUnitRow[]
}

/**
 * Drop engineering (EN) / customer-return (CR) suffixes.
 * Used by Sort Yield (probe) and as part of class filtering.
 */
export function isExcludedSuffixLot(lotid: string): boolean {
  const u = lotid.trim().toUpperCase()
  if (!u) return false
  return u.endsWith('EN') || u.endsWith('CR')
}

/**
 * Class Yield / Bin Analysis only — keep production lots starting with M
 * (e.g. M646J723), and still drop EN/CR suffixes.
 * Sort Yield (probe) lots often start with L — do not use this there.
 */
export function isExcludedLot(lotid: string): boolean {
  const u = lotid.trim().toUpperCase()
  if (!u) return false
  if (!u.startsWith('M')) return true
  return isExcludedSuffixLot(u)
}

/** True when lotid is kept for class analysis (M* and not EN/CR). */
export function isKeptLot(lotid: string): boolean {
  return !isExcludedLot(lotid)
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

/**
 * Bin 7299 on CCOLD (6212) = prior CHOT fail carried into cold.
 * Example (lot A):
 *   CHOT 6261: 50 tested, 2 fail bin 5481 → yield 96%
 *   CCOLD 6212: 50 rows, but those 2 show as bin 7299 → drop them
 *               → 48 tested, 48 pass → yield 100%
 * Do NOT move 7299 into CHOT (already counted as the real CHOT fail).
 */
export const CCOLD_PRIOR_CHOT_FAIL_BIN = 7299
export const LCODE_CCOLD = '6212'

/** True when this CCOLD row should be excluded from all CCOLD math. */
export function isCcoldPriorChotFail(u: ClassUnitRow): boolean {
  return (
    String(u.lcode).trim() === LCODE_CCOLD &&
    u.classBin === CCOLD_PRIOR_CHOT_FAIL_BIN
  )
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
