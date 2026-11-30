/** ISO week key: YYYY-Www (week starts Monday). */
export function weekKeyFromDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`)
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

export function monthKeyFromDay(day: string): string {
  return day.slice(0, 7)
}

/**
 * Altera fiscal year starts in November:
 *   Q1 = Nov, Dec, Jan
 *   Q2 = Feb, Mar, Apr
 *   Q3 = May, Jun, Jul
 *   Q4 = Aug, Sep, Oct
 *
 * FY label = calendar year of Jan–Oct in that FY
 * (Nov/Dec belong to the next FY — e.g. Nov 2025 → FY2026-Q1).
 */
export function alteraFiscalFromYearMonth(
  year: number,
  month: number,
): { fiscalYear: number; quarter: number } {
  if (month === 11 || month === 12) {
    return { fiscalYear: year + 1, quarter: 1 }
  }
  if (month === 1) {
    return { fiscalYear: year, quarter: 1 }
  }
  if (month >= 2 && month <= 4) {
    return { fiscalYear: year, quarter: 2 }
  }
  if (month >= 5 && month <= 7) {
    return { fiscalYear: year, quarter: 3 }
  }
  // Aug–Oct
  return { fiscalYear: year, quarter: 4 }
}

export function alteraFiscalFromDay(day: string): { fiscalYear: number; quarter: number } {
  const year = Number(day.slice(0, 4))
  const month = Number(day.slice(5, 7))
  return alteraFiscalFromYearMonth(year, month)
}

/** Fiscal quarter key, e.g. 2026-Q1 for Nov 2025 / Dec 2025 / Jan 2026. */
export function quarterKeyFromDay(day: string): string {
  const { fiscalYear, quarter } = alteraFiscalFromDay(day)
  return `${fiscalYear}-Q${quarter}`
}

export function quarterKeyFromMonthKey(monthKey: string): string {
  const year = Number(monthKey.slice(0, 4))
  const month = Number(monthKey.slice(5, 7))
  const { fiscalYear, quarter } = alteraFiscalFromYearMonth(year, month)
  return `${fiscalYear}-Q${quarter}`
}

/** Calendar months that close an Altera fiscal quarter: Jan, Apr, Jul, Oct. */
export function isAlteraFiscalQuarterEndMonth(month: number): boolean {
  return month === 1 || month === 4 || month === 7 || month === 10
}

/**
 * Interleave month columns with fiscal quarter totals after each Q-ending month
 * (and append the in-progress quarter after the last month if needed).
 */
export function appendFiscalQuarterColumns<T extends { key: string; label: string }>(
  monthly: T[],
  quarterly: T[],
): Array<T & { kind: 'month' | 'quarter' }> {
  const actualColumns: Array<T & { kind: 'month' | 'quarter' }> = []
  for (const m of monthly) {
    actualColumns.push({ ...m, kind: 'month' })
    const monthNum = Number(m.key.slice(5, 7))
    if (isAlteraFiscalQuarterEndMonth(monthNum)) {
      const qKey = quarterKeyFromMonthKey(m.key)
      const q = quarterly.find((x) => x.key === qKey)
      if (q) actualColumns.push({ ...q, kind: 'quarter' })
    }
  }
  if (monthly.length) {
    const last = monthly[monthly.length - 1]
    const monthNum = Number(last.key.slice(5, 7))
    if (!isAlteraFiscalQuarterEndMonth(monthNum)) {
      const qKey = quarterKeyFromMonthKey(last.key)
      const q = quarterly.find((x) => x.key === qKey)
      if (q && !actualColumns.some((c) => c.key === q.key)) {
        actualColumns.push({ ...q, kind: 'quarter' })
      }
    }
  }
  return actualColumns
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

export function formatMonthLabel(key: string): string {
  const [y, m] = key.split('-')
  const month = MONTH_SHORT[Number(m) - 1] || m
  return `${month}'${y.slice(2)}`
}

export function formatWeekLabel(key: string): string {
  // 2026-W47 -> W47'26
  const [y, w] = key.split('-W')
  return `W${w}'${y.slice(2)}`
}

export function formatQuarterLabel(key: string): string {
  // 2026-Q1 -> FQ1'26 (Altera fiscal)
  const [y, q] = key.split('-')
  return `F${q}'${y.slice(2)}`
}
