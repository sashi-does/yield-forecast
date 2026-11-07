import { useQuery } from '@tanstack/react-query'
import {
  CalendarRange,
  Check,
  ChevronDown,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router'
import { dashboardApi, fieldsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Avatar } from '@/components/ui/Misc'
import { ConfirmDialog } from '@/components/ui/Modal'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/cn'
import { ROLE_LABEL } from '@/lib/labels'
import { Logo } from './Logo'
import { NAV_SECTIONS } from './nav'
import '@/styles/sidebar.css'

export { Logo } from './Logo'

export function Sidebar({
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  onClose,
  mobile,
}: {
  collapsed?: boolean
  onToggleCollapse?: () => void
  onNavigate?: () => void
  onClose?: () => void
  mobile?: boolean
}) {
  const { user, logout, hasRole } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false)
  const [seasonOpen, setSeasonOpen] = useState(false)
  const [localSeason, setLocalSeason] = useState<number | null>(null)
  const seasonRef = useRef<HTMLDivElement>(null)

  const counts = useQuery({ queryKey: qk.navCounts, queryFn: dashboardApi.counts, refetchInterval: 60_000 })
  const filters = useQuery({ queryKey: qk.fieldFilters, queryFn: fieldsApi.filters, staleTime: 5 * 60_000 })
  const seasonQuery = useQuery({ queryKey: qk.dashboard(null), queryFn: () => dashboardApi.get(), staleTime: 60_000 })

  const urlSeason = searchParams.get('season') ? Number(searchParams.get('season')) : null
  const currentYear = urlSeason ?? localSeason ?? seasonQuery.data?.season_year ?? 2026
  const availableSeasons = filters.data?.seasons?.length ? filters.data.seasons : [2026, 2025, 2024]

  useEffect(() => {
    if (!seasonOpen) return
    const close = (e: MouseEvent) => {
      if (!seasonRef.current?.contains(e.target as Node)) setSeasonOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setSeasonOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [seasonOpen])

  const handleSelectSeason = (yr: number) => {
    setLocalSeason(yr)
    setSeasonOpen(false)
    if (location.pathname === '/' || location.pathname === '/fields') {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.set('season', String(yr))
          return next
        },
        { replace: true },
      )
    } else {
      navigate(`/?season=${yr}`)
    }
    onNavigate?.()
  }

  return (
    <aside className={cn('sidebar-optipulse h-full', (!collapsed || mobile) && 'is-pinned')}>
      {/* 1. Brand Header */}
      <div className="optipulse-brand flex items-center justify-between">
        <NavLink
          to="/"
          onClick={onNavigate}
          aria-label="AgriPulse dashboard"
          className="min-w-0 flex-1 outline-none"
        >
          <Logo compact={false} />
        </NavLink>
        {!mobile && onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className={cn('optipulse-pin-btn', !collapsed && 'is-active')}
            title={!collapsed ? 'Unpin Sidebar (Auto-Expand on Hover)' : 'Pin Sidebar (Keep Expanded)'}
            aria-label="Toggle pin sidebar"
          >
            {!collapsed ? <PanelLeftClose className="size-4.5" /> : <PanelLeftOpen className="size-4.5" />}
          </button>
        )}
        {mobile && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink"
            aria-label="Close navigation"
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      {/* 2. Team Season selector */}
      <div ref={seasonRef} className="optipulse-season-box">
        <button
          type="button"
          onClick={() => setSeasonOpen((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={seasonOpen}
          className={cn(
            'group flex h-9.5 w-full items-center rounded-lg border border-line bg-surface-2 text-left transition-colors hover:border-brand/40 hover:bg-brand-soft',
            seasonOpen && 'border-brand/40 bg-brand-soft',
            'sidebar-optipulse:not(:hover):not(.is-pinned) justify-center px-0',
          )}
        >
          {/* Collapsed Year Pill (e.g. '26) */}
          <div className="optipulse-season-collapsed-pill flex items-center justify-center">
            <span className="tabular text-[12px] font-bold text-brand-ink">
              ’{String(currentYear).slice(-2)}
            </span>
          </div>

          {/* Expanded Full Season Selector */}
          <div className="optipulse-season-expanded-content flex items-center gap-2 px-2 w-full">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-ink group-hover:bg-surface">
              <CalendarRange className="size-3" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[9px] font-medium tracking-wider text-ink-3 uppercase leading-none">Season</span>
              <span className="tabular block text-[12px] font-semibold text-ink leading-tight">{currentYear}</span>
            </span>
            <ChevronDown className={cn('size-3 shrink-0 text-ink-3 transition-transform optipulse-season-chevron', seasonOpen && 'rotate-180')} />
          </div>
        </button>
        {seasonOpen && (
          <div
            role="listbox"
            className="animate-fade-in absolute inset-x-4 top-full z-50 mt-1 rounded-xl border border-line-strong bg-surface p-1.5 shadow-xl"
          >
            {availableSeasons.map((yr) => (
              <button
                key={yr}
                type="button"
                role="option"
                aria-selected={currentYear === yr}
                onClick={() => handleSelectSeason(yr)}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                  currentYear === yr ? 'bg-brand-soft text-brand-ink font-semibold' : 'text-ink-2 hover:bg-surface-3 hover:text-ink',
                )}
              >
                <span>{yr} season</span>
                {currentYear === yr && <Check className="size-3.5 text-brand" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. Original OptiPulse Navigation Items */}
      <nav className="optipulse-nav" aria-label="Main navigation">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label} className="w-full">
            <div className="optipulse-section-title">{section.label}</div>
            <div className="flex flex-col gap-1 w-full">
              {section.items.filter((item) => !item.roles || hasRole(...item.roles)).map((item) => {
                const count = counts.data && item.badge ? item.badge(counts.data) : 0
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onNavigate}
                    data-title={item.label}
                    className={({ isActive }) =>
                      cn('optipulse-nav-item', isActive && 'active')
                    }
                  >
                    <div className="optipulse-nav-icon">
                      <item.icon className="size-4.5 shrink-0" />
                    </div>
                    <span className="optipulse-nav-label">{item.label}</span>
                    {count > 0 && (
                      <>
                        <span className={cn('optipulse-badge', item.badgeTone === 'brand' && 'tone-brand')}>
                          {count}
                        </span>
                        <span className="optipulse-dot-badge" />
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* 4. Bottom Profile & Sign Out */}
      <div className="shrink-0 p-2">
        {/* Collapsed Sign Out Button */}
        <div className="optipulse-profile-collapsed flex items-center justify-center">
          <button
            type="button"
            onClick={() => setConfirmLogoutOpen(true)}
            aria-label="Sign out"
            title="Sign out"
            className="flex size-10 items-center justify-center rounded-xl text-ink-3 transition-colors hover:bg-high-soft hover:text-high"
          >
            <LogOut className="size-4.5" />
          </button>
        </div>

        {/* Expanded Profile Card */}
        <div className="optipulse-profile-expanded flex items-center gap-3 rounded-xl bg-surface-2 p-2.5">
          <Avatar name={user?.full_name} size="sm" className="size-8.5 ring-2 ring-brand/20 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-ink leading-tight">{user?.full_name ?? 'AgriPulse user'}</p>
            <p className="truncate text-[11.5px] text-ink-3 leading-tight">{user?.role ? (ROLE_LABEL[user.role] ?? user.role) : user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmLogoutOpen(true)}
            aria-label="Sign out"
            title="Sign out"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-high-soft hover:text-high"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={async () => {
          setConfirmLogoutOpen(false)
          await logout()
        }}
        title="Sign out of AgriPulse?"
        description="Are you sure you want to sign out of your account? You will need to log back in to access the system."
        confirmLabel="Sign out"
        tone="danger"
      />
    </aside>
  )
}
