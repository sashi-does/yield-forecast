import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import { fieldEvidenceHref } from '@/lib/fieldEvidenceRoutes'
import { resolveFieldEvidence } from '@/lib/demoFieldEvidence'
import { formatPercent } from '@/lib/format'
import { humanize } from '@/lib/labels'
import type { FieldListItem } from '@/types/api'
import { DemoMarker } from './DemoMarker'

const number = (value: number | null | undefined) =>
  value == null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 1 })

export function FieldIntelligenceCell({ field }: { field: FieldListItem }) {
  const returnTo = `/fields/${encodeURIComponent(field.field_code)}`
  const resolved = resolveFieldEvidence({
    season_intelligence: field.season_intelligence,
    season_intelligence_history: field.season_intelligence ? [field.season_intelligence] : [],
    yield_forecast: field.yield_forecast,
    yield_forecast_history: field.yield_forecast ? [field.yield_forecast] : [],
    yield_history: [],
  }, {
    fieldCode: field.field_code,
    seasonYear: field.season_year,
    weekIndex: field.risk?.week_index ?? null,
    cropType: field.crop_type,
    riskLevel: field.risk?.risk_level ?? null,
    riskScore: field.risk?.overall_risk_score ?? null,
    confidenceScore: field.risk?.confidence_score ?? null,
    primaryDriver: field.risk?.primary_driver_label ?? null,
  }, { preferLatestSource: true })
  const deviation = resolved.seasonIntelligence
  const forecast = resolved.yieldForecast
  const deviationWeek = deviation?.week_index ?? field.risk?.week_index ?? null
  const forecastWeek = forecast?.week_index ?? field.risk?.week_index ?? null

  return (
    <div className="min-w-[175px] space-y-1.5">
      <Link
        to={fieldEvidenceHref(field.field_code, 'season-deviation', field.season_year, deviationWeek, returnTo)}
        onClick={(event) => event.stopPropagation()}
        className="group flex items-center justify-between gap-2 rounded-md px-1 py-0.5 hover:bg-brand-soft"
      >
        <span className="min-w-0">
          <span className="block text-[11px] font-medium text-ink-3">Season deviation</span>
          <span className="block max-w-[170px] truncate text-xs font-medium text-ink">
            {deviation
              ? humanize((deviation.deviation_state ?? deviation.state ?? 'Assessment').toLowerCase())
              : 'No assessment'}
            {deviation?.deviation_level ? ` · ${humanize(deviation.deviation_level.toLowerCase())}` : ''}
          </span>
          <span className="block text-[10px] text-ink-3">
            {deviationWeek != null ? `W${deviationWeek}` : 'No week'}
            {field.risk?.week_index != null && deviationWeek !== field.risk.week_index ? ` · risk W${field.risk.week_index}` : ''}
          </span>
        </span>
        {resolved.seasonIntelligenceIsDemo && <DemoMarker />}
        <ArrowUpRight className="size-3.5 shrink-0 text-ink-3 opacity-0 group-hover:opacity-100" />
      </Link>

      <Link
        to={fieldEvidenceHref(field.field_code, 'yield-forecast', field.season_year, forecastWeek, returnTo)}
        onClick={(event) => event.stopPropagation()}
        className="group flex items-center justify-between gap-2 rounded-md px-1 py-0.5 hover:bg-brand-soft"
      >
        <span className="min-w-0">
          <span className="block text-[11px] font-medium text-ink-3">Yield forecast</span>
          <span className="block max-w-[170px] truncate text-xs font-medium text-ink">
            {forecast?.forecast != null ? `${number(forecast.forecast)} bu/ac` : 'No forecast'}
            {forecast?.confidence != null ? ` · ${formatPercent(forecast.confidence)}` : ''}
          </span>
          <span className="block text-[10px] text-ink-3">
            {forecastWeek != null ? `W${forecastWeek}` : 'No week'}
            {field.risk?.week_index != null && forecastWeek !== field.risk.week_index ? ` · risk W${field.risk.week_index}` : ''}
          </span>
        </span>
        {resolved.yieldForecastIsDemo && <DemoMarker />}
        <ArrowUpRight className="size-3.5 shrink-0 text-ink-3 opacity-0 group-hover:opacity-100" />
      </Link>
    </div>
  )
}