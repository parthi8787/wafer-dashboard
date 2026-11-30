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
