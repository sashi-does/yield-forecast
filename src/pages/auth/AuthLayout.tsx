import { Activity, ShieldCheck, Sprout } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import logo from '@/assets/logo.png'

const POINTS = [
  { icon: Activity, title: 'Field-level risk, every week', body: 'Pest, GDD, weather/disease, NDVI and historical deviation in one view.' },
  { icon: ShieldCheck, title: 'Confidence you can act on', body: 'Missing signals and data quality are surfaced alongside every score.' },
  { icon: Sprout, title: 'From alert to decision', body: 'Investigate, send to agronomist review and keep a full decision history.' },
]

function AuthLogo() {
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <div className="flex size-9 shrink-0 items-center justify-center bg-transparent">
        <img src={logo} alt="AgriPulse Logo" className="size-8 object-contain" />
      </div>
      <div className="flex flex-col">
        <div className="flex items-center text-[17px] font-bold tracking-tight leading-tight">
          <span className="font-bold text-slate-900 dark:text-white">Agri</span>
          <span className="bg-gradient-to-r from-emerald-600 via-green-500 to-lime-500 bg-clip-text text-transparent font-extrabold dark:from-emerald-400 dark:via-green-400 dark:to-lime-300">
            Pulse
          </span>
        </div>
        <p className="truncate text-[10px] font-medium tracking-tight text-slate-500 dark:text-slate-400 leading-tight">
          Smarter Fields. Brighter Yields.
        </p>
      </div>
    </div>
  )
}

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="grid h-screen w-full overflow-hidden lg:grid-cols-[1fr_1.05fr] bg-canvas text-ink">
      <div className="flex h-full flex-col overflow-y-auto overflow-x-hidden no-scrollbar px-6 py-8 sm:px-12">
        <Link to="/" aria-label="AgriPulse home" className="w-fit shrink-0 transition-opacity hover:opacity-90">
          <AuthLogo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-8">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          <p className="mt-1.5 text-sm text-ink-3">{subtitle}</p>
          <div className="mt-7">{children}</div>
          <div className="mt-6 text-center text-sm text-ink-3">{footer}</div>
        </div>
        <p className="shrink-0 text-xs text-ink-3">© {new Date().getFullYear()} AgriPulse</p>
      </div>
      <div className="relative hidden overflow-hidden border-l border-line bg-surface-2 lg:flex lg:flex-col lg:justify-center lg:px-16">
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, var(--brand-soft), transparent 45%), radial-gradient(circle at 85% 80%, var(--accent-soft), transparent 40%)',
          }}
        />
        <div className="relative max-w-md">
          <p className="text-xs font-semibold tracking-wider text-brand-ink uppercase">Agricultural field intelligence</p>
          <h2 className="mt-3 text-3xl leading-tight font-semibold tracking-tight text-ink">
            See which fields need attention — and why.
          </h2>
          <ul className="mt-10 space-y-6">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-brand shadow-card">
                  <p.icon className="size-[18px]" />
                </div>
                <div>
                  <p className="text-sm font-medium text-ink">{p.title}</p>
                  <p className="mt-0.5 text-sm text-ink-3">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
