'use client'

type PeriodCol = {
  key: string
  label: string
  kind: 'month' | 'quarter' | 'week'
  wafers: number
  yieldPct: number
  /** Good dies per wafer (pass ÷ wafers). Used when metric="gdpw". */
  gdpw?: number
  avgTtime: number
  tpName?: string
}

function fmtNum(n: number, digits = 1) {
  if (!Number.isFinite(n)) return '—'
  return n.toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })
}

export function ActualSummaryTable({
  title,
  columns,
  showTp = false,
  volumeLabel = 'Wafers',
  hideAvgTt = false,
  metric = 'yield',
}: {
  title: string
  columns: PeriodCol[]
  showTp?: boolean
  /** Row label for volume counts (Wafers for probe, Volume for class). */
  volumeLabel?: string
  hideAvgTt?: boolean
  /** SDS uses gdpw; SDT/SDE/class use yield %. */
  metric?: 'yield' | 'gdpw'
}) {
  if (!columns.length) {
    return (
      <div className="actual-wrap">
        <div className="actual-banner">{title}</div>
        <div className="empty">No period data for current filters.</div>
      </div>
    )
  }

  return (
    <div className="actual-wrap">
      <div className="actual-banner">{title}</div>
      {columns.some((c) => c.kind === 'quarter') ? (
        <p className="panel-meta" style={{ margin: '6px 0 0' }}>
          Quarters use Altera fiscal year (FQ1 = Nov–Jan · FQ2 = Feb–Apr · FQ3 = May–Jul ·
          FQ4 = Aug–Oct)
        </p>
      ) : null}
      <div className="actual-scroll">
        <table className="actual-table">
          <thead>
            <tr>
              <th className="actual-corner" />
              {columns.map((c) => (
                <th
                  key={c.key}
                  className={c.kind === 'quarter' ? 'actual-q' : 'actual-period'}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {showTp && (
              <tr>
                <th className="actual-row-label">TP name</th>
                {columns.map((c) => (
                  <td key={`${c.key}-tp`} className="actual-tp" title={c.tpName || ''}>
                    {c.tpName || '—'}
                  </td>
                ))}
              </tr>
            )}
            {!hideAvgTt && (
              <tr>
                <th className="actual-row-label">Avg TT</th>
                {columns.map((c) => (
                  <td key={`${c.key}-tt`} className="actual-tt">
                    {fmtNum(c.avgTtime, 1)}
                  </td>
                ))}
              </tr>
            )}
            <tr>
              <th className="actual-row-label">
                {metric === 'gdpw' ? 'SDS GDPW' : 'Yield'}
              </th>
              {columns.map((c) => (
                <td key={`${c.key}-y`} className="actual-yield">
                  {metric === 'gdpw'
                    ? fmtNum(c.gdpw ?? (c.wafers ? 0 : NaN), 0)
                    : `${fmtNum(c.yieldPct, 1)}%`}
                </td>
              ))}
            </tr>
            <tr>
              <th className="actual-row-label">{volumeLabel}</th>
              {columns.map((c) => (
                <td key={`${c.key}-w`} className="actual-wafers">
                  {c.wafers.toLocaleString()}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="actual-note">
        {hideAvgTt
          ? 'Yield = pass ÷ units · Volume = class units tested'
          : metric === 'gdpw'
            ? 'SDS GDPW = passing dies (curibin 1) ÷ wafers · Avg TT on good bin only · Pareto: bin 93 hidden'
            : 'Avg TT = mean ttime on good bin (curibin 1) only · Yield: SDT/SDE = pass ÷ (dies − bin 93) · Pareto: bin 93 hidden on SDS/SDT/SDE'}
        {showTp ? ' · TP name = test program (prgnm)' : ''}
      </p>
    </div>
  )
}
