import fs from 'node:fs'
import path from 'node:path'
import Papa from 'papaparse'
import { isExcludedSuffixLot } from '@/lib/bin-analysis/types'
import { getProbeDataRoot } from '@/lib/probe/csvStore'

/** Failing bin for IDVP parametric test. */
export const IDVP_FAIL_BIN = 701

export const IDVP_STATS = ['AVE', 'MAX', 'MEDIAN', 'MIN', 'STDDEV'] as const
export type IdvpStat = (typeof IDVP_STATS)[number]

const MEASURE_COL = /^(.+)_(AVE|MAX|MEDIAN|MIN|STDDEV)$/i

class GrowF32 {
  a = new Float32Array(4096)
  n = 0
  push(v: number) {
    if (this.n === this.a.length) {
      const b = new Float32Array(this.a.length * 2)
      b.set(this.a)
      this.a = b
    }
    this.a[this.n++] = v
  }
}

class GrowI32 {
  a = new Int32Array(4096)
  n = 0
  push(v: number) {
    if (this.n === this.a.length) {
      const b = new Int32Array(this.a.length * 2)
      b.set(this.a)
      this.a = b
    }
    this.a[this.n++] = v
  }
}

export type IdvpMeasureDef = { base: string; label: string }

export type IdvpData = {
  csvPath: string
  mtimeMs: number
  fileBytes: number
  loadedAt: string
  rowCount: number
  lots: string[]
  prgnms: string[]
  lcodes: string[]
  prdcts: string[]
  lot: Int32Array
  prg: Int32Array
  lc: Int32Array
  prd: Int32Array
  /** Days since 1970-01-01 (UTC); -1 when the date could not be parsed. */
  day: Int32Array
  /** Hard bin (curfbin); falls back to curibin when curfbin is blank. */
  bin: Int32Array
  ibin: Int32Array
  x: Int32Array
  y: Int32Array
  measures: IdvpMeasureDef[]
  /** values[base][stat] -> per-row Float32Array (NaN = blank) */
  values: Record<string, Partial<Record<IdvpStat, Float32Array>>>
}

export function defaultIdvpCsvPath() {
  if (process.env.IDVP_CSV_PATH) {
    return path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.IDVP_CSV_PATH)
  }
  return path.join(getProbeDataRoot(), 'probe', 'idvp-data.csv')
}

/** Accepts ISO (2026-11-30 09:38:00) and d/m/yyyy h:mm (Excel, 30/11/2026 9:38). */
export function parseDayNumber(raw: string): number {
  if (!raw) return -1
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return Date.UTC(+iso[1], +iso[2] - 1, +iso[3]) / 86400000
  const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (dmy) {
    let d = +dmy[1]
    let m = +dmy[2]
    if (m > 12 && d <= 12) {
      const t = d
      d = m
      m = t
    }
    if (m < 1 || m > 12 || d < 1 || d > 31) return -1
    return Date.UTC(+dmy[3], m - 1, d) / 86400000
  }
  return -1
}

export function dayNumberToString(n: number): string {
  return new Date(n * 86400000).toISOString().slice(0, 10)
}

function num(v: unknown): number {
  if (v == null) return NaN
  const s = String(v).trim()
  if (s === '') return NaN
  const n = Number(s)
  return Number.isFinite(n) ? n : NaN
}

/** Drop the longest common leading tokens so labels show only what differs. */
function buildMeasureLabels(bases: string[]): IdvpMeasureDef[] {
  if (bases.length < 2) return bases.map((base) => ({ base, label: base }))
  const tokens = bases.map((b) => b.split('_'))
  let prefix = 0
  while (
    prefix < Math.min(...tokens.map((t) => t.length)) - 1 &&
    tokens.every((t) => t[prefix] === tokens[0][prefix])
  ) {
    prefix += 1
  }
  return bases.map((base, i) => ({
    base,
    label: tokens[i].slice(prefix).join('_') || base,
  }))
}

const globalKey = '__idvpCsvStore__'
type Holder = { data: IdvpData | null; promise: Promise<IdvpData> | null }

function holder(): Holder {
  const g = globalThis as typeof globalThis & { [globalKey]?: Holder }
  if (!g[globalKey]) g[globalKey] = { data: null, promise: null }
  return g[globalKey]!
}

function parseFile(csvPath: string, stat: fs.Stats): Promise<IdvpData> {
  return new Promise<IdvpData>((resolve, reject) => {
    const lots = new Map<string, number>()
    const prgnms = new Map<string, number>()
    const lcodes = new Map<string, number>()
    const prdcts = new Map<string, number>()
    const lot = new GrowI32()
    const prg = new GrowI32()
    const lc = new GrowI32()
    const prd = new GrowI32()
    const day = new GrowI32()
    const bin = new GrowI32()
    const ibin = new GrowI32()
    const wx = new GrowI32()
    const wy = new GrowI32()

    let measureCols: Array<{ col: string; base: string; stat: IdvpStat; store: GrowF32 }> = []
    let ready = false
    let rowCount = 0

    const intern = (m: Map<string, number>, v: string) => {
      let i = m.get(v)
      if (i == null) {
        i = m.size
        m.set(v, i)
      }
      return i
    }

    const stream = fs.createReadStream(csvPath, { encoding: 'utf8' })
    Papa.parse(stream, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
      transformHeader: (h: string) => String(h || '').replace(/^\uFEFF/, '').trim(),
      step: (results) => {
        if (!ready) {
          const fields = (results.meta.fields || []).map((f) => String(f))
          measureCols = fields.flatMap((f) => {
            const m = f.match(MEASURE_COL)
            if (!m) return []
            return [
              {
                col: f,
                base: m[1],
                stat: m[2].toUpperCase() as IdvpStat,
                store: new GrowF32(),
              },
            ]
          })
          ready = true
        }
        const row = results.data as Record<string, string>
        if (!row?.lotid) return
        if (isExcludedSuffixLot(row.lotid)) return

        rowCount += 1
        lot.push(intern(lots, row.lotid))
        prg.push(intern(prgnms, row.prgnm || ''))
        lc.push(intern(lcodes, row.lcode || ''))
        prd.push(intern(prdcts, row.prdct || ''))
        day.push(parseDayNumber(row.enddate || row.begindt || ''))
        const fbin = num(row.curfbin)
        const ib = num(row.curibin)
        bin.push(Number.isFinite(fbin) ? fbin : Number.isFinite(ib) ? ib : -1)
        ibin.push(Number.isFinite(ib) ? ib : -1)
        const x = num(row.wafxloc)
        const y = num(row.wafyloc)
        wx.push(Number.isFinite(x) ? x : 0)
        wy.push(Number.isFinite(y) ? y : 0)
        for (const mc of measureCols) mc.store.push(num(row[mc.col]))
      },
      complete: () => {
        const bases = [...new Set(measureCols.map((m) => m.base))]
        const values: IdvpData['values'] = {}
        for (const mc of measureCols) {
          if (!values[mc.base]) values[mc.base] = {}
          values[mc.base][mc.stat] = mc.store.a.subarray(0, mc.store.n)
        }
        const keys = (m: Map<string, number>) =>
          [...m.entries()].sort((a, b) => a[1] - b[1]).map(([k]) => k)
        resolve({
          csvPath,
          mtimeMs: stat.mtimeMs,
          fileBytes: stat.size,
          loadedAt: new Date().toISOString(),
          rowCount,
          lots: keys(lots),
          prgnms: keys(prgnms),
          lcodes: keys(lcodes),
          prdcts: keys(prdcts),
          lot: lot.a.subarray(0, lot.n),
          prg: prg.a.subarray(0, prg.n),
          lc: lc.a.subarray(0, lc.n),
          prd: prd.a.subarray(0, prd.n),
          day: day.a.subarray(0, day.n),
          bin: bin.a.subarray(0, bin.n),
          ibin: ibin.a.subarray(0, ibin.n),
          x: wx.a.subarray(0, wx.n),
          y: wy.a.subarray(0, wy.n),
          measures: buildMeasureLabels(bases),
          values,
        })
      },
      error: (err: Error) => reject(err),
    })
  })
}

export class IdvpMissingError extends Error {
  constructor(public csvPath: string) {
    super(`IDVP CSV not found: ${csvPath}`)
  }
}

/** Load (or reload when the file changed on disk) and return the IDVP dataset. */
export async function getIdvpData(): Promise<IdvpData> {
  const csvPath = defaultIdvpCsvPath()
  if (!fs.existsSync(/*turbopackIgnore: true*/ csvPath)) {
    holder().data = null
    throw new IdvpMissingError(csvPath)
  }
  const stat = fs.statSync(/*turbopackIgnore: true*/ csvPath)
  const h = holder()
  if (
    h.data &&
    h.data.csvPath === csvPath &&
    h.data.mtimeMs === stat.mtimeMs &&
    h.data.fileBytes === stat.size
  ) {
    return h.data
  }
  if (h.promise) return h.promise
  h.promise = parseFile(csvPath, stat)
    .then((d) => {
      h.data = d
      return d
    })
    .finally(() => {
      h.promise = null
    })
  return h.promise
}
