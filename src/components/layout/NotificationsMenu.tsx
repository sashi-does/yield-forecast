import { useQuery } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { useNavigate } from 'react-router'
import { alertsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { PriorityBadge } from '@/components/risk/RiskBadges'
import { Popover } from '@/components/ui/Menu'
import { Spinner } from '@/components/ui/States'
import { usePreferences } from '@/context/PreferencesContext'
import { timeAgo } from '@/lib/format'
import { ALERT_TYPE_LABEL } from '@/lib/labels'

export function NotificationsMenu() {
  const navigate = useNavigate()
  const { prefs } = usePreferences()
  const query = { status: 'new', sort_by: 'created', sort_dir: 'desc', page_size: 6 }
  const alerts = useQuery({ queryKey: qk.alerts(query), queryFn: () => alertsApi.list(query), refetchInterval: 60_000 })
  const items = (alerts.data?.items ?? []).filter(
    (a) => prefs.notify_high_risk || !['high_risk', 'increasing_risk'].includes(a.alert_type),
  )
  const count = alerts.data?.total ?? 0

  return (
    <Popover
      align="right"
      placement="bottom"
      className="w-[min(360px,calc(100vw-2rem))] overflow-hidden border border-slate-200 dark:border-white/15 bg-white dark:bg-[#071712] text-slate-800 dark:text-white shadow-2xl rounded-xl z-50"
      trigger={({ toggle }) => (
        <button
          onClick={toggle}
          className="relative rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors"
          aria-label={`Notifications${count ? ` (${count} new)` : ''}`}
          title="Notifications"
        >
          <Bell className="size-[18px]" />
          {count > 0 && (
            <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-[#f43f5e] ring-2 ring-white dark:ring-[#071712] shadow-[0_0_10px_rgba(244,63,94,0.9)]" />
          )}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 px-4 py-3 bg-slate-50/50 dark:bg-white/5">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</p>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{count} new alerts</span>
          </div>
          <div className="scrollbar-thin max-h-[360px] overflow-y-auto p-1.5 space-y-1">
            {alerts.isLoading ? (
              <div className="flex justify-center p-6">
                <Spinner className="size-5 text-emerald-500" />
              </div>
            ) : items.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">You're all caught up.</p>
            ) : (
              items.map((a) => (
                <button
                  key={a.id}
                  onClick={() => {
                    close()
                    navigate(`/fields/${a.field_code}`)
                  }}
                  className="flex w-full flex-col gap-1 rounded-lg px-3 py-2.5 text-left hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-emerald-400">
                      {a.field_code} <span className="font-normal text-slate-500 dark:text-slate-400">· {ALERT_TYPE_LABEL[a.alert_type]}</span>
                    </span>
                    <PriorityBadge priority={a.priority} />
                  </div>
                  <span className="line-clamp-1 text-xs text-slate-600 dark:text-slate-300">{a.reason}</span>
                  <span className="text-[11px] text-slate-400">{timeAgo(a.created_at)}</span>
                </button>
              ))
            )}
          </div>
          <div className="border-t border-slate-100 dark:border-white/10 p-2 bg-slate-50/50 dark:bg-white/5">
            <button
              onClick={() => {
                close()
                navigate('/alerts?status=new')
              }}
              className="w-full rounded-lg py-1.5 text-center text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors"
            >
              View all alerts →
            </button>
          </div>
        </div>
      )}
    </Popover>
  )
}
