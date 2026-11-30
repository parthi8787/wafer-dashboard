'use client'

import type { CSSProperties, ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const BIN_PALETTE = [
  '#0f766e',
  '#1d4ed8',
  '#7c3aed',
  '#c026d3',
  '#e11d48',
  '#ea580c',
  '#ca8a04',
  '#65a30d',
  '#0891b2',
  '#4338ca',
]

function tipStyle(): CSSProperties {
  return {
    background: '#0a2540',
    border: 'none',
    borderRadius: 8,
    fontSize: 12,
    fontFamily: 'IBM Plex Mono, monospace',
    color: '#ffffff',
  }
}

export type FalloutPeriodPoint = {
  key: string
  label: string
  volume: number
  bins: Record<string, number>
  rates: Record<string, number>
}

type TipEntry = {
  name?: string
  value?: number | string
  color?: string
  dataKey?: string | number
}

function SortedRateTooltip({
  active,
  label,
  payload,
}: {
  active?: boolean
  label?: string | number
  payload?: TipEntry[]
}): ReactNode {
  if (!active || !payload?.length) return null
  const volume = payload.find((p) => String(p.dataKey) === 'volume')
  const rates = [...payload]
    .filter(
      (p) =>
        String(p.dataKey).startsWith('rate_') &&
        p.value != null &&
        Number(p.value) > 0,
    )
    .map((p) => ({
      name: String(p.name ?? p.dataKey ?? ''),
      value: Number(p.value),
      color: p.color || '#fff',
    }))
    .sort((a, b) => b.value - a.value)

  return (
    <div style={{ ...tipStyle(), padding: '10px 12px', minWidth: 150 }}>
      <div style={{ marginBottom: 6, fontWeight: 600 }}>{label}</div>
      {volume?.value != null && (
        <div style={{ marginBottom: 6, opacity: 0.85 }}>
          Volume {Number(volume.value).toLocaleString()}
        </div>
      )}
      {rates.map((r) => (
        <div
          key={r.name}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 16,
            marginTop: 3,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: r.color,
                flexShrink: 0,
              }}
            />
            {r.name}
          </span>
          <span style={{ fontWeight: 600 }}>{r.value.toFixed(2)}%</span>
        </div>
      ))}
      {!rates.length && <div style={{ opacity: 0.7 }}>No fallout this period</div>}
    </div>
  )
}

/** Multi-bin fallout % lines + volume bars by week or month. */
export function BinFalloutChart({
  periods,
  selectedBins,
  title,
  subtitle,
}: {
  periods: FalloutPeriodPoint[]
  selectedBins: number[]
  title: string
  subtitle?: string
}) {
  const rows = periods.map((p) => {
    const row: Record<string, string | number> = {
      label: p.label,
      volume: p.volume,
    }
    for (const b of selectedBins) {
      row[`rate_${b}`] = p.rates[String(b)] ?? 0
      row[`count_${b}`] = p.bins[String(b)] ?? 0
    }
    return row
  })

  if (!rows.length || !selectedBins.length) {
    return (
      <div className="panel panel-pad">
        <h2 className="panel-title">{title}</h2>
        <div className="empty">Select fail bins to chart fallout.</div>
      </div>
    )
  }

  return (
    <div className="panel panel-pad">
      <h2 className="panel-title">{title}</h2>
      <p className="panel-sub">
        {subtitle ||
          'Fallout % = bin count ÷ period volume · bars = volume · tooltip sorted high → low'}
      </p>
      <div className="probe-chart">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="rgba(10,37,64,0.08)" strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7f93' }} />
            <YAxis
              yAxisId="rate"
              domain={[0, 'auto']}
              tick={{ fontSize: 11, fill: '#6b7f93' }}
              tickFormatter={(v) => `${v}%`}
              label={{
                value: 'Fallout %',
                angle: -90,
                position: 'insideLeft',
                fill: '#6b7f93',
                fontSize: 11,
              }}
            />
            <YAxis
              yAxisId="vol"
              orientation="right"
              tick={{ fontSize: 11, fill: '#6b7f93' }}
              label={{
                value: 'Volume',
                angle: 90,
                position: 'insideRight',
                fill: '#6b7f93',
                fontSize: 11,
              }}
            />
            <Tooltip content={<SortedRateTooltip />} />
            <Legend />
            <Bar
              yAxisId="vol"
              dataKey="volume"
              name="Volume"
              fill="#94a3b8"
              radius={[4, 4, 0, 0]}
              opacity={0.45}
            />
            {selectedBins.map((b, i) => (
              <Line
                key={b}
                yAxisId="rate"
                type="monotone"
                dataKey={`rate_${b}`}
                name={`Bin ${b}`}
                stroke={BIN_PALETTE[i % BIN_PALETTE.length]}
                strokeWidth={2.25}
                dot={{ r: 3 }}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

/** Stacked fallout share for selected bins only. */
export function BinFalloutStackedChart({
  periods,
  selectedBins,
  title,
  subtitle,
}: {
  periods: FalloutPeriodPoint[]
  selectedBins: number[]
  title: string
  subtitle?: string
}) {
  const rows = periods.map((p) => {
    const row: Record<string, string | number> = { label: p.label }
    for (const b of selectedBins) {
      row[`rate_${b}`] = p.rates[String(b)] ?? 0
    }
    return row
  })

  if (!rows.length || !selectedBins.length) {
    return (
      <div className="panel panel-pad">
        <h2 className="panel-title">{title}</h2>
        <div className="empty">Select fail bins to chart fallout.</div>
      </div>
    )
  }

  return (
    <div className="panel panel-pad">
      <h2 className="panel-title">{title}</h2>
      <p className="panel-sub">
        {subtitle || 'Selected fail bins as % of period volume (stacked)'}
      </p>
      <div className="probe-chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid
              stroke="rgba(10,37,64,0.08)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7f93' }} />
            <YAxis
              domain={[0, 'auto']}
              tick={{ fontSize: 11, fill: '#6b7f93' }}
              tickFormatter={(v) => `${v}%`}
            />
            <Tooltip content={<SortedRateTooltip />} />
            <Legend />
            {selectedBins.map((b, i) => (
              <Bar
                key={b}
                dataKey={`rate_${b}`}
                name={`Bin ${b}`}
                stackId="a"
                fill={BIN_PALETTE[i % BIN_PALETTE.length]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
