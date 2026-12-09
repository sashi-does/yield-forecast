import type { ComponentType, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { initials } from '@/lib/format'

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  eyebrow?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5">{eyebrow}</div>}
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-[22px]">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-3">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export type Tone = 'brand' | 'high' | 'medium' | 'low' | 'info' | 'violet' | 'accent' | 'neutral'

const ICON_TILE: Record<Tone, string> = {
  brand: 'bg-brand-soft text-brand',
  high: 'bg-high-soft text-high',
  medium: 'bg-medium-soft text-medium',
  low: 'bg-low-soft text-low',
  info: 'bg-info-soft text-info',
  violet: 'bg-violet-soft text-violet',
  accent: 'bg-accent-soft text-accent',
  neutral: 'bg-surface-3 text-ink-2',
}

export function IconTile({ icon: Icon, tone = 'brand', className }: { icon: ComponentType<{ className?: string }>; tone?: Tone; className?: string }) {
  return (
    <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', ICON_TILE[tone], className)}>
      <Icon className="size-[18px]" />
    </div>
  )
}

export function StatCard({
  icon,
  tone = 'brand',
  label,
  value,
  sub,
  onClick,
  loading,
}: {
  icon: ComponentType<{ className?: string }>
  tone?: Tone
  label: string
  value: ReactNode
  sub?: ReactNode
  onClick?: () => void
  loading?: boolean
}) {
  const Comp = onClick ? 'button' : 'div'
  return (
    <Comp
      onClick={onClick}
      className={cn(
        'flex w-full items-start gap-3.5 rounded-xl border border-line bg-surface p-4.5 text-left shadow-card',
        onClick && 'transition-colors hover:border-line-strong hover:bg-surface-2',
      )}
    >
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0">
        <p className="text-[13px] text-ink-3">{label}</p>
        {loading ? (
          <div className="mt-1.5 h-7 w-12 animate-pulse rounded bg-surface-3" />
        ) : (
          <p className="tabular mt-0.5 text-2xl font-semibold tracking-tight text-ink">{value}</p>
        )}
        {sub && <p className="mt-0.5 text-xs text-ink-3">{sub}</p>}
      </div>
    </Comp>
  )
}

export function Avatar({ name, size = 'md', className }: { name: string | null | undefined; size?: 'sm' | 'md'; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-brand font-semibold text-white dark:text-[#07130c]',
        size === 'sm' ? 'size-7 text-[11px]' : 'size-9 text-xs',
        className,
      )}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}

export function KeyValue({ items, columns = 2 }: { items: { label: string; value: ReactNode }[]; columns?: 1 | 2 | 3 }) {
  return (
    <dl
      className={cn(
        'grid gap-x-6 gap-y-3.5',
        columns === 2 && 'sm:grid-cols-2',
        columns === 3 && 'sm:grid-cols-2 lg:grid-cols-3',
      )}
    >
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs text-ink-3">{i.label}</dt>
          <dd className="mt-0.5 text-sm text-ink">{i.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="px-3 pt-4 pb-1.5 text-[11px] font-medium tracking-wide text-ink-3 uppercase">{children}</p>
}

export function TextBlock({ label, children, empty = 'Not provided' }: { label: string; children?: ReactNode; empty?: string }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-ink-3">{label}</p>
      {children ? (
        <p className="text-sm leading-relaxed whitespace-pre-line text-ink">{children}</p>
      ) : (
        <p className="text-sm text-ink-3 italic">{empty}</p>
      )}
    </div>
  )
}
