export type FieldEvidenceKind = 'season-deviation' | 'yield-forecast'

export function fieldEvidenceHref(
  fieldCode: string,
  kind: FieldEvidenceKind,
  season: number,
  week: number | null,
  returnTo: string,
): string {
  const params = new URLSearchParams({ season: String(season), return_to: returnTo })
  if (week != null) params.set('week', String(week))
  return `/fields/${encodeURIComponent(fieldCode)}/${kind}?${params.toString()}`
}

export function evidenceReturnTo(value: string | null, fieldCode: string): string {
  if (value?.startsWith('/') && !value.startsWith('//')) return value
  return `/fields/${encodeURIComponent(fieldCode)}`
}

export function evidenceReturnLabel(value: string | null): string {
  const path = value?.split('?')[0] ?? ''
  if (path.startsWith('/reviews/')) return 'Return to agronomist review'
  if (path.startsWith('/investigations/')) return 'Return to investigation'
  return 'Return to field intelligence'
}