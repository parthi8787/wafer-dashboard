/** One class-test unit/die row (not wafer-map oriented). */
export interface ClassUnitRow {
  lotid: string
  /** Test program name (TP). */
  prgnm: string
  classBin: number
  classBinName: string
  /** Hardware part id (CSV column `tiuid`). */
  tiuid: string
  testerId: string
  testSite: number
  handlerId: string
  chamber: string
  proberId: string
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
  rowCount: number
  fileBytes: number
  filters: BinAnalysisFiltersMeta
  units: ClassUnitRow[]
}

/** Production lot picker / analysis exclude engineering (EN) and customer-return (CR) lots. */
export function isExcludedLot(lotid: string): boolean {
  const u = lotid.trim().toUpperCase()
  return u.endsWith('EN') || u.endsWith('CR')
}
