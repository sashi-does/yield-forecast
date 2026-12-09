import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { DemoMarker } from '@/components/risk/DemoMarker'
import { Select } from '@/components/ui/Form'
import type { FieldDetail } from '@/types/api'

export function FieldEvidenceDetailHeader({
  field,
  title,
  description,
  season,
  seasons,
  week,
  weeks,
  backTo,
  backLabel,
  demo = false,
  onSeasonChange,
  onWeekChange,
}: {
  field: FieldDetail
  title: string
  description: string
  season: number
  seasons: number[]
  week: number | null
  weeks: number[]
  backTo: string
  backLabel: string
  demo?: boolean
  onSeasonChange: (season: number) => void
  onWeekChange: (week: number | null) => void
}) {
  return (
    <div className="space-y-4">
      <Link to={backTo} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink">
        <ArrowLeft className="size-4" /> {backLabel}
      </Link>
      <header className="flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-ink">
            {field.field_code} · {field.crop_type} · {season} season
          </p>
          <div className="mt-1 flex items-center gap-2">
            <h1 className="text-2xl font-semibold text-ink">{title}</h1>
            {demo && <DemoMarker />}
          </div>
          <p className="mt-1 text-sm text-ink-3">
            {description}{week != null ? ` · Pipeline week ${week}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {seasons.length > 1 && (
            <Select
              aria-label="Season"
              className="w-36"
              value={String(season)}
              onChange={(event) => onSeasonChange(Number(event.target.value))}
              options={seasons.map((value) => ({ value: String(value), label: `${value} season` }))}
            />
          )}
          <Select
            aria-label="Pipeline week"
            className="w-36"
            value={week == null ? '' : String(week)}
            onChange={(event) => onWeekChange(event.target.value ? Number(event.target.value) : null)}
            placeholder={weeks.length ? 'Latest week' : 'No weeks'}
            options={weeks.map((value) => ({ value: String(value), label: `Week ${value}` }))}
          />
        </div>
      </header>
    </div>
  )
}