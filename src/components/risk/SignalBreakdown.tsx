import { Bug, CloudRain, History, Leaf, Thermometer, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { usePreferences } from '@/context/PreferencesContext'
import { cn } from '@/lib/cn'
import { formatPercent, formatScore } from '@/lib/format'
import { humanize } from '@/lib/labels'
import type { SignalKey, SignalReading } from '@/types/api'
import { TrendIndicator } from './RiskBadges'

export const SIGNAL_ICON: Record<SignalKey, React.ComponentType<{ className?: string }>> = {
  pest: Bug,
  gdd: Thermometer,
  weather_disease: CloudRain,
  ndvi: Leaf,
  historical_deviation: History,
}
export const SIGNAL_LABEL: Record<SignalKey, string> = {
  pest: 'Pest',
  gdd: 'GDD',
  weather_disease: 'Weather / Disease',
  ndvi: 'NDVI Stress',
  historical_deviation: 'Historical Deviation',
}

/** Band colours reuse the risk thresholds the pipeline uses for RISK_LEVEL (display only). */
function band(value: number) {
  return value >= 0.65 ? 'bg-high' : value >= 0.4 ? 'bg-medium' : 'bg-low'
}

export function SignalBreakdown({ signals, detailed = false }: { signals: SignalReading[]; detailed?: boolean }) {
  const { scoreFormat, prefs } = usePreferences()
  if (!signals.length) return <p className="text-sm text-ink-3">No signal data available.</p>
  return (
    <div className="@container divide-y divide-line">
      {signals.map((s) => {
        const Icon = SIGNAL_ICON[s.key]
        return (
          <div key={s.key} className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-lg',
                  s.missing ? 'bg-surface-3 text-ink-3' : 'bg-brand-soft text-brand',
                )}
              >
                <Icon className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-ink">{s.label}</span>
                  {s.missing ? (
                    <Badge tone="medium">
                      <TriangleAlert className="size-3" /> Missing
                    </Badge>
                  ) : (
                    <span className="tabular text-sm font-semibold text-ink">{formatScore(s.value, scoreFormat)}</span>
                  )}
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                  {!s.missing && s.value !== null && (
                    <div
                      className={cn('h-full rounded-full', prefs.show_risk_colors ? band(s.value) : 'bg-ink-3')}
                      style={{ width: `${Math.max(2, s.value * 100)}%` }}
                    />
                  )}
                </div>
              </div>
            </div>
            {detailed && (
              <div className="mt-2 ml-11 grid grid-cols-2 gap-x-4 gap-y-1 text-xs @xl:grid-cols-4">
                <div>
                  <span className="text-ink-3">Contribution </span>
                  <span className="tabular font-medium text-ink">{formatPercent(s.contribution)}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-ink-3">Trend</span>
                  <TrendIndicator trend={s.trend} delta={s.delta} />
                </div>
                <div>
                  <span className="text-ink-3">Data </span>
                  <span className={cn('font-medium', s.missing ? 'text-medium-ink' : 'text-low-ink')}>
                    {s.missing ? 'Unavailable' : 'Available'}
                  </span>
                </div>
                <div className="truncate">
                  <span className="text-ink-3">Quality </span>
                  <span className={cn('font-medium', s.quality_flag ? 'text-medium-ink' : 'text-ink')}>
                    {s.quality_flag ? humanize(s.quality_flag) : 'OK'}
                  </span>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function MissingSignals({ keys, empty = 'All signals reporting' }: { keys: SignalKey[]; empty?: string }) {
  if (!keys.length) return <span className="text-sm text-low-ink">{empty}</span>
  return (
    <div className="flex flex-wrap gap-1.5">
      {keys.map((k) => (
        <Badge key={k} tone="medium">
          {SIGNAL_LABEL[k]}
        </Badge>
      ))}
    </div>
  )
}
