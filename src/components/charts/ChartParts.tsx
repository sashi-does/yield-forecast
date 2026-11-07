import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export const CHART_COLORS = {
  brand: 'var(--brand)',
  accent: 'var(--info)',
  high: 'var(--risk-high)',
  medium: 'var(--risk-medium)',
  low: 'var(--risk-low)',
  grid: 'var(--chart-grid)',
  muted: 'var(--chart-muted)',
  axis: 'var(--ink-3)',
  surface: 'var(--surface)',
}

export const axisProps = {
  tick: { fill: 'var(--ink-3)', fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const

export function ChartTooltip({
  title,
  rows,
}: {
  title: ReactNode
  rows: { label: string; value: ReactNode; color?: string }[]
}) {
  return (
    <div className="min-w-[150px] rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1.5 font-medium text-ink">{title}</p>
      <div className="space-y-1">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-ink-2">
              {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} />}
              {r.label}
            </span>
            <span className="tabular font-medium text-ink">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Legend({ items, className }: { items: { label: string; color: string; dashed?: boolean }[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-4 text-xs text-ink-2', className)}>
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-0.5 w-4 rounded"
            style={{
              background: i.dashed ? `repeating-linear-gradient(90deg, ${i.color} 0 4px, transparent 4px 7px)` : i.color,
            }}
          />
          {i.label}
        </span>
      ))}
    </div>
  )
}
