import logo from '@/assets/logo.png'
import { cn } from '@/lib/cn'

export function LogoMark({ className }: { className?: string }) {
  return (
    <div className={cn('flex size-9 shrink-0 items-center justify-center bg-transparent', className)}>
      <img src={logo} alt="AgriPulse Logo" className="size-8 object-contain" />
    </div>
  )
}

export function Logo({ compact, tagline = true, className }: { compact?: boolean; tagline?: boolean; className?: string }) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <div className="flex size-9 shrink-0 items-center justify-center bg-transparent">
        <img src={logo} alt="AgriPulse Logo" className="size-8 object-contain" />
      </div>
      {!compact && (
        <div className="optipulse-brand-text min-w-0 leading-none">
          <p className="text-[17px] font-bold tracking-tight">
            <span className="text-ink">Agri</span>
            <span className="bg-gradient-to-r from-emerald-600 via-green-500 to-lime-500 bg-clip-text text-transparent font-extrabold dark:from-emerald-400 dark:via-green-400 dark:to-lime-300">
              Pulse
            </span>
          </p>
          {tagline && (
            <p className="mt-1 truncate text-[10px] font-medium tracking-tight text-slate-500 dark:text-slate-400">
              Smarter Fields. Brighter Yields.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
