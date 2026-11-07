import { cn } from '@/lib/cn'

export function DemoMarker({ className }: { className?: string }) {
  return (
    <span
      title="Locally generated demo data; not a pipeline result"
      aria-label="Demo-generated data"
      className={cn('inline-grid size-5 shrink-0 place-items-center rounded-full border border-medium/30 bg-medium-soft text-[10px] font-bold text-medium-ink', className)}
    >
      D
    </span>
  )
}

export function DemoCorner() {
  return <DemoMarker className="absolute top-3 right-3 z-10" />
}
