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
import {
  E400gEdcFalloutChart,
  type E400gEdcPoint,
} from '@/components/bin-analysis/E400gEdcFalloutChart'
import { LotMultiSelect } from '@/components/probe/LotMultiSelect'
import { FP_PROGRAM_FAMILIES, LCODE_TEMP_FILTERS } from '@/lib/bin-analysis/types'

const DEFAULT_PATH =
  'data/bin-analysis/pparumjo_20261130_070108_20261130_150112_d033.csv'

type BinOpt = { bin: number; count: number }

type Summary = {
  meta: {
    csvPath: string
    rowCount: number
    rawRowCount?: number
    excludedLotCount?: number
    fileBytes: number
    loadedAt: string | null
    filteredRows: number
    falloutBins?: number[]
  }
  filters: {
    lotids: string[]
    prgnms: string[]
    classBins: Array<{ value: number; label: string }>
    tiuids: string[]
  }
  kpis: {
    lots: number
    programs: number
    volume: number
    yieldPct: number
    dateMin: string | null
    dateMax: string | null
  }
  failBinCatalog?: BinOpt[]
  binsFailOverall?: BinOpt[]
  falloutWeekly: FalloutPeriodPoint[]
  falloutMonthly: FalloutPeriodPoint[]
  e400gEdcVerifyWeekly?: E400gEdcPoint[]
  e400gEdcVerifyMonthly?: E400gEdcPoint[]
  e400gEdcVerifyTotals?: E400gEdcPoint
  e400gEdcFabricConfigWeekly?: E400gEdcPoint[]
  e400gEdcFabricConfigMonthly?: E400gEdcPoint[]
  e400gEdcFabricConfigTotals?: E400gEdcPoint
  /** @deprecated aliases → Verify */
  e400gEdcWeekly?: E400gEdcPoint[]
  e400gEdcMonthly?: E400gEdcPoint[]
  e400gEdcTotals?: E400gEdcPoint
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
  tiuid: string
  fpFamilies: string[]
  temps: string[]
  falloutBins: number[]
}

const EMPTY: Filters = {
  dateFrom: '',
  dateTo: '',
  lotids: [],
  prgnm: '',
  tiuid: '',
  fpFamilies: [],
  temps: [],
  falloutBins: [],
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

export function BinFalloutDashboard() {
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
      if (next.tiuid) qs.set('tiuid', next.tiuid)
      if (next.fpFamilies.length) qs.set('fpFamilies', next.fpFamilies.join(','))
      if (next.temps.length) qs.set('temps', next.temps.join(','))
      if (next.falloutBins.length) qs.set('falloutBins', next.falloutBins.join(','))
      const data = await request<Summary>(`/api/bin-analysis/summary?${qs}`)
      setSummary(data)
      // Seed selected bins from API defaults on first load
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
        const cfg = await request<Config>('/api/bin-analysis/config')
        setConfig(cfg)
        const files = cfg.availableFiles || []
        const prefer =
          files.find((f) => /pparumjo/i.test(f.label)) ||
          files.find((f) => f.label === 'class-units.csv') ||
          files[0]
        setPathInput(prefer?.value || DEFAULT_PATH)
        if (prefer?.value) {
          await request('/api/bin-analysis/config', {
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
      await request('/api/bin-analysis/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvPath: pathInput }),
      })
      const cfg = await request<Config>('/api/bin-analysis/config')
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
      await request('/api/bin-analysis/reload', { method: 'POST' })
      const cfg = await request<Config>('/api/bin-analysis/config')
      setConfig(cfg)
      await loadSummary(filters)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const catalog = summary?.failBinCatalog || summary?.binsFailOverall || []
  const selectedBins =
    filters.falloutBins.length > 0
      ? filters.falloutBins
      : summary?.meta.falloutBins || []
  const verifyTotals = summary?.e400gEdcVerifyTotals || summary?.e400gEdcTotals
  const fabricTotals = summary?.e400gEdcFabricConfigTotals
  const verifyWeekly =
    summary?.e400gEdcVerifyWeekly || summary?.e400gEdcWeekly || []
  const verifyMonthly =
    summary?.e400gEdcVerifyMonthly || summary?.e400gEdcMonthly || []

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <div className="brand">
            Class<span>Bin Analysis</span>
          </div>
          <p className="brand-sub">
            Class fail-bin fallout · E400G · FP family · Lots must start with M
          </p>
        </div>
        <AppNav />
      </header>

      <SampleBanner
        kind="bin-analysis"
        detail="Focus fail bins only. Pick bins below, toggle FP families, and compare weekly vs monthly fallout %."
      />

      <section className="panel panel-pad probe-path-bar">
        <label className="probe-field">
          <span>Class CSV (data/bin-analysis)</span>
          <select
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            disabled={busy || !(config?.availableFiles?.length)}
          >
            {(config?.availableFiles?.length
              ? config.availableFiles
              : [{ value: DEFAULT_PATH, label: 'class-units.csv', bytes: 0 }]
            ).map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
                {f.bytes ? ` (${(f.bytes / 1024).toFixed(0)} KB)` : ''}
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
            ? `${fmt(config.rowCount)} rows · ${fmt((config.fileBytes || 0) / 1024, 1)} KB`
            : 'Not loaded'}
          {summary?.meta.excludedLotCount
            ? ` · excluded ${summary.meta.excludedLotCount} non-M/EN/CR lot(s)`
            : ''}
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
          <span>TIUID</span>
          <select
            value={filters.tiuid}
            onChange={(e) => setFilters((f) => ({ ...f, tiuid: e.target.value }))}
          >
            <option value="">All</option>
            {(summary?.filters.tiuids || []).map((t) => (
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
            <div className="kpi-label">Volume</div>
            <div className="kpi-value">{fmt(summary?.kpis.volume)}</div>
          </div>
          <div className="panel panel-pad probe-kpi">
            <div className="kpi-label">Yield</div>
            <div className="kpi-value">{fmt(summary?.kpis.yieldPct, 1)}%</div>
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
          <div className="kpi-label">Temp (lcode)</div>
          <p className="ba-fp-hint">CHOT = 6261 · CCOLD = 6212</p>
          <div className="ba-fp-checks ba-fp-checks-2">
            {LCODE_TEMP_FILTERS.map((t) => {
              const checked = filters.temps.includes(t.id)
              return (
                <label key={t.id} className="ba-fp-check">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = checked
                        ? filters.temps.filter((x) => x !== t.id)
                        : [...filters.temps, t.id]
                      const updated = { ...filters, temps: next }
                      setFilters(updated)
                      loadSummary(updated)
                    }}
                  />
                  <span>
                    {t.label}
                    <span className="ba-fp-sub"> {t.lcode}</span>
                  </span>
                </label>
              )
            })}
          </div>

          <div className="kpi-label" style={{ marginTop: 12 }}>
            Program family
          </div>
          <p className="ba-fp-hint">Match token inside TP name (FP88 → X88)</p>
          <div className="ba-fp-checks">
            {FP_PROGRAM_FAMILIES.map((fp) => {
              const checked = filters.fpFamilies.includes(fp)
              return (
                <label key={fp} className="ba-fp-check">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = checked
                        ? filters.fpFamilies.filter((x) => x !== fp)
                        : [...filters.fpFamilies, fp]
                      const updated = { ...filters, fpFamilies: next }
                      setFilters(updated)
                      loadSummary(updated)
                    }}
                  />
                  <span>{fp}</span>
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

      {loading && !summary && <div className="panel state">Loading bin fallout…</div>}

      {summary && (
        <>
          <section className="probe-grid-2">
            <BinFalloutChart
              periods={summary.falloutWeekly || []}
              selectedBins={selectedBins}
              title="Bin fallout — weekly"
            />
            <BinFalloutChart
              periods={summary.falloutMonthly || []}
              selectedBins={selectedBins}
              title="Bin fallout — monthly"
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

          <section style={{ marginTop: 20 }}>
            <div className="section-head" style={{ marginBottom: 10 }}>
              <div>
                <h2 className="panel-title">E400G EDC Verify fail</h2>
                <p className="panel-meta">
                  Locked to FP88 · <code className="mono">tfail</code>{' '}
                  <code className="mono">54870700</code> · qty + fallout %
                  {verifyTotals
                    ? ` · total ${verifyTotals.qty.toLocaleString()} / ${verifyTotals.volume.toLocaleString()} (${verifyTotals.falloutPct.toFixed(2)}%)`
                    : ''}
                </p>
              </div>
            </div>
            <div className="probe-grid-2">
              <E400gEdcFalloutChart
                data={verifyWeekly}
                title="E400G EDC Verify fail — weekly"
                tfailCode="54870700"
              />
              <E400gEdcFalloutChart
                data={verifyMonthly}
                title="E400G EDC Verify fail — monthly"
                tfailCode="54870700"
              />
            </div>
          </section>

          <section style={{ marginTop: 20 }}>
            <div className="section-head" style={{ marginBottom: 10 }}>
              <div>
                <h2 className="panel-title">E400G EDC Fabric Config fail</h2>
                <p className="panel-meta">
                  Locked to FP88 · <code className="mono">tfail</code>{' '}
                  <code className="mono">54870344</code> · qty + fallout %
                  {fabricTotals
                    ? ` · total ${fabricTotals.qty.toLocaleString()} / ${fabricTotals.volume.toLocaleString()} (${fabricTotals.falloutPct.toFixed(2)}%)`
                    : ''}
                </p>
              </div>
            </div>
            <div className="probe-grid-2">
              <E400gEdcFalloutChart
                data={summary.e400gEdcFabricConfigWeekly || []}
                title="E400G EDC Fabric Config fail — weekly"
                tfailCode="54870344"
              />
              <E400gEdcFalloutChart
                data={summary.e400gEdcFabricConfigMonthly || []}
                title="E400G EDC Fabric Config fail — monthly"
                tfailCode="54870344"
              />
            </div>
          </section>
        </>
      )}
    </div>
  )
}
