import fs from 'node:fs'
import path from 'node:path'
import Papa from 'papaparse'
import type {
  BinAnalysisFiltersMeta,
  BinAnalysisSnapshot,
  ClassUnitRow,
} from './types'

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
  // Accept ISO or already YYYY-MM-DD
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : ''
}

function parseRow(raw: Record<string, unknown>): ClassUnitRow | null {
  const classBin = num(raw.class_bin ?? raw.classBin ?? raw.curibin ?? raw.softbin)
  if (classBin == null) return null

  const testedAt = str(raw.tested_at ?? raw.testedAt ?? raw.enddate ?? raw.date)
  const endDay = dayFromTimestamp(testedAt) || dayFromTimestamp(str(raw.end_day ?? raw.endDay))
  if (!endDay) return null

  return {
    lotid: str(raw.lotid ?? raw.lot_id ?? raw.lot) || 'UNKNOWN',
    prgnm: str(
      raw.prgnm ?? raw.test_program ?? raw.testProgram ?? raw.program ?? raw.tp_name,
    ),
    classBin,
    classBinName:
      str(raw.class_bin_name ?? raw.classBinName ?? raw.bin_name) || `BIN_${classBin}`,
    testerId: str(raw.tester_id ?? raw.testerId ?? raw.tester) || '—',
    testSite: num(raw.test_site ?? raw.testSite ?? raw.site) ?? 0,
    handlerId: str(raw.handler_id ?? raw.handlerId ?? raw.handler) || '—',
    chamber: str(raw.chamber) || '—',
    proberId: str(raw.prober_id ?? raw.proberId ?? raw.prober) || '—',
    testedAt,
    endDay,
  }
}

function buildFilters(units: ClassUnitRow[]): BinAnalysisFiltersMeta {
  const lotids = new Set<string>()
  const prgnms = new Set<string>()
  const classMap = new Map<number, string>()
  const testers = new Set<string>()
  const handlers = new Set<string>()
  const chambers = new Set<string>()
  const probers = new Set<string>()
  const testSites = new Set<string>()

  for (const u of units) {
    lotids.add(u.lotid)
    if (u.prgnm) prgnms.add(u.prgnm)
    classMap.set(u.classBin, u.classBinName)
    testers.add(u.testerId)
    handlers.add(u.handlerId)
    chambers.add(u.chamber)
    probers.add(u.proberId)
    if (u.testSite) testSites.add(String(u.testSite))
  }

  return {
    lotids: [...lotids].sort(),
    prgnms: [...prgnms].sort(),
    classBins: [...classMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([value, label]) => ({ value, label: `${value} · ${label}` })),
    testers: [...testers].sort(),
    handlers: [...handlers].sort(),
    chambers: [...chambers].sort(),
    probers: [...probers].sort(),
    testSites: [...testSites].sort((a, b) => Number(a) - Number(b)),
  }
}

class BinAnalysisStore {
  private snapshot: BinAnalysisSnapshot = {
    csvPath: null,
    loaded: false,
    loading: false,
    error: null,
    loadedAt: null,
    rowCount: 0,
    fileBytes: 0,
    filters: {
      lotids: [],
      prgnms: [],
      classBins: [],
      testers: [],
      handlers: [],
      chambers: [],
      probers: [],
      testSites: [],
    },
    units: [],
  }

  private loadPromise: Promise<BinAnalysisSnapshot> | null = null

  getSnapshot() {
    return this.snapshot
  }

  async ensureLoaded() {
    if (this.snapshot.loaded && !this.snapshot.error) return this.snapshot
    if (this.loadPromise) return this.loadPromise
    const defaultPath = resolveCsvPath(
      process.env.BIN_ANALYSIS_CSV_PATH || DEFAULT_REL,
    )
    // Fall back to legacy sample filename if new default missing
    try {
      return await this.loadFromPath(defaultPath)
    } catch {
      const legacy = resolveCsvPath('data/bin-analysis/class-gdr-dies.csv')
      return this.loadFromPath(legacy)
    }
  }

  async loadFromPath(csvPathInput: string) {
    if (this.loadPromise) await this.loadPromise.catch(() => null)

    this.loadPromise = (async () => {
      const absolute = resolveCsvPath(csvPathInput)
      this.snapshot = {
        ...this.snapshot,
        loading: true,
        error: null,
        csvPath: absolute,
      }

      if (!fs.existsSync(/*turbopackIgnore: true*/ absolute)) {
        this.snapshot = {
          ...this.snapshot,
          loaded: false,
          loading: false,
          error: `CSV not found: ${absolute}`,
          units: [],
          rowCount: 0,
          fileBytes: 0,
        }
        return this.snapshot
      }

      const stat = fs.statSync(/*turbopackIgnore: true*/ absolute)
      const text = fs.readFileSync(/*turbopackIgnore: true*/ absolute, 'utf8')
      const parsed = Papa.parse<Record<string, unknown>>(text, {
        header: true,
        skipEmptyLines: true,
        dynamicTyping: false,
      })

      if (parsed.errors.length) {
        const first = parsed.errors[0]
        throw new Error(`CSV parse error: ${first.message} (row ${first.row})`)
      }

      const units: ClassUnitRow[] = []
      for (const row of parsed.data) {
        const u = parseRow(row)
        if (u) units.push(u)
      }

      this.snapshot = {
        csvPath: absolute,
        loaded: true,
        loading: false,
        error: null,
        loadedAt: new Date().toISOString(),
        rowCount: units.length,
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
    const pathToLoad =
      this.snapshot.csvPath ||
      resolveCsvPath(process.env.BIN_ANALYSIS_CSV_PATH || DEFAULT_REL)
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
