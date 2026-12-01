export function SampleBanner({
  kind,
  detail,
}: {
  kind: 'probe' | 'bin-analysis'
  detail?: string
}) {
  const title =
    kind === 'probe'
      ? 'Showing sample probe CSV (Sort Yield)'
      : 'Showing class CSV (Class Yield / Bin Analysis)'
  const body =
    detail ||
    (kind === 'probe'
      ? 'Uses data/probe/wafer-data.csv by default. Lots ending EN/CR are excluded.'
      : 'Uses data/bin-analysis/class-units.csv by default (lotid, enddate, prgnm, curfbin, tiuid). Only lots starting with M are kept (EN/CR still dropped). HW uses tiuid. Program family = FP88/X88 inside TP name.')

  return (
    <div className="sample-banner" role="status">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  )
}
