import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type BadgeTone = 'neutral' | 'brand' | 'high' | 'medium' | 'low' | 'info' | 'violet' | 'accent'

const TONES: Record<BadgeTone, { box: string; dot: string }> = {
  neutral: { box: 'bg-neutral-soft text-ink-2 border-line', dot: 'bg-ink-3' },
  brand: { box: 'bg-brand-soft text-brand-ink border-transparent', dot: 'bg-brand' },
  high: { box: 'bg-high-soft text-high-ink border-transparent', dot: 'bg-high' },
  medium: { box: 'bg-medium-soft text-medium-ink border-transparent', dot: 'bg-medium' },
  low: { box: 'bg-low-soft text-low-ink border-transparent', dot: 'bg-low' },
  info: { box: 'bg-info-soft text-info-ink border-transparent', dot: 'bg-info' },
  violet: { box: 'bg-violet-soft text-violet border-transparent', dot: 'bg-violet' },
  accent: { box: 'bg-accent-soft text-accent border-transparent', dot: 'bg-accent' },
}

export function Badge({
  tone = 'neutral',
  dot,
  children,
  className,
  uppercase,
}: {
  tone?: BadgeTone
  dot?: boolean
  children: ReactNode
  className?: string
  uppercase?: boolean
}) {
  const t = TONES[tone]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        uppercase && 'text-[11px] font-semibold tracking-wide uppercase',
        t.box,
        className,
      )}
    >
      {dot && <span className={cn('size-1.5 rounded-full', t.dot)} />}
      {children}
    </span>
  )
}
