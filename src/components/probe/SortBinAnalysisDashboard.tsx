'use client'

import { useCallback, useEffect, useState } from 'react'
import { AppNav } from '@/components/AppNav'
import { SampleBanner } from '@/components/SampleBanner'
import {
  BinFalloutChart,
  BinFalloutStackedChart,
  type FalloutPeriodPoint,
} from '@/components/bin-analysis/BinFalloutChart'
import { BinMultiSelect } from '@/components/bin-analysis/BinMultiSelect'
import { CommonalityMap } from '@/components/bin-analysis/CommonalityMap'
import { LotMultiSelect } from '@/components/probe/LotMultiSelect'
import { SDE_LCODE, SDS_LCODE, SDT_LCODE } from '@/lib/probe/lcode'

const DEFAULT_PATH = 'data/probe/wafer-data.csv'

const FLOW_OPTS = [
  { id: 'SDS', label: 'SDS', lcode: SDS_LCODE },
  { id: 'SDT', label: 'SDT', lcode: SDT_LCODE },
  { id: 'SDE', label: 'SDE', lcode: SDE_LCODE },
] as const

/** Wafer selected-bin fail % thresholds for commonality map. */
const MAP_FAIL_PCT_OPTS = [100, 98, 96, 95] as const

type BinOpt = { bin: number; count: number }

type Commonality = {
  cells: Array<{ x: number; y: number; failCount: number; waferCount: number; rate: number }>
  hotspots: Array<{ x: number; y: number; failCount: number; waferCount: number; rate: number }>
  maxFail: number
  waferCount: number
}

type Summary = {
  meta: {
    csvPath: string
    rowCount: number
    fileBytes: number
    loadedAt: string | null
    filteredWafers: number
    mapWafers?: number
    falloutBins?: number[]
    flows?: string[]
    mapFailPcts?: number[]
    mapFailPctMin?: number | null
    mapMonths?: string[]
  }
  filters: {
    lotids: string[]
    prdcts: string[]
    prgnms: string[]
    lcodes: string[]
    wafscribes: string[]
  }
  kpis: {
    lots: number
    wafers: number
    dies: number
    dateMin: string | null
    dateMax: string | null
  }
  failBinCatalog?: BinOpt[]
  availableMonths?: Array<{ key: string; label: string; wafers: number }>
  falloutWeekly: FalloutPeriodPoint[]
  falloutMonthly: FalloutPeriodPoint[]
  commonality: Commonality
}

type CsvFileOption = { value: string; label: string; bytes: number }

type Config = {
  csvPath: string | null
  loaded: boolean
  rowCount: number
  fileBytes: number
  loadedAt: string | null
  availableFiles?: CsvFileOption[]
}

type Filters = {
  dateFrom: string
  dateTo: string
  lotids: string[]
  prgnm: string
  prdct: string
  flows: string[]
  falloutBins: number[]
  /** Map-only: wafer overall fail% thresholds (100/98/96/95). */
  mapFailPcts: number[]
  /** Map-only: YYYY-MM keys from available months. */
  mapMonths: string[]
}

const EMPTY: Filters = {
  dateFrom: '',
  dateTo: '',
  lotids: [],
  prgnm: '',
  prdct: '',
  flows: ['SDS', 'SDT', 'SDE'],
  falloutBins: [],
  mapFailPcts: [],
  mapMonths: [],
}

function fmt(n: number | null | undefined, digits = 0) {
  if (n == null || Number.isNaN(n)) return '—'
  return Number(n).toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`)
  }
  return data as T
}

export function SortBinAnalysisDashboard() {
  const [pathInput, setPathInput] = useState(DEFAULT_PATH)
  const [config, setConfig] = useState<Config | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [filters, setFilters] = useState<Filters>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadSummary = useCallback(async (next: Filters) => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams()
      if (next.dateFrom) qs.set('dateFrom', next.dateFrom)
      if (next.dateTo) qs.set('dateTo', next.dateTo)
      if (next.lotids.length) qs.set('lotids', next.lotids.join(','))
      if (next.prgnm) qs.set('prgnm', next.prgnm)
      if (next.prdct) qs.set('prdct', next.prdct)
      if (next.flows.length) qs.set('flows', next.flows.join(','))
      if (next.falloutBins.length) qs.set('falloutBins', next.falloutBins.join(','))
      if (next.mapFailPcts.length) qs.set('mapFailPcts', next.mapFailPcts.join(','))
      if (next.mapMonths.length) qs.set('mapMonths', next.mapMonths.join(','))
      const data = await request<Summary>(`/api/probe/bin-analysis/summary?${qs}`)
      setSummary(data)
      if (!next.falloutBins.length && data.meta.falloutBins?.length) {
        setFilters((f) =>
          f.falloutBins.length ? f : { ...f, falloutBins: data.meta.falloutBins || [] },
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    ;(async () => {
      try {
        const cfg = await request<Config>('/api/probe/config')
        setConfig(cfg)
        const files = cfg.availableFiles || []
        const prefer =
          files.find((f) => f.label === 'wafer-data.csv') || files[0]
        setPathInput(prefer?.value || DEFAULT_PATH)
        if (prefer?.value) {
          await request('/api/probe/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ csvPath: prefer.value }),
          })
        }
        await loadSummary(EMPTY)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        setLoading(false)
      }
    })()
  }, [loadSummary])

  async function onLoadPath() {
    setBusy(true)
    setError(null)
    try {
      await request('/api/probe/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvPath: pathInput }),
      })
      const cfg = await request<Config>('/api/probe/config')
      setConfig(cfg)
      await loadSummary(filters)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function onReload() {
    setBusy(true)
    setError(null)
    try {
      await request('/api/probe/reload', { method: 'POST' })
      const cfg = await request<Config>('/api/probe/config')
      setConfig(cfg)
      await loadSummary(filters)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const catalog = summary?.failBinCatalog || []
  const selectedBins =
    filters.falloutBins.length > 0
      ? filters.falloutBins
      : summary?.meta.falloutBins || []

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <div className="brand">
            Sort<span>Bin Analysis</span>
          </div>
          <p className="brand-sub">
            Fail-bin fallout · wafer-map commonality · SDS / SDT / SDE · probe CSV
          </p>
        </div>
        <AppNav />
      </header>

      <SampleBanner
        kind="probe"
        detail="Sort Bin Analysis uses probe/sort CSV. Pick fail bins and SDS/SDT/SDE flows for fallout charts and one commonality wafer map."
      />

      <section className="panel panel-pad probe-path-bar">
        <label className="probe-field">
          <span>Probe / sort CSV (data/probe)</span>
          <select
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            disabled={busy || !(config?.availableFiles?.length)}
          >
            {(config?.availableFiles?.length
              ? config.availableFiles
              : [{ value: DEFAULT_PATH, label: 'wafer-data.csv', bytes: 0 }]
            ).map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
                {f.bytes ? ` (${(f.bytes / 1024 / 1024).toFixed(1)} MB)` : ''}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn-primary" disabled={busy} onClick={onLoadPath}>
          Load
        </button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={onReload}>
          Reload
        </button>
        <div className="probe-path-meta mono muted small">
          {config?.loaded
            ? `${fmt(config.rowCount)} rows · ${fmt((config.fileBytes || 0) / 1024 / 1024, 1)} MB`
            : 'Not loaded'}
        </div>
      </section>

      {error && <div className="panel state error">{error}</div>}

      <form
        className="probe-filters"
        onSubmit={(e) => {
          e.preventDefault()
          loadSummary(filters)
        }}
      >
        <label className="probe-field">
          <span>From</span>
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
          />
        </label>
        <label className="probe-field">
          <span>To</span>
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
          />
        </label>
        <LotMultiSelect
          options={summary?.filters.lotids || []}
          selected={filters.lotids}
          onChange={(lotids) => setFilters((f) => ({ ...f, lotids }))}
        />
        <label className="probe-field">
          <span>Test program</span>
          <select
            value={filters.prgnm}
            onChange={(e) => setFilters((f) => ({ ...f, prgnm: e.target.value }))}
          >
            <option value="">All</option>
            {(summary?.filters.prgnms || []).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="probe-field">
          <span>Product</span>
          <select
            value={filters.prdct}
            onChange={(e) => setFilters((f) => ({ ...f, prdct: e.target.value }))}
          >
            <option value="">All</option>
            {(summary?.filters.prdcts || []).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <BinMultiSelect
          options={catalog}
          selected={filters.falloutBins}
          onChange={(falloutBins) => {
            const updated = { ...filters, falloutBins }
            setFilters(updated)
            loadSummary(updated)
          }}
        />
        <button type="submit" className="btn-primary" disabled={loading}>
          Apply
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            setFilters(EMPTY)
            loadSummary(EMPTY)
          }}
        >
          Clear
        </button>
      </form>

      <section className="ba-kpi-row">
        <div className="probe-kpis ba-kpi-cards">
          <div className="panel panel-pad probe-kpi">
            <div className="kpi-label">Lots</div>
            <div className="kpi-value">{fmt(summary?.kpis.lots)}</div>
          </div>
          <div className="panel panel-pad probe-kpi">
            <div className="kpi-label">Wafers</div>
            <div className="kpi-value">{fmt(summary?.kpis.wafers)}</div>
          </div>
          <div className="panel panel-pad probe-kpi">
            <div className="kpi-label">Dies</div>
            <div className="kpi-value">{fmt(summary?.kpis.dies)}</div>
          </div>
          <div className="panel panel-pad probe-kpi">
            <div className="kpi-label">Bins selected</div>
            <div className="kpi-value">{fmt(selectedBins.length)}</div>
          </div>
          <div className="panel panel-pad probe-kpi">
            <div className="kpi-label">Date span</div>
            <div className="kpi-value kpi-value-sm">
              {summary?.kpis.dateMin && summary?.kpis.dateMax
                ? `${summary.kpis.dateMin.slice(5)} → ${summary.kpis.dateMax.slice(5)}`
                : '—'}
            </div>
          </div>
        </div>

        <div className="panel panel-pad ba-fp-filter">
          <div className="kpi-label">Probe flow (SDS / SDT / SDE)</div>
          <p className="ba-fp-hint">Applies to fallout charts and wafer map</p>
          <div className="ba-fp-checks ba-fp-checks-2">
            {FLOW_OPTS.map((flow) => {
              const checked = filters.flows.includes(flow.id)
              return (
                <label key={flow.id} className="ba-fp-check">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = checked
                        ? filters.flows.filter((x) => x !== flow.id)
                        : [...filters.flows, flow.id]
                      const updated = {
                        ...filters,
                        flows: next.length ? next : [...FLOW_OPTS.map((f) => f.id)],
                      }
                      setFilters(updated)
                      loadSummary(updated)
                    }}
                  />
                  <span>
                    {flow.label}
                    <span className="ba-fp-sub"> {flow.lcode}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </div>
      </section>

      {selectedBins.length > 0 && (
        <div className="probe-chip-row" style={{ marginBottom: 12 }}>
          {selectedBins.map((b) => (
            <span key={b} className="probe-chip active">
              Bin {b}
            </span>
          ))}
        </div>
      )}

      {loading && !summary && <div className="panel state">Loading sort bin analysis…</div>}

      {summary && (
        <>
          <section className="probe-grid-2">
            <BinFalloutChart
              periods={summary.falloutWeekly || []}
              selectedBins={selectedBins}
              title="Sort bin fallout — weekly"
              subtitle="Fallout % = selected softbin dies ÷ period dies · bars = die volume"
            />
            <BinFalloutChart
              periods={summary.falloutMonthly || []}
              selectedBins={selectedBins}
              title="Sort bin fallout — monthly"
              subtitle="Fallout % = selected softbin dies ÷ period dies · bars = die volume"
            />
          </section>
          <section className="probe-grid-2" style={{ marginTop: 14 }}>
            <BinFalloutStackedChart
              periods={summary.falloutWeekly || []}
              selectedBins={selectedBins}
              title="Stacked fallout — week"
            />
            <BinFalloutStackedChart
              periods={summary.falloutMonthly || []}
              selectedBins={selectedBins}
              title="Stacked fallout — month"
            />
          </section>

          <section className="panel panel-pad" style={{ marginTop: 20 }}>
            <div className="section-head" style={{ marginBottom: 12 }}>
              <div>
                <h2 className="panel-title">Wafer map commonality</h2>
                <p className="panel-meta">
                  Select map wafers by (1) fail % · (2) SDS/SDT/SDE · (3) bins · (4) month ·
                  color = how often the same (x,y) fails
                  {summary.meta.mapWafers != null
                    ? ` · map wafers ${fmt(summary.meta.mapWafers)} / ${fmt(summary.meta.filteredWafers)}`
                    : ''}
                </p>
              </div>
            </div>

            <div
              className="ba-kpi-row"
              style={{
                marginBottom: 14,
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              }}
            >
              <div className="panel panel-pad ba-fp-filter">
                <div className="kpi-label">1) Wafer fail %</div>
                <p className="ba-fp-hint">
                  Overall fail % = 100 − yield · keep wafers ≥ ticked value (none = all)
                </p>
                <div className="ba-fp-checks ba-fp-checks-2">
                  {MAP_FAIL_PCT_OPTS.map((pct) => {
                    const checked = filters.mapFailPcts.includes(pct)
                    return (
                      <label key={pct} className="ba-fp-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? filters.mapFailPcts.filter((x) => x !== pct)
                              : [...filters.mapFailPcts, pct].sort((a, b) => b - a)
                            const updated = { ...filters, mapFailPcts: next }
                            setFilters(updated)
                            loadSummary(updated)
                          }}
                        />
                        <span>{pct}%</span>
                      </label>
                    )
                  })}
                </div>
              </div>

              <div className="panel panel-pad ba-fp-filter">
                <div className="kpi-label">2) Probe flow</div>
                <p className="ba-fp-hint">Same SDS / SDT / SDE ticks as above</p>
                <div className="ba-fp-checks ba-fp-checks-2">
                  {FLOW_OPTS.map((flow) => {
                    const checked = filters.flows.includes(flow.id)
                    return (
                      <label key={flow.id} className="ba-fp-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? filters.flows.filter((x) => x !== flow.id)
                              : [...filters.flows, flow.id]
                            const updated = {
                              ...filters,
                              flows: next.length ? next : [...FLOW_OPTS.map((f) => f.id)],
                            }
                            setFilters(updated)
                            loadSummary(updated)
                          }}
                        />
                        <span>{flow.label}</span>
                      </label>
                    )
                  })}
                </div>
              </div>

              <div className="panel panel-pad ba-fp-filter">
                <div className="kpi-label">3) Fail bins</div>
                <p className="ba-fp-hint">Uses Fallout bins selection (top fails if empty)</p>
                <div className="ba-fp-checks" style={{ maxHeight: 120, overflowY: 'auto' }}>
                  {catalog.slice(0, 24).map((b) => {
                    const checked = selectedBins.includes(b.bin)
                    return (
                      <label key={b.bin} className="ba-fp-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const cur = filters.falloutBins.length
                              ? filters.falloutBins
                              : selectedBins
                            const next = checked
                              ? cur.filter((x) => x !== b.bin)
                              : [...cur, b.bin].sort((a, c) => a - c)
                            const updated = { ...filters, falloutBins: next }
                            setFilters(updated)
                            loadSummary(updated)
                          }}
                        />
                        <span>
                          {b.bin}
                          <span className="ba-fp-sub"> {fmt(b.count)}</span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </div>

              <div className="panel panel-pad ba-fp-filter">
                <div className="kpi-label">4) Month</div>
                <p className="ba-fp-hint">
                  Available months in current filters (none = all months)
                </p>
                <div className="ba-fp-checks ba-fp-checks-2">
                  {(summary.availableMonths || []).map((m) => {
                    const checked = filters.mapMonths.includes(m.key)
                    return (
                      <label key={m.key} className="ba-fp-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? filters.mapMonths.filter((x) => x !== m.key)
                              : [...filters.mapMonths, m.key].sort()
                            const updated = { ...filters, mapMonths: next }
                            setFilters(updated)
                            loadSummary(updated)
                          }}
                        />
                        <span>
                          {m.label}
                          <span className="ba-fp-sub"> {fmt(m.wafers)}</span>
                        </span>
                      </label>
                    )
                  })}
                  {!(summary.availableMonths || []).length && (
                    <span className="muted small">No months in filter</span>
                  )}
                </div>
              </div>
            </div>

            <CommonalityMap
              cells={summary.commonality?.cells || []}
              hotspots={summary.commonality?.hotspots || []}
              maxFail={summary.commonality?.maxFail || 0}
              waferCount={summary.commonality?.waferCount || 0}
            />
          </section>
        </>
      )}
    </div>
  )
}
