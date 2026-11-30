'use client'

import type { CSSProperties } from 'react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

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

export type E400gEdcPoint = {
  key: string
  label: string
  volume: number
  qty: number
  falloutPct: number
}

/** Qty bars + fallout % line for an E400G EDC tfail code on FP88. */
export function E400gEdcFalloutChart({
  data,
  title,
  subtitle,
  tfailCode,
}: {
  data: E400gEdcPoint[]
  title: string
  subtitle?: string
  /** Shown in default subtitle when provided. */
  tfailCode?: string
}) {
  if (!data.length) {
    return (
      <div className="panel panel-pad">
        <h2 className="panel-title">{title}</h2>
        <div className="empty">No FP88 units in current filters.</div>
      </div>
    )
  }

  const defaultSub = tfailCode
    ? `FP88 only · qty = units with tfail code ${tfailCode} · fallout % = qty ÷ FP88 volume`
    : 'FP88 only · qty + fallout % = qty ÷ FP88 volume'

  return (
    <div className="panel panel-pad">
      <h2 className="panel-title">{title}</h2>
      <p className="panel-sub">{subtitle || defaultSub}</p>
      <div className="probe-chart">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 24, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="rgba(10,37,64,0.08)" strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7f93' }} />
            <YAxis
              yAxisId="qty"
              allowDecimals={false}
              tick={{ fontSize: 11, fill: '#6b7f93' }}
              label={{
                value: 'Qty',
                angle: -90,
                position: 'insideLeft',
                fill: '#6b7f93',
                fontSize: 11,
              }}
            />
            <YAxis
              yAxisId="pct"
              orientation="right"
              domain={[0, 'auto']}
              tick={{ fontSize: 11, fill: '#6b7f93' }}
              tickFormatter={(v) => `${v}%`}
              label={{
                value: 'Fallout %',
                angle: 90,
                position: 'insideRight',
                fill: '#6b7f93',
                fontSize: 11,
              }}
            />
            <Tooltip
              contentStyle={tipStyle()}
              labelStyle={{ color: '#fff' }}
              itemStyle={{ color: '#fff' }}
              formatter={(value, name) => {
                if (name === 'Fallout %' && typeof value === 'number') {
                  return [`${value.toFixed(2)}%`, name]
                }
                if (name === 'Qty' && typeof value === 'number') {
                  return [value.toLocaleString(), name]
                }
                if (name === 'FP88 volume' && typeof value === 'number') {
                  return [value.toLocaleString(), name]
                }
                return [value, name]
              }}
            />
            <Legend />
            <Bar
              yAxisId="qty"
              dataKey="volume"
              name="FP88 volume"
              fill="#94a3b8"
              radius={[4, 4, 0, 0]}
              opacity={0.35}
            />
            <Bar
              yAxisId="qty"
              dataKey="qty"
              name="Qty"
              fill="#c026d3"
              radius={[4, 4, 0, 0]}
            >
              <LabelList
                dataKey="qty"
                position="top"
                offset={6}
                style={{
                  fill: '#9d174d',
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: 'IBM Plex Mono, monospace',
                }}
              />
            </Bar>
            <Line
              yAxisId="pct"
              type="monotone"
              dataKey="falloutPct"
              name="Fallout %"
              stroke="#0f766e"
              strokeWidth={2.5}
              dot={{ r: 4 }}
            >
              <LabelList
                dataKey="falloutPct"
                position="top"
                offset={10}
                formatter={(v) =>
                  v == null || Number.isNaN(Number(v)) ? '' : `${Number(v).toFixed(2)}%`
                }
                style={{
                  fill: '#0f766e',
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: 'IBM Plex Mono, monospace',
                }}
              />
            </Line>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
