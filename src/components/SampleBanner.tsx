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
      ? 'Drop your probe CSV into data/probe/ then pick it from the file dropdown and Load. Only lots starting with M are kept.'
      : 'Drop class exports into data/bin-analysis/ (lotid, enddate, prgnm, curfbin, tiuid). Only lots starting with M are kept (EN/CR still dropped). HW uses tiuid. Program family = FP88/X88 inside TP name.')

  return (
    <div className="sample-banner" role="status">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  )
}
