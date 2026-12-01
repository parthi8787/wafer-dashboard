import fs from 'node:fs'
import path from 'node:path'
import Papa from 'papaparse'
import type {
  BinAnalysisFiltersMeta,
  BinAnalysisSnapshot,
  ClassUnitRow,
} from './types'
import {
  E400G_EDC_FABRIC_CONFIG_TFAIL_CODE,
  E400G_EDC_VERIFY_TFAIL_CODE,
  isExcludedLot,
  tfailHasCode,
} from './types'

/** Default class export (OneDrive sync target). Never require legacy sample names. */
const DEFAULT_REL = 'data/bin-analysis/class-units.csv'

function projectRoot() {
  return process.cwd()
}

function getDataRoot() {
  const rootName = process.env.PROBE_DATA_ROOT || 'data'
  return path.resolve(/*turbopackIgnore: true*/ projectRoot(), rootName)
}

/** Paths must stay under data/ unless absolute paths are enabled (dev only by default). */
function resolveCsvPath(input: string) {
  const trimmed = input.trim()
  if (!trimmed) throw new Error('CSV path is empty')

  const dataRoot = getDataRoot()
  const resolved = path.isAbsolute(trimmed)
    ? path.resolve(/*turbopackIgnore: true*/ trimmed)
    : path.resolve(/*turbopackIgnore: true*/ projectRoot(), trimmed)

  const allowAbsolute =
    process.env.BIN_ANALYSIS_ALLOW_ABSOLUTE === '1' ||
    process.env.PROBE_ALLOW_ABSOLUTE === '1' ||
    process.env.NODE_ENV !== 'production'
  const underRoot =
    resolved === dataRoot || resolved.startsWith(dataRoot + path.sep)

  if (!underRoot && !allowAbsolute) {
    throw new Error(
      `CSV path must be under ${dataRoot} (set BIN_ANALYSIS_ALLOW_ABSOLUTE=1 to allow other paths)`,
    )
  }
  return resolved
}

function num(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim()
}

function dayFromTimestamp(raw: string): string {
  if (!raw) return ''
  // Accept ISO, `YYYY-MM-DD HH:mm:ss`, or already YYYY-MM-DD
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : ''
}

/**
 * Map one export row → class unit.
 * Real dumps use: lotid, enddate, prgnm, curfbin, tiuid, siteid, tfail, …
 * Full `tfail` text is not kept — only the E400G EDC code flag.
 */
function parseRow(raw: Record<string, unknown>): ClassUnitRow | null {
  // Prefer hard bin (curfbin); fall back to soft bin for older samples
  const classBin = num(
    raw.curfbin ??
      raw.curFbin ??
      raw.class_bin ??
      raw.classBin ??
      raw.curibin ??
      raw.softbin ??
      raw.ibin,
  )
  if (classBin == null) return null

  const testedAt = str(
    raw.tested_at ?? raw.testedAt ?? raw.enddate ?? raw.endDate ?? raw.date,
  )
  const endDay =
    dayFromTimestamp(testedAt) ||
    dayFromTimestamp(str(raw.end_day ?? raw.endDay ?? raw.begindt))
  if (!endDay) return null

  const tiuid = str(raw.tiuid ?? raw.TIUID ?? raw.hw_part ?? raw.hwPart)
  const siteId = str(raw.siteid ?? raw.siteId ?? raw.site_id ?? raw.tester)
  const tfailRaw = raw.tfail ?? raw.TFAIL
  const hasE400gEdcVerifyFail = tfailHasCode(tfailRaw, E400G_EDC_VERIFY_TFAIL_CODE)
  const hasE400gEdcFabricConfigFail = tfailHasCode(
    tfailRaw,
    E400G_EDC_FABRIC_CONFIG_TFAIL_CODE,
  )

  return {
    lotid: str(raw.lotid ?? raw.lot_id ?? raw.lot) || 'UNKNOWN',
    prgnm: str(
      raw.prgnm ?? raw.test_program ?? raw.testProgram ?? raw.program ?? raw.tp_name,
    ),
    lcode: str(raw.lcode ?? raw.LCode ?? raw.l_code),
    classBin,
    classBinName:
      str(raw.class_bin_name ?? raw.classBinName ?? raw.bin_name ?? raw.ibinctr) ||
      `BIN_${classBin}`,
    tiuid: tiuid || '—',
    siteId: siteId || '—',
    testedAt,
    endDay,
    hasE400gEdcVerifyFail,
    hasE400gEdcFabricConfigFail,
  }
}

function buildFilters(units: ClassUnitRow[]): BinAnalysisFiltersMeta {
  const lotids = new Set<string>()
  const prgnms = new Set<string>()
  const classMap = new Map<number, string>()
  const tiuids = new Set<string>()

  for (const u of units) {
    lotids.add(u.lotid)
    if (u.prgnm) prgnms.add(u.prgnm)
    classMap.set(u.classBin, u.classBinName)
    if (u.tiuid && u.tiuid !== '—') tiuids.add(u.tiuid)
  }

  return {
    lotids: [...lotids].sort(),
    prgnms: [...prgnms].sort(),
    classBins: [...classMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([value, label]) => ({ value, label: `${value} · ${label}` })),
    tiuids: [...tiuids].sort(),
  }
}

function emptySnapshot(): BinAnalysisSnapshot {
  return {
    csvPath: null,
    loaded: false,
    loading: false,
    error: null,
    loadedAt: null,
    rowCount: 0,
    rawRowCount: 0,
    excludedLotCount: 0,
    excludedLotids: [],
    fileBytes: 0,
    filters: {
      lotids: [],
      prgnms: [],
      classBins: [],
      tiuids: [],
    },
    units: [],
  }
}

class BinAnalysisStore {
  private snapshot: BinAnalysisSnapshot = emptySnapshot()

  private loadPromise: Promise<BinAnalysisSnapshot> | null = null

  getSnapshot() {
    return this.snapshot
  }

  async ensureLoaded() {
    if (this.snapshot.loaded && !this.snapshot.error) return this.snapshot
    if (this.loadPromise) return this.loadPromise

    // Only the default class export — never auto-pick legacy samples (e.g. pparumjo_*).
    const candidates: string[] = []
    if (process.env.BIN_ANALYSIS_CSV_PATH) {
      candidates.push(process.env.BIN_ANALYSIS_CSV_PATH)
    }
    candidates.push(DEFAULT_REL)

    const seen = new Set<string>()
    for (const rel of candidates) {
      if (!rel || seen.has(rel)) continue
      seen.add(rel)
      try {
        const abs = resolveCsvPath(rel)
        if (!fs.existsSync(/*turbopackIgnore: true*/ abs)) continue
        return await this.loadFromPath(abs)
      } catch {
        /* try next */
      }
    }

    this.snapshot = {
      ...emptySnapshot(),
      csvPath: resolveCsvPath(DEFAULT_REL),
      error:
        'No class CSV found in data/bin-analysis. Expected class-units.csv. Run start_dashboard.bat to sync from OneDrive.',
    }
    return this.snapshot
  }

  async loadFromPath(csvPathInput: string) {
    if (this.loadPromise) await this.loadPromise.catch(() => null)

    this.loadPromise = (async () => {
      let absolute = resolveCsvPath(csvPathInput)
      const base = path.basename(absolute).toLowerCase()
      // Redirect legacy / missing picks to the single supported default.
      if (
        base.startsWith('pparumjo') ||
        (base !== 'class-units.csv' &&
          !fs.existsSync(/*turbopackIgnore: true*/ absolute))
      ) {
        absolute = resolveCsvPath(DEFAULT_REL)
      }

      this.snapshot = {
        ...this.snapshot,
        loading: true,
        error: null,
        csvPath: absolute,
      }

      if (!fs.existsSync(/*turbopackIgnore: true*/ absolute)) {
        this.snapshot = {
          ...emptySnapshot(),
          csvPath: absolute,
          error: `CSV not found: ${absolute}. Expected data/bin-analysis/class-units.csv.`,
        }
        return this.snapshot
      }

      const stat = fs.statSync(/*turbopackIgnore: true*/ absolute)
      const text = fs.readFileSync(/*turbopackIgnore: true*/ absolute, 'utf8')
      const parsed = Papa.parse<Record<string, unknown>>(text, {
        header: true,
        skipEmptyLines: true,
        dynamicTyping: false,
        // Multiline quoted fields (e.g. tfail arrays) must stay intact
        newline: '\n',
      })

      if (parsed.errors.length) {
        const first = parsed.errors[0]
        throw new Error(`CSV parse error: ${first.message} (row ${first.row})`)
      }

      const units: ClassUnitRow[] = []
      const excludedLotids = new Set<string>()
      let rawRowCount = 0

      for (const row of parsed.data) {
        const u = parseRow(row)
        // Drop huge payload after flagging so GC can reclaim sooner
        if ('tfail' in row) delete row.tfail
        if ('TFAIL' in row) delete row.TFAIL
        if (!u) continue
        rawRowCount += 1
        if (isExcludedLot(u.lotid)) {
          excludedLotids.add(u.lotid)
          continue
        }
        units.push(u)
      }

      this.snapshot = {
        csvPath: absolute,
        loaded: true,
        loading: false,
        error: null,
        loadedAt: new Date().toISOString(),
        rowCount: units.length,
        rawRowCount,
        excludedLotCount: excludedLotids.size,
        excludedLotids: [...excludedLotids].sort(),
        fileBytes: stat.size,
        filters: buildFilters(units),
        units,
      }
      return this.snapshot
    })()

    try {
      return await this.loadPromise
    } finally {
      this.loadPromise = null
    }
  }

  async reload() {
    // Always reload the default class export (ignore any stale snapshot path).
    const pathToLoad = resolveCsvPath(
      process.env.BIN_ANALYSIS_CSV_PATH || DEFAULT_REL,
    )
    this.snapshot = { ...this.snapshot, loaded: false }
    return this.loadFromPath(pathToLoad)
  }
}

const globalKey = '__binAnalysisCsvStore'
const g = globalThis as typeof globalThis & {
  [globalKey]?: BinAnalysisStore
}

export function getBinAnalysisStore() {
  if (!g[globalKey]) g[globalKey] = new BinAnalysisStore()
  return g[globalKey]!
}

export { DEFAULT_REL as DEFAULT_BIN_ANALYSIS_CSV }
