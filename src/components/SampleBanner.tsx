export function SampleBanner({
  kind,
  detail,
}: {
  kind: 'probe' | 'bin-analysis'
  detail?: string
}) {
  const title =
    kind === 'probe'
      ? 'Showing sample probe CSV'
      : 'Showing class CSV'
  const body =
    detail ||
    (kind === 'probe'
      ? 'Drop your probe CSV into data/probe/ then pick it from the file dropdown and Load.'
      : 'Drop class exports into data/bin-analysis/ (lotid, enddate, prgnm, curibin, tiuid). Lots ending EN/CR are excluded. HW uses tiuid.')

  return (
    <div className="sample-banner" role="status">
      <strong>{title}</strong>
      <span>{body}</span>
    </div>
  )
}
