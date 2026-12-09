import { Database, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/context/AuthContext'
import { useSnowflakeSync } from '@/hooks/useSnowflakeSync'
import { formatDateTime, timeAgo } from '@/lib/format'

/** Where the data comes from and when it was last pulled; admins can trigger a Snowflake sync. */
export function DataSourceBar() {
  const { hasRole } = useAuth()
  const isAdmin = hasRole('admin')
  const { status, run, running, start } = useSnowflakeSync()

  if (!status.data) return null
  const s = status.data
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-[13px] sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-2 text-ink-2">
        <Database className="size-4 shrink-0 text-ink-3" />
        <span>
          Source: <span className="font-medium text-ink">Snowflake {s.source}</span>
          {' · '}
          {running ? (
            <span className="text-info-ink">sync in progress…</span>
          ) : s.last_success_at ? (
            <span title={formatDateTime(s.last_success_at)}>last synced {timeAgo(s.last_success_at)}</span>
          ) : (
            <span className="text-medium-ink">not synced yet</span>
          )}
          {run?.status === 'failed' && !running && <span className="text-high-ink"> · last attempt failed</span>}
        </span>
      </p>
      {isAdmin && (
        <Button size="sm" icon={RefreshCw} loading={running || start.isPending} onClick={() => start.mutate()}>
          {running ? 'Syncing…' : 'Sync from Snowflake'}
        </Button>
      )}
    </div>
  )
}
