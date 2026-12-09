import { AlertTriangle, ClipboardCheck, FileSearch, Gavel, MessageSquare, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/lib/format'
import type { TimelineEvent } from '@/types/api'
import { RiskBadge } from './RiskBadges'

const META: Record<TimelineEvent['type'], { icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  risk_change: { icon: TrendingUp, cls: 'bg-medium-soft text-medium' },
  alert: { icon: AlertTriangle, cls: 'bg-high-soft text-high' },
  investigation: { icon: FileSearch, cls: 'bg-info-soft text-info' },
  entry: { icon: MessageSquare, cls: 'bg-surface-3 text-ink-2' },
  review: { icon: ClipboardCheck, cls: 'bg-violet-soft text-violet' },
  decision: { icon: Gavel, cls: 'bg-brand-soft text-brand' },
}

export function Timeline({ events, empty = 'No activity yet.' }: { events: TimelineEvent[]; empty?: string }) {
  if (!events.length) return <p className="text-sm text-ink-3">{empty}</p>
  return (
    <ol className="relative">
      {events.map((e, i) => {
        const m = META[e.type]
        return (
          <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
            {i < events.length - 1 && <span className="absolute top-8 bottom-0 left-[15px] w-px bg-line" aria-hidden />}
            <div className={cn('relative z-[1] flex size-8 shrink-0 items-center justify-center rounded-full', m.cls)}>
              <m.icon className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1 pt-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="text-sm font-medium text-ink">{e.title}</p>
                {e.risk_level && <RiskBadge level={e.risk_level} />}
              </div>
              {e.description && <p className="mt-0.5 text-[13px] leading-relaxed text-ink-2">{e.description}</p>}
              <p className="mt-1 text-xs text-ink-3">
                {formatDateTime(e.timestamp)}
                {e.actor && <> · {e.actor}</>}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
