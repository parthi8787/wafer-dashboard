'use client'

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  formatMonthLabel,
  formatWeekLabel,
  monthKeyFromDay,
  weekKeyFromDay,
} from '@/lib/probe/periods'

const FAIL_BIN = 701
const FAIL_COLOR = '#dc2626'
const FAIL_STROKE = '#7f1d1d'
const GOOD_COLOR = '#2563eb'
/** Circle radius; the triangle is drawn with the same 12px height. */
const MARKER_R = 6

export type IdvpFilters = {
  dateFrom: string
  dateTo: string
  lotids: string[]
  prgnm: string
  prdct: string
  flows: string[]
}

type Die = {
  d: string
  b: number
  l: string
  f: string
  x: number
  y: number
  v: Array<number | null>
}

type PeriodRow = {
  key: string
  label: string
  dies: number
  failDies: number
  failPct: number
  medianFail: number | null
  medianOther: number | null
}

type Summary = {
  meta: {
    csvPath: string
    rowCount: number
    stat: string
    stats: string[]
    measures: Array<{ base: string; label: string }>
    shownMeasures: string[]
  }
  totals: {
    dies: number
    failDies: number
    failPct: number
    shown: number
    failShown: number
    dateMin: string | null
    dateMax: string | null
  }
  bins: Array<{ bin: number; count: number }>
  dies: Die[]
  periods: { weekly: PeriodRow[]; monthly: PeriodRow[] }
}

type Point = {
  x: number
  v: number
  bin: number
  lot: string
  day: string
  flow: string
  wx: number
  wy: number
}

function dayNumber(s: string) {
  return Date.parse(`${s}T00:00:00Z`) / 86400000
}

function dayString(n: number) {
  return new Date(n * 86400000).toISOString().slice(0, 10)
}

/** Stable per-point offset so same-day dies do not stack on one vertical line. */
function jitter(i: number) {
  const h = Math.imul(i + 1, 2654435761) >>> 0
  return 0.15 + ((h % 1000) / 1000) * 0.7
}

function fmt(n: number | null | undefined, digits = 0) {
  if (n == null || Number.isNaN(n)) return '—'
  return Number(n).toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })
}

function isGoodBin(bin: number) {
  return bin >= 100 && bin <= 199
}

function binColor(bin: number) {
  return bin === FAIL_BIN ? FAIL_COLOR : GOOD_COLOR
}

const tipStyle: CSSProperties = {
  background: '#0a2540',
  borderRadius: 8,
  padding: '10px 12px',
  fontSize: 12,
  fontFamily: 'IBM Plex Mono, monospace',
  color: '#fff',
}

function PointTip({
  active,
  payload,
  unit,
}: {
  active?: boolean
  payload?: Array<{ payload?: Point }>
  unit: string
}) {
  const p = payload?.[0]?.payload
  if (!active || !p) return null
  return (
    <div style={tipStyle}>
      <div style={{ fontWeight: 700, color: p.bin === FAIL_BIN ? '#fca5a5' : '#fff' }}>
        Bin {p.bin}
        {p.bin === FAIL_BIN ? ' (fail)' : ''}
      </div>
      <div>
        {unit}: {fmt(p.v, 2)}
      </div>
      <div>Lot {p.lot}</div>
      <div>
        {p.day} · {p.flow}
      </div>
      <div>
        die ({p.wx}, {p.wy})
      </div>
    </div>
  )
}

function buildTicks(minDay: number, maxDay: number, view: 'weekly' | 'monthly') {
  const ticks: number[] = []
  for (let d = Math.floor(minDay); d <= Math.ceil(maxDay); d++) {
    if (view === 'weekly') {
      if ((d + 3) % 7 === 0) ticks.push(d)
    } else if (dayString(d).endsWith('-01')) {
      ticks.push(d)
    }
  }
  const maxTicks = 14
  if (ticks.length <= maxTicks) return ticks
  const step = Math.ceil(ticks.length / maxTicks)
  return ticks.filter((_, i) => i % step === 0)
}

function tickLabel(day: number, view: 'weekly' | 'monthly') {
  const s = dayString(day)
  return view === 'weekly'
    ? formatWeekLabel(weekKeyFromDay(s))
    : formatMonthLabel(monthKeyFromDay(s))
}

function ScatterPlot({
  title,
  unit,
  measureIndex,
  dies,
  bins,
  hidden,
  view,
  domain,
  height,
}: {
  title: string
  unit: string
  measureIndex: number
  dies: Die[]
  bins: number[]
  hidden: Set<number>
  view: 'weekly' | 'monthly'
  domain: [number, number]
  height: number
}) {
  const byBin = useMemo(() => {
    const map = new Map<number, Point[]>()
    dies.forEach((die, i) => {
      const v = die.v[measureIndex]
      if (v == null) return
      const list = map.get(die.b) || []
      list.push({
        x: dayNumber(die.d) + jitter(i),
        v,
        bin: die.b,
        lot: die.l,
        day: die.d,
        flow: die.f,
        wx: die.x,
        wy: die.y,
      })
      map.set(die.b, list)
    })
    return map
  }, [dies, measureIndex])

  const ticks = useMemo(() => buildTicks(domain[0], domain[1], view), [domain, view])

  // Good bins first (behind), bin 701 on top.
  const drawOrder = [...bins.filter(isGoodBin), ...(bins.includes(FAIL_BIN) ? [FAIL_BIN] : [])]

  return (
    <div>
      <div className="idvp-plot-title" title={title}>
        {title}
      </div>
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer>
          <ScatterChart margin={{ top: 8, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            {ticks.map((t) => (
              <ReferenceLine key={t} x={t} stroke="#cbd5e1" strokeDasharray="2 4" />
            ))}
            <XAxis
              type="number"
              dataKey="x"
              domain={domain}
              ticks={ticks}
              tickFormatter={(t: number) => tickLabel(t, view)}
              tick={{ fontSize: 11, fill: '#64748b' }}
              allowDataOverflow
            />
            <YAxis
              type="number"
              dataKey="v"
              domain={['auto', 'auto']}
              width={62}
              tick={{ fontSize: 11, fill: '#64748b' }}
              tickFormatter={(t: number) => fmt(t, 0)}
            />
            <Tooltip
              cursor={{ strokeDasharray: '3 3' }}
              content={<PointTip unit={unit} />}
              isAnimationActive={false}
            />
            {drawOrder.map((bin) => {
              if (hidden.has(bin)) return null
              const data = byBin.get(bin) || []
              const isFail = bin === FAIL_BIN
              return (
                <Scatter
                  key={bin}
                  name={`Bin ${bin}`}
                  data={data}
                  isAnimationActive={false}
                  shape={(p: unknown) => {
                    const { cx, cy } = p as { cx?: number; cy?: number }
                    if (cx == null || cy == null) return <g />
                    if (isFail) {
                      const h = MARKER_R
                      const w = MARKER_R * 1.15
                      return (
                        <polygon
                          points={`${cx},${cy - h} ${cx + w},${cy + h} ${cx - w},${cy + h}`}
                          fill={FAIL_COLOR}
                          stroke={FAIL_STROKE}
                          strokeWidth={1.5}
                        />
                      )
                    }
                    return (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={MARKER_R}
                        fill={GOOD_COLOR}
                        fillOpacity={0.55}
                        stroke={GOOD_COLOR}
                        strokeWidth={1}
                      />
                    )
                  }}
                />
              )
            })}
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export function IdvpPanel({ filters }: { filters: IdvpFilters }) {
  const [measure, setMeasure] = useState<string>('all')
  const [stat, setStat] = useState('AVE')
  const [view, setView] = useState<'weekly' | 'monthly'>('weekly')
  const [hidden, setHidden] = useState<Set<number>>(new Set())
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  const [loading, setLoading] = useState(true)

  const filterKey = JSON.stringify(filters)

  useEffect(() => {
    const ctl = new AbortController()
    const qs = new URLSearchParams()
    qs.set('measures', measure)
    qs.set('stat', stat)
    qs.set('maxPoints', measure === 'all' ? '1500' : '5000')
    if (filters.dateFrom) qs.set('dateFrom', filters.dateFrom)
    if (filters.dateTo) qs.set('dateTo', filters.dateTo)
    if (filters.lotids.length) qs.set('lotids', filters.lotids.join(','))
    if (filters.prgnm) qs.set('prgnm', filters.prgnm)
    if (filters.prdct) qs.set('prdct', filters.prdct)
    if (filters.flows.length) qs.set('flows', filters.flows.join(','))

    fetch(`/api/probe/idvp/summary?${qs}`, { signal: ctl.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setMissing(Boolean((data as { missing?: boolean }).missing))
          throw new Error((data as { error?: string }).error || `Request failed (${res.status})`)
        }
        setMissing(false)
        setError(null)
        setSummary(data as Summary)
      })
      .catch((err) => {
        if (ctl.signal.aborted) return
        setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false)
      })
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, measure, stat])

  const domain = useMemo<[number, number]>(() => {
    const t = summary?.totals
    if (!t?.dateMin || !t.dateMax) return [0, 1]
    const lo = dayNumber(t.dateMin)
    const hi = dayNumber(t.dateMax)
    if (view === 'weekly') {
      // Start on the Monday of the first week, end on the Monday after the last day.
      return [lo - ((lo + 3) % 7), hi + 7 - ((hi + 3) % 7)]
    }
    const first = new Date(lo * 86400000)
    const last = new Date(hi * 86400000)
    return [
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1) / 86400000,
      Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 1) / 86400000,
    ]
  }, [summary, view])

  if (missing) {
    return (
      <section className="panel panel-pad">
        <h2 className="panel-title">IDVP parametrics</h2>
        <p className="panel-meta" style={{ marginTop: 8 }}>
          IDVP data file not found. Put <code className="mono">idvp-data.csv</code> in{' '}
          <code className="mono">data/probe/</code> (OneDrive:{' '}
          <code className="mono">wafer dashboard\probe\idvp-data.csv</code>) and reload.
        </p>
        {error && <p className="panel-meta mono small">{error}</p>}
      </section>
    )
  }

  const t = summary?.totals
  const labelOf = (base: string) =>
    summary?.meta.measures.find((m) => m.base === base)?.label || base
  const shown = summary?.meta.shownMeasures || []
  const periods = summary ? summary.periods[view] : []
  const single = measure !== 'all'
  const binNums = summary?.bins.map((b) => b.bin) || []

  return (
    <section className="panel panel-pad">
      <div className="section-head" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="panel-title">
            IDVP parametrics — bin {FAIL_BIN} vs good bins 1xx
          </h2>
          <p className="panel-meta">
            Each dot is one die · x = test date · y = {stat} of the measurement · red triangle
            = bin {FAIL_BIN} · blue circle = good bins 1xx (100–199)
            {t && t.shown < t.dies
              ? ` · showing ${fmt(t.shown)} of ${fmt(t.dies)} dies (every bin ${FAIL_BIN} die kept)`
              : ''}
          </p>
        </div>
      </div>

      <div className="idvp-controls">
        <label className="probe-field">
          <span>Measurement</span>
          <select value={measure} onChange={(e) => setMeasure(e.target.value)}>
            <option value="all">All measurements (grid)</option>
            {(summary?.meta.measures || []).map((m) => (
              <option key={m.base} value={m.base}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="probe-field">
          <span>Statistic</span>
          <select value={stat} onChange={(e) => setStat(e.target.value)}>
            {(summary?.meta.stats || ['AVE', 'MAX', 'MEDIAN', 'MIN', 'STDDEV']).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <div className="probe-chip-row" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`probe-chip ${view === 'weekly' ? 'active' : ''}`}
            onClick={() => setView('weekly')}
          >
            Weekly
          </button>
          <button
            type="button"
            className={`probe-chip ${view === 'monthly' ? 'active' : ''}`}
            onClick={() => setView('monthly')}
          >
            Monthly
          </button>
        </div>
      </div>

      {error && !missing && <div className="panel state error">{error}</div>}
      {loading && !summary && <div className="panel state">Loading IDVP data…</div>}

      {summary && t && (
        <>
          <div className="probe-kpis idvp-kpis">
            <div className="panel panel-pad probe-kpi">
              <div className="kpi-label">IDVP dies</div>
              <div className="kpi-value">{fmt(t.dies)}</div>
            </div>
            <div className="panel panel-pad probe-kpi idvp-kpi-fail">
              <div className="kpi-label">Bin {FAIL_BIN} dies</div>
              <div className="kpi-value">{fmt(t.failDies)}</div>
            </div>
            <div className="panel panel-pad probe-kpi idvp-kpi-fail">
              <div className="kpi-label">Bin {FAIL_BIN} rate</div>
              <div className="kpi-value">{fmt(t.failPct, 2)}%</div>
            </div>
            <div className="panel panel-pad probe-kpi">
              <div className="kpi-label">Date span</div>
              <div className="kpi-value kpi-value-sm">
                {t.dateMin && t.dateMax ? `${t.dateMin.slice(5)} → ${t.dateMax.slice(5)}` : '—'}
              </div>
            </div>
          </div>

          <div className="idvp-legend">
            {summary.bins.map((b) => {
              const off = hidden.has(b.bin)
              const isFail = b.bin === FAIL_BIN
              return (
                <button
                  key={b.bin}
                  type="button"
                  className={`idvp-chip ${isFail ? 'fail' : ''} ${off ? 'off' : ''}`}
                  onClick={() =>
                    setHidden((prev) => {
                      const next = new Set(prev)
                      if (next.has(b.bin)) next.delete(b.bin)
                      else next.add(b.bin)
                      return next
                    })
                  }
                  title="Click to show / hide this bin"
                >
                  <span
                    className="idvp-swatch"
                    style={{
                      background: binColor(b.bin),
                      width: 10,
                      height: 10,
                      borderRadius: isFail ? 0 : '50%',
                      clipPath: isFail ? 'polygon(50% 0, 100% 100%, 0 100%)' : undefined,
                    }}
                  />
                  Bin {b.bin}
                  {isFail ? ' (fail)' : ''} · {fmt(b.count)}
                </button>
              )
            })}
          </div>

          {t.dies === 0 ? (
            <div className="panel state">No IDVP dies match the current filters.</div>
          ) : single ? (
            <ScatterPlot
              title={`${labelOf(shown[0])} · ${stat}`}
              unit={stat}
              measureIndex={0}
              dies={summary.dies}
              bins={binNums}
              hidden={hidden}
              view={view}
              domain={domain}
              height={380}
            />
          ) : (
            <div className="idvp-grid">
              {shown.map((base, i) => (
                <ScatterPlot
                  key={base}
                  title={`${labelOf(base)} · ${stat}`}
                  unit={stat}
                  measureIndex={i}
                  dies={summary.dies}
                  bins={binNums}
                  hidden={hidden}
                  view={view}
                  domain={domain}
                  height={230}
                />
              ))}
            </div>
          )}

          {single && periods.length > 0 && (
            <div className="ba-table-wrap" style={{ marginTop: 16 }}>
              <table className="ba-table">
                <thead>
                  <tr>
                    <th>{view === 'weekly' ? 'Week' : 'Month'}</th>
                    <th>Dies</th>
                    <th>Bin {FAIL_BIN}</th>
                    <th>Bin {FAIL_BIN} %</th>
                    <th>Median (bin {FAIL_BIN})</th>
                    <th>Median (good 1xx)</th>
                    <th>Δ vs good 1xx</th>
                  </tr>
                </thead>
                <tbody>
                  {periods.map((p) => {
                    const delta =
                      p.medianFail != null && p.medianOther
                        ? (100 * (p.medianFail - p.medianOther)) / p.medianOther
                        : null
                    return (
                      <tr key={p.key}>
                        <td>{p.label}</td>
                        <td>{fmt(p.dies)}</td>
                        <td>{fmt(p.failDies)}</td>
                        <td>{fmt(p.failPct, 2)}%</td>
                        <td>{fmt(p.medianFail, 1)}</td>
                        <td>{fmt(p.medianOther, 1)}</td>
                        <td>{delta == null ? '—' : `${delta > 0 ? '+' : ''}${fmt(delta, 1)}%`}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {!single && (
            <p className="panel-meta" style={{ marginTop: 10 }}>
              Pick one measurement to see the per-{view === 'weekly' ? 'week' : 'month'} bin{' '}
              {FAIL_BIN} vs good-bin (1xx) comparison table.
            </p>
          )}
        </>
      )}
    </section>
  )
}
