import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { usePreferences } from '@/context/PreferencesContext'
import { formatPercent, formatScore } from '@/lib/format'
import type { FieldListItem } from '@/types/api'
import { FieldStatusBadge, RiskBadge, RiskDelta } from './RiskBadges'

/** Shared header used by Field detail, Investigation, Review and Decision views. */
export function FieldSummaryHeader({ field, actions, extra }: { field: FieldListItem; actions?: ReactNode; extra?: ReactNode }) {
  const { scoreFormat } = usePreferences()
  const r = field.risk
  const stats = [
    { label: 'Overall risk', value: formatScore(r?.overall_risk_score, scoreFormat), sub: <RiskDelta delta={r?.risk_delta} /> },
    { label: 'Confidence', value: formatPercent(r?.confidence_score), sub: r?.data_quality_score != null ? <span className="text-xs text-ink-3">Data quality {formatPercent(r.data_quality_score)}</span> : null },
    { label: 'Primary driver', value: r?.primary_driver_label ?? '—', sub: r ? <span className="text-xs text-ink-3">Week {r.week_index}</span> : null },
  ]
  return (
    <Card className="p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-ink">{field.field_code}</h1>
            <RiskBadge level={r?.risk_level} uppercase />
            {r?.insufficient_data && <Badge tone="neutral">Insufficient data</Badge>}
            <FieldStatusBadge status={field.status} />
          </div>
          <p className="mt-1 text-sm text-ink-3">
            {field.crop_type} · {field.season_year} season
            {field.name && <> · {field.name}</>}
            {field.region && <> · {field.region}</>}
            {field.acreage != null ? <> · {field.acreage} ac</> : field.area_hectares != null && <> · {field.area_hectares} ha</>}
          </p>
          {extra}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="mt-5 grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label}>
            <p className="text-xs text-ink-3">{s.label}</p>
            <p className="tabular mt-0.5 text-lg font-semibold text-ink">{s.value}</p>
            <div className="mt-0.5 h-4">{s.sub}</div>
          </div>
        ))}
      </div>
    </Card>
  )
}
