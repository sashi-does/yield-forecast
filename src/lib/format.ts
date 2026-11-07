import type { ScoreFormat } from '@/types/api'

/** Pipeline scores are 0..1 floats. Display only — never recompute. */
export function formatScore(value: number | null | undefined, format: ScoreFormat = 'percent'): string {
  if (value === null || value === undefined) return '—'
  return format === 'decimal' ? value.toFixed(2) : String(Math.round(value * 100))
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) return '—'
  return `${(value * 100).toFixed(digits)}%`
}

export function formatDelta(value: number | null | undefined, format: ScoreFormat = 'percent'): string {
  if (value === null || value === undefined) return '—'
  const abs = Math.abs(value)
  const shown = format === 'decimal' ? abs.toFixed(2) : String(Math.round(abs * 100))
  const sign = Number(shown) === 0 ? '±' : value > 0 ? '+' : '−'
  return `${sign}${shown}`
}

const dateFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

export function formatDate(iso: string | null | undefined): string {
  return iso ? dateFmt.format(new Date(iso)) : '—'
}

export function formatDateTime(iso: string | null | undefined): string {
  return iso ? dateTimeFmt.format(new Date(iso)) : '—'
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '—'
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000
  const abs = Math.abs(seconds)
  if (abs < 60) return 'just now'
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(seconds / 86400), 'day')
  return formatDate(iso)
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?'
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

export function greeting(date = new Date()): string {
  const h = date.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/** yyyy-mm-dd (from a date input) → ISO start/end of that local day. */
export function dayBoundary(value: string | undefined, end = false): string | undefined {
  if (!value) return undefined
  const d = new Date(`${value}T${end ? '23:59:59.999' : '00:00:00'}`)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}
