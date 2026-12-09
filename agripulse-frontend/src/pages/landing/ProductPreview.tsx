import { AlertTriangle, ClipboardCheck, LayoutGrid, Map as MapIcon, ShieldAlert, ShieldCheck, ShieldHalf } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/cn'

/**
 * Wireframe of the dashboard for the landing page hero. It deliberately carries
 * no numbers or field IDs: real values only ever come from the Snowflake pipeline.
 */
const STATS = [
  { icon: MapIcon, label: 'Fields', tone: 'bg-brand-soft text-brand' },
  { icon: ShieldAlert, label: 'High risk', tone: 'bg-high-soft text-high' },
  { icon: ShieldHalf, label: 'Medium', tone: 'bg-medium-soft text-medium' },
  { icon: ShieldCheck, label: 'Low', tone: 'bg-low-soft text-low' },
]
const ROWS = [
  { level: 'high' as const, width: 'w-16' },
  { level: 'high' as const, width: 'w-12' },
  { level: 'medium' as const, width: 'w-14' },
]
const bar = 'block rounded bg-surface-3'

export function ProductPreview() {
  const W = 420
  const H = 120
  return (
    <div className="relative" aria-label="Product preview" role="img">
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_60px_-20px_rgb(16_40_24/0.25)]">
        <div className="flex items-center gap-1.5 border-b border-line bg-surface-2 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="ml-3 truncate text-[11px] text-ink-3">AgriPulse · Dashboard · 2026 Season</span>
        </div>
        <div className="flex">
          <div className="hidden w-40 shrink-0 space-y-1 border-r border-line p-3 sm:block">
            {[
              { icon: LayoutGrid, label: 'Dashboard', active: true },
              { icon: MapIcon, label: 'Fields' },
              { icon: AlertTriangle, label: 'Alerts' },
              { icon: ClipboardCheck, label: 'Reviews' },
            ].map((n) => (
              <div
                key={n.label}
                className={cn(
                  'flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px]',
                  n.active ? 'bg-brand-soft font-medium text-brand-ink' : 'text-ink-2',
                )}
              >
                <n.icon className="size-3.5" />
                <span className="flex-1">{n.label}</span>
              </div>
            ))}
          </div>
          <div className="min-w-0 flex-1 space-y-3 p-4">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {STATS.map((s) => (
                <div key={s.label} className="flex items-center gap-2 rounded-lg border border-line p-2">
                  <span className={cn('flex size-7 items-center justify-center rounded-md', s.tone)}>
                    <s.icon className="size-3.5" />
                  </span>
                  <div className="leading-tight">
                    <p className="text-[10px] text-ink-3">{s.label}</p>
                    <span className={cn(bar, 'mt-1 h-2.5 w-6')} />
                  </div>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-line p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-medium text-ink">Season risk trend</p>
                <div className="flex gap-3 text-[10px] text-ink-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-0.5 w-3 bg-brand" /> Risk
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-0.5 w-3 bg-ink-3 opacity-50" /> Confidence
                  </span>
                </div>
              </div>
              <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" preserveAspectRatio="none" aria-hidden>
                {[0.25, 0.5, 0.75].map((y) => (
                  <line key={y} x1="0" x2={W} y1={H * y} y2={H * y} stroke="var(--chart-grid)" strokeWidth="1" />
                ))}
              </svg>
            </div>
            <div className="overflow-hidden rounded-lg border border-line">
              {ROWS.map((r, i) => (
                <div key={i} className="flex items-center gap-3 border-b border-line px-3 py-2.5 text-[11px] last:border-0">
                  <span className={cn(bar, 'h-2.5', r.width)} />
                  <span className={cn(bar, 'hidden h-2 w-12 md:block')} />
                  <span className="hidden flex-1 sm:block">
                    <span className={cn(bar, 'h-2 w-24')} />
                  </span>
                  <Badge tone={r.level} dot className="ml-auto text-[10px]">
                    {r.level === 'high' ? 'High' : 'Medium'}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="absolute -bottom-5 -left-4 hidden w-64 rounded-xl border border-line bg-surface p-3 shadow-xl md:block">
        <Badge tone="high" dot uppercase>
          High risk alert
        </Badge>
        <span className={cn(bar, 'mt-2.5 h-2.5 w-28')} />
        <span className={cn(bar, 'mt-1.5 h-2 w-40')} />
      </div>
    </div>
  )
}
