'use client'

import { useCallback, useEffect, useState } from 'react'
import { AppNav } from '@/components/AppNav'
import { SampleBanner } from '@/components/SampleBanner'
import { HwBinCommonalityPanel } from '@/components/bin-analysis/HwBinCommonalityPanel'
import { HardwarePanel } from '@/components/bin-analysis/HardwarePanel'
import { ActualSummaryTable } from '@/components/probe/ActualSummaryTable'
import { LotMultiSelect } from '@/components/probe/LotMultiSelect'
import { BinParetoChart, YieldTrendChart } from '@/components/probe/ProbeCharts'
import { FP_PROGRAM_FAMILIES, LCODE_TEMP_FILTERS } from '@/lib/bin-analysis/types'

const DEFAULT_PATH = 'data/bin-analysis/class-units.csv'

/** Share charts collapse all 1xx pass hardbins into Bin 1. */
const PASS_BINS = [1]

type PeriodRow = {
  key: string
  label: string
  wafers: number
  dies: number
  yieldPct: number
  avgTtime: number
  tpName?: string
}

type Summary = {
  meta: {
    csvPath: string
    rowCount: number
    rawRowCount?: number
    excludedLotCount?: number
    excludedLotids?: string[]
    fileBytes: number
    loadedAt: string | null
    filteredRows: number
    tiuidPresent?: number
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
  weekly: PeriodRow[]
  monthly: PeriodRow[]
  actualColumns: Array<PeriodRow & { kind: 'month' | 'quarter' }>
  binParetoWeekly: Array<{
    key: string
    label: string
    dies: number
    yieldDenom: number
    pass: number
    bins: Array<{ bin: number; count: number }>
  }>
  binParetoMonthly: Array<{
    key: string
    label: string
    dies: number
    yieldDenom: number
    pass: number
    bins: Array<{ bin: number; count: number }>
  }>
  binsOverall: Array<{ bin: number; count: number }>
  hardware: {
    tiuid: Array<{
      key: string
      dimension: string
      tested: number
      fails: number
      failRate: number
      topClassBin: string
    }>
  }
  hwBinCommonality: {
    dimension: string
    topBins: Array<{ bin: number; name: string }>
    rows: Array<{
      hwKey: string
      tested: number
      failRate: number
      bins: Record<string, { count: number; rate: number }>
    }>
    hotAssociations: Array<{
      hwKey: string
      bin: number
      binName: string
      count: number
      tested: number
      rate: number
    }>
  }
}

type CsvFileOption = { value: string; label: string; bytes: number }

type Config = {
  csvPath: string | null
  loaded: boolean
  rowCount: number
  fileBytes: number
  loadedAt: string | null
  error?: string | null
  availableFiles?: CsvFileOption[]
}

type Filters = {
  dateFrom: string
  dateTo: string
  lotids: string[]
  prgnm: string
  tiuid: string
  /** Program family tokens matched inside prgnm (e.g. FP88 → X88). */
  fpFamilies: string[]
  /** Temp ops: CHOT (lcode 6261), CCOLD (lcode 6212). */
  temps: string[]
}

const EMPTY: Filters = {
  dateFrom: '',
  dateTo: '',
  lotids: [],
  prgnm: '',
  tiuid: '',
  fpFamilies: [],
  temps: [],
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

export function BinAnalysisDashboard() {
  const [pathInput, setPathInput] = useState(DEFAULT_PATH)
  const [config, setConfig] = useState<Config | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [filters, setFilters] = useState<Filters>(EMPTY)
  const [periodView, setPeriodView] = useState<'monthly' | 'weekly'>('monthly')
  const [section, setSection] = useState<'actuals' | 'hw'>('actuals')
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
      const data = await request<Summary>(`/api/bin-analysis/summary?${qs}`)
      setSummary(data)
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
          files.find((f) => f.label === 'class-units.csv') || files[0]
        setPathInput(prefer?.value || DEFAULT_PATH)
        // Always bind the preferred on-disk CSV (ignore stale missing-file errors).
        if (prefer?.value) {
          await request('/api/bin-analysis/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ csvPath: prefer.value }),
          })
          const cfg2 = await request<Config>('/api/bin-analysis/config')
          setConfig(cfg2)
          if (cfg2.error) setError(cfg2.error)
        } else if (cfg.error) {
          setError(cfg.error)
        }
        await loadSummary(EMPTY)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        setLoading(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function onLoadPath() {
    setBusy(true)
    setError(null)
    try {
      await request('/api/bin-analysis/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvPath: pathInput.trim() }),
      })
      const cfg = await request<Config>('/api/bin-analysis/config')
      setConfig(cfg)
      setFilters(EMPTY)
      await loadSummary(EMPTY)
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

  const weeklyCols = (summary?.weekly || []).map((r) => ({
    ...r,
    kind: 'week' as const,
  }))

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <div className="brand">
            Class<span>Yield</span>
          </div>
          <p className="brand-sub">
            Class yield · volume · TP · HW ↔ bin · Lots must start with M (EN/CR dropped)
          </p>
        </div>
        <AppNav />
      </header>

      <SampleBanner kind="bin-analysis" />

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
            <div className="kpi-label">Programs</div>
            <div className="kpi-value">{fmt(summary?.kpis.programs)}</div>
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

      <div className="probe-chip-row" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={`probe-chip ${section === 'actuals' ? 'active' : ''}`}
          onClick={() => setSection('actuals')}
        >
          Yield · volume · pareto
        </button>
        <button
          type="button"
          className={`probe-chip ${section === 'hw' ? 'active' : ''}`}
          onClick={() => setSection('hw')}
        >
          HW ↔ bin commonality
        </button>
      </div>

      {loading && !summary && <div className="panel state">Loading class analysis…</div>}

      {summary && section === 'actuals' && (
        <>
          <div className="probe-chip-row" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={`probe-chip ${periodView === 'monthly' ? 'active' : ''}`}
              onClick={() => setPeriodView('monthly')}
            >
              Monthly Actual
            </button>
            <button
              type="button"
              className={`probe-chip ${periodView === 'weekly' ? 'active' : ''}`}
              onClick={() => setPeriodView('weekly')}
            >
              Weekly Actual
            </button>
          </div>

          <section style={{ marginBottom: 16 }}>
            {periodView === 'monthly' ? (
              <ActualSummaryTable
                title="Class Actual — Monthly"
                columns={summary.actualColumns || []}
                showTp
                volumeLabel="Volume"
                hideAvgTt
              />
            ) : (
              <ActualSummaryTable
                title="Class Actual — Weekly"
                columns={weeklyCols}
                showTp
                volumeLabel="Volume"
                hideAvgTt
              />
            )}
          </section>

          <section className="probe-grid-2">
            <YieldTrendChart
              data={summary.weekly || []}
              title="Class yield — weekly"
              volumeLabel="Volume"
              subtitle="Yield % = pass (curfbin 1xx) ÷ class units · bars = volume"
            />
            <YieldTrendChart
              data={summary.monthly || []}
              title="Class yield — monthly"
              volumeLabel="Volume"
              subtitle="Yield % = pass (curfbin 1xx) ÷ class units · bars = volume"
            />
          </section>

          <section className="probe-grid-2" style={{ marginTop: 14 }}>
            <BinParetoChart
              title="Class bin share — week"
              periods={summary.binParetoWeekly || []}
              overall={summary.binsOverall || []}
              passBins={PASS_BINS}
              subtitle="Bin 1 = all 1xx passing curfbins · other series = fail bins only"
            />
            <BinParetoChart
              title="Class bin share — month"
              periods={summary.binParetoMonthly || []}
              overall={summary.binsOverall || []}
              passBins={PASS_BINS}
              subtitle="Bin 1 = all 1xx passing curfbins · other series = fail bins only"
            />
          </section>
        </>
      )}

      {summary && section === 'hw' && (
        <>
          <section className="panel panel-pad" style={{ marginBottom: 16 }}>
            <div className="section-head">
              <div>
                <h2 className="panel-title">HW ↔ bin commonality</h2>
                <p className="panel-meta">
                  TIUID hardware parts that share elevated rates of the same class fail bins
                </p>
              </div>
            </div>
            <HwBinCommonalityPanel data={summary.hwBinCommonality} />
          </section>

          <section className="panel panel-pad">
            <div className="section-head">
              <div>
                <h2 className="panel-title">Hardware fail rates</h2>
                <p className="panel-meta">Overall fail % by TIUID (hardware part)</p>
              </div>
            </div>
            <HardwarePanel rows={summary.hardware.tiuid || []} label="TIUID" />
          </section>
        </>
      )}

      <section className="panel panel-pad" style={{ marginTop: 16 }}>
        <h2 className="panel-title" style={{ fontSize: '1rem' }}>
          Class CSV location
        </h2>
        <p className="panel-meta" style={{ marginTop: 6 }}>
          Drop files into <code className="mono">data/bin-analysis/</code> (e.g.{' '}
          <code className="mono">C:\Users\…\wafer-dashboard\data\bin-analysis</code>), then
          pick them from the dropdown. Columns:{' '}
          <code className="mono">
            lotid, enddate, prgnm, curfbin, lcode, tiuid
          </code>
          . Pass = any 3-digit curfbin <code className="mono">1xx</code> (shown as Bin 1).
          Temp: CHOT=<code className="mono">6261</code>, CCOLD=<code className="mono">6212</code>.
          Hardware = <code className="mono">tiuid</code>. Only lots starting with{' '}
          <code className="mono">M</code> are kept;{' '}
          <code className="mono">EN</code>/<code className="mono">CR</code> still removed at load.
        </p>
      </section>
    </div>
  )
}
