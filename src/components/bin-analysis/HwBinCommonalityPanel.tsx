'use client'

type HwBinCommonality = {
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

function heat(rate: number) {
  if (rate <= 0) return 'transparent'
  const t = Math.min(1, rate / 25)
  return `hsla(8, 75%, ${52 - t * 18}%, ${0.15 + t * 0.75})`
}

export function HwBinCommonalityPanel({ data }: { data: HwBinCommonality }) {
  return (
    <div>
      <p className="panel-meta" style={{ marginBottom: 12 }}>
        Rate of each top fail bin within each TIUID (hardware part) · darker = higher share of
        that part&apos;s units
      </p>

      <div className="ba-table-wrap" style={{ maxHeight: 420, marginBottom: 16 }}>
        <table className="ba-table">
          <thead>
            <tr>
              <th>TIUID</th>
              <th>Tested</th>
              <th>Fail %</th>
              {data.topBins.map((b) => (
                <th key={b.bin} title={b.name}>
                  Bin {b.bin}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.hwKey}>
                <td className="mono">{row.hwKey}</td>
                <td className="mono">{row.tested.toLocaleString()}</td>
                <td className="mono">{row.failRate.toFixed(1)}%</td>
                {data.topBins.map((b) => {
                  const cell = row.bins[String(b.bin)]
                  const rate = cell?.rate || 0
                  return (
                    <td
                      key={b.bin}
                      className="mono"
                      style={{ background: heat(rate) }}
                      title={`${cell?.count || 0} units`}
                    >
                      {rate ? `${rate.toFixed(1)}%` : '—'}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="panel-title" style={{ fontSize: '0.95rem', marginBottom: 8 }}>
        Strongest TIUID ↔ bin links
      </h3>
      <div className="ba-table-wrap">
        <table className="ba-table">
          <thead>
            <tr>
              <th>TIUID</th>
              <th>Bin</th>
              <th>Count</th>
              <th>Rate</th>
            </tr>
          </thead>
          <tbody>
            {data.hotAssociations.slice(0, 12).map((a) => (
              <tr key={`${a.hwKey}-${a.bin}`}>
                <td className="mono">{a.hwKey}</td>
                <td>
                  {a.bin} · {a.binName}
                </td>
                <td className="mono">{a.count.toLocaleString()}</td>
                <td className="mono">{a.rate.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
