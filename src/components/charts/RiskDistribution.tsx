import { usePreferences } from '@/context/PreferencesContext'
import { cn } from '@/lib/cn'
import { RISK_LABEL } from '@/lib/labels'
import type { RiskLevel } from '@/types/api'

const BAR: Record<RiskLevel, string> = { HIGH: 'bg-high', MEDIUM: 'bg-medium', LOW: 'bg-low' }

/** Horizontal share bars — a direct-labelled alternative to a donut. */
export function RiskDistribution({
  items,
  onSelect,
}: {
  items: { risk_level: RiskLevel; count: number }[]
  onSelect?: (level: RiskLevel) => void
}) {
  const { prefs } = usePreferences()
  const total = items.reduce((s, i) => s + i.count, 0) || 1
  return (
    <div className="space-y-3.5">
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {items.map((i) =>
          i.count ? (
            <div
              key={i.risk_level}
              className={prefs.show_risk_colors ? BAR[i.risk_level] : 'bg-ink-3'}
              style={{ width: `${(i.count / total) * 100}%` }}
            />
          ) : null,
        )}
      </div>
      {items.map((i) => (
        <button
          key={i.risk_level}
          onClick={onSelect ? () => onSelect(i.risk_level) : undefined}
          className={cn('flex w-full items-center gap-3 rounded-lg text-left', onSelect && 'group')}
          disabled={!onSelect}
        >
          <span className={cn('size-2.5 rounded-sm', prefs.show_risk_colors ? BAR[i.risk_level] : 'bg-ink-3')} />
          <span className="flex-1 text-sm text-ink-2 group-hover:text-ink">{RISK_LABEL[i.risk_level]} risk</span>
          <span className="tabular text-sm font-semibold text-ink">{i.count}</span>
          <span className="tabular w-10 text-right text-xs text-ink-3">{Math.round((i.count / total) * 100)}%</span>
        </button>
      ))}
    </div>
  )
}
