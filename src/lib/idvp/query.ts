import { lcodeLabel, SDE_LCODE, SDS_LCODE, SDT_LCODE } from '@/lib/probe/lcode'
import {
  formatMonthLabel,
  formatWeekLabel,
  monthKeyFromDay,
  weekKeyFromDay,
} from '@/lib/probe/periods'
import {
  dayNumberToString,
  IDVP_FAIL_BIN,
  IDVP_STATS,
  type IdvpData,
  type IdvpStat,
} from './csvStore'

/** Good/passing bins are the 1xx family (100-199). */
export function isIdvpGoodBin(bin: number) {
  return bin >= 100 && bin <= 199
}

const FLOW_CODES: Record<string, string> = {
  SDS: SDS_LCODE,
  SDT: SDT_LCODE,
  SDE: SDE_LCODE,
}

export type IdvpQuery = {
  measures: string[] | 'all'
  stat: IdvpStat
  maxPoints: number
  dateFrom: string
  dateTo: string
  lotids: string[]
  prgnm: string
  prdct: string
  flows: string[]
}

export type IdvpPeriodRow = {
  key: string
  label: string
  dies: number
  failDies: number
  failPct: number
  medianFail: number | null
  medianOther: number | null
}

function parseList(raw: string | null) {
  return (raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function parseIdvpQuery(params: URLSearchParams): IdvpQuery {
  const statRaw = (params.get('stat') || 'AVE').toUpperCase()
  const stat = (IDVP_STATS as readonly string[]).includes(statRaw)
    ? (statRaw as IdvpStat)
    : 'AVE'
  const measuresRaw = params.get('measures') || 'all'
  const maxPoints = Math.min(
    20000,
    Math.max(200, Number(params.get('maxPoints')) || 4000),
  )
  return {
    measures: measuresRaw === 'all' ? 'all' : parseList(measuresRaw),
    stat,
    maxPoints,
    dateFrom: params.get('dateFrom') || '',
    dateTo: params.get('dateTo') || '',
    lotids: parseList(params.get('lotids')),
    prgnm: params.get('prgnm') || '',
    prdct: params.get('prdct') || '',
    flows: parseList(params.get('flows')),
  }
}

function median(values: number[]): number | null {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

function roundMed(v: number | null): number | null {
  return v == null || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000
}

function cleanNum(v: number): number | null {
  return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null
}

export function runIdvpQuery(data: IdvpData, q: IdvpQuery) {
  const wantedBases =
    q.measures === 'all'
      ? data.measures.map((m) => m.base)
      : q.measures.filter((b) => data.values[b])
  if (!wantedBases.length) {
    throw new Error('No matching IDVP measurement columns')
  }
  const blank = new Float32Array(data.rowCount).fill(NaN)
  const columns: Float32Array[] = wantedBases.map(
    (b) => data.values[b][q.stat] || data.values[b].AVE || blank,
  )

  const lotSet = new Set(q.lotids)
  const lotMask = lotSet.size
    ? data.lots.map((l) => lotSet.has(l))
    : null
  const prgIdx = q.prgnm ? data.prgnms.indexOf(q.prgnm) : -2
  const prdIdx = q.prdct ? data.prdcts.indexOf(q.prdct) : -2
  const flowCodes = new Set(
    q.flows.map((f) => FLOW_CODES[f.toUpperCase()] || f).filter(Boolean),
  )
  const lcMask = flowCodes.size ? data.lcodes.map((c) => flowCodes.has(c)) : null
  const from = q.dateFrom ? Date.parse(`${q.dateFrom}T00:00:00Z`) / 86400000 : -Infinity
  const to = q.dateTo ? Date.parse(`${q.dateTo}T00:00:00Z`) / 86400000 : Infinity

  const failIdx: number[] = []
  const otherIdx: number[] = []
  const binCounts = new Map<number, number>()
  let dayMin = Infinity
  let dayMax = -Infinity

  for (let i = 0; i < data.rowCount; i++) {
    if (lotMask && !lotMask[data.lot[i]]) continue
    if (prgIdx !== -2 && data.prg[i] !== prgIdx) continue
    if (prdIdx !== -2 && data.prd[i] !== prdIdx) continue
    if (lcMask && !lcMask[data.lc[i]]) continue
    const d = data.day[i]
    if (d < 0) continue
    if (d < from || d > to) continue
    const b = data.bin[i]
    if (b !== IDVP_FAIL_BIN && !isIdvpGoodBin(b)) continue
    if (d < dayMin) dayMin = d
    if (d > dayMax) dayMax = d
    binCounts.set(b, (binCounts.get(b) || 0) + 1)
    if (b === IDVP_FAIL_BIN) failIdx.push(i)
    else otherIdx.push(i)
  }

  const totalDies = failIdx.length + otherIdx.length

  const failKeep = failIdx.length > 8000 ? thin(failIdx, 8000) : failIdx
  const otherKeep = otherIdx.length > q.maxPoints ? thin(otherIdx, q.maxPoints) : otherIdx
  const picked = [...otherKeep, ...failKeep]

  const dies = picked.map((i) => ({
    d: dayNumberToString(data.day[i]),
    b: data.bin[i],
    l: data.lots[data.lot[i]],
    f: lcodeLabel(data.lcodes[data.lc[i]]),
    x: data.x[i],
    y: data.y[i],
    v: columns.map((c) => cleanNum(c[i])),
  }))

  const bins = [...binCounts.entries()]
    .map(([bin, count]) => ({ bin, count }))
    .sort((a, b) => {
      if (a.bin === IDVP_FAIL_BIN) return -1
      if (b.bin === IDVP_FAIL_BIN) return 1
      return b.count - a.count
    })

  const primary = columns[0]
  const weekly = buildPeriods(data, failIdx, otherIdx, primary, 'week')
  const monthly = buildPeriods(data, failIdx, otherIdx, primary, 'month')

  return {
    meta: {
      csvPath: data.csvPath,
      rowCount: data.rowCount,
      fileBytes: data.fileBytes,
      loadedAt: data.loadedAt,
      failBin: IDVP_FAIL_BIN,
      stat: q.stat,
      stats: IDVP_STATS,
      measures: data.measures,
      shownMeasures: wantedBases,
      filters: {
        lotids: data.lots.slice().sort(),
        prgnms: data.prgnms.slice().sort(),
        prdcts: data.prdcts.slice().sort(),
      },
    },
    totals: {
      dies: totalDies,
      failDies: failIdx.length,
      failPct: totalDies ? (100 * failIdx.length) / totalDies : 0,
      shown: dies.length,
      failShown: failKeep.length,
      dateMin: Number.isFinite(dayMin) ? dayNumberToString(dayMin) : null,
      dateMax: Number.isFinite(dayMax) ? dayNumberToString(dayMax) : null,
    },
    bins,
    dies,
    periods: { weekly, monthly },
  }
}

/** Evenly spaced subset (stable between requests, so measures line up). */
function thin(idx: number[], max: number): number[] {
  const step = idx.length / max
  const out: number[] = []
  for (let k = 0; k < max; k++) out.push(idx[Math.floor(k * step)])
  return out
}

function buildPeriods(
  data: IdvpData,
  failIdx: number[],
  otherIdx: number[],
  col: Float32Array,
  kind: 'week' | 'month',
): IdvpPeriodRow[] {
  type Acc = { dies: number; fail: number; fv: number[]; ov: number[] }
  const map = new Map<string, Acc>()
  const keyCache = new Map<number, string>()
  const keyOf = (day: number) => {
    let k = keyCache.get(day)
    if (k == null) {
      const s = dayNumberToString(day)
      k = kind === 'week' ? weekKeyFromDay(s) : monthKeyFromDay(s)
      keyCache.set(day, k)
    }
    return k
  }
  const acc = (key: string) => {
    let a = map.get(key)
    if (!a) {
      a = { dies: 0, fail: 0, fv: [], ov: [] }
      map.set(key, a)
    }
    return a
  }
  for (const i of otherIdx) {
    const a = acc(keyOf(data.day[i]))
    a.dies += 1
    if (Number.isFinite(col[i])) a.ov.push(col[i])
  }
  for (const i of failIdx) {
    const a = acc(keyOf(data.day[i]))
    a.dies += 1
    a.fail += 1
    if (Number.isFinite(col[i])) a.fv.push(col[i])
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, a]) => ({
      key,
      label: kind === 'week' ? formatWeekLabel(key) : formatMonthLabel(key),
      dies: a.dies,
      failDies: a.fail,
      failPct: a.dies ? (100 * a.fail) / a.dies : 0,
      medianFail: roundMed(median(a.fv)),
      medianOther: roundMed(median(a.ov)),
    }))
}
