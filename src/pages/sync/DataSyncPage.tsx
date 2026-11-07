import { useQuery } from '@tanstack/react-query'
import { CalendarClock, Database, RefreshCw } from 'lucide-react'
import { syncApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { KeyValue, PageHeader } from '@/components/ui/Misc'
import { EmptyState } from '@/components/ui/States'
import { useSnowflakeSync } from '@/hooks/useSnowflakeSync'
import { formatDateTime, timeAgo } from '@/lib/format'
import type { SyncRun } from '@/types/api'
import { SyncScheduleCard } from './SyncScheduleCard'

const STATUS: Record<SyncRun['status'], { tone: BadgeTone; label: string }> = {
  running: { tone: 'info', label: 'Running' },
  success: { tone: 'low', label: 'Success' },
  failed: { tone: 'high', label: 'Failed' },
}

const TRIGGER: Record<SyncRun['trigger'], string> = { manual: 'Manual', scheduled: 'Schedule', cli: 'Command line' }

function duration(run: SyncRun): string {
  if (!run.finished_at) return '—'
  const secs = Math.max(0, Math.round((Date.parse(run.finished_at) - Date.parse(run.started_at)) / 1000))
  return secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${secs % 60}s`
}

const STAT_LABELS: [key: string, label: string][] = [
  ['fields', 'fields'],
  ['snapshots', 'weekly assessments'],
  ['alerts_raised', 'alerts raised'],
  ['decisions_created', 'decisions added'],
  ['decisions_updated', 'decisions updated'],
]

function statsSummary(stats: SyncRun['stats']): string {
  const parts = STAT_LABELS.filter(([k]) => typeof stats[k] === 'number' && (stats[k] > 0 || k === 'fields')).map(
    ([k, label]) => `${stats[k]} ${label}`,
  )
  return parts.length ? parts.join(' · ') : '—'
}

/** Snowflake connector errors run to several lines; the first sentence is the useful part. */
function shortError(error: string | null): string {
  if (!error) return 'Unknown error'
  const first = error.split('\n')[0]
  const cut = first.search(/,\s*HTTPSConnectionPool|\s*\(Caused by/)
  return (cut > 0 ? first.slice(0, cut) : first).trim()
}

/** Admin page to pull the latest pipeline outputs from Snowflake on demand and review past runs. */
export function DataSyncPage() {
  const { status, run, running, start } = useSnowflakeSync({ idlePollMs: 60_000 })
  const runs = useQuery({
    queryKey: qk.syncRuns,
    queryFn: () => syncApi.runs(20),
    refetchInterval: running ? 4000 : 60_000,
  })
  const s = status.data
  const missing = s?.env ? Object.entries(s.env).filter(([, v]) => v === 'NOT SET').map(([k]) => k) : []

  const columns: Column<SyncRun>[] = [
    { key: 'status', header: 'Status', cell: (r) => <Badge tone={STATUS[r.status].tone} dot>{STATUS[r.status].label}</Badge> },
    {
      key: 'started',
      header: 'Started',
      cell: (r) => <span title={formatDateTime(r.started_at)}>{timeAgo(r.started_at)}</span>,
    },
    { key: 'duration', header: 'Duration', hideBelow: 'sm', cell: (r) => <span className="tabular text-ink-3">{duration(r)}</span> },
    {
      key: 'by',
      header: 'Triggered by',
      hideBelow: 'md',
      cell: (r) => (
        <span className="flex items-center gap-1.5 text-ink-3">
          {r.trigger === 'scheduled' && <CalendarClock className="size-3.5" />}
          {TRIGGER[r.trigger] ?? r.trigger}
          {r.trigger === 'manual' && r.triggered_by ? ` · ${r.triggered_by}` : ''}
        </span>
      ),
    },
    {
      key: 'result',
      header: 'Result',
      wrap: true,
      cell: (r) =>
        r.status === 'failed' ? (
          <span className="line-clamp-2 max-w-xl text-[13px] text-high-ink" title={r.error ?? undefined}>
            {shortError(r.error)}
          </span>
        ) : (
          <span className="text-[13px] text-ink-3">{r.status === 'running' ? 'In progress…' : statsSummary(r.stats)}</span>
        ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data Sync"
        description="Pull the latest pipeline outputs from Snowflake into AgriPulse on demand or on a schedule."
        actions={
          <Button
            variant="primary"
            icon={RefreshCw}
            loading={running || start.isPending}
            onClick={() => start.mutate()}
          >
            {running ? 'Syncing…' : 'Sync now'}
          </Button>
        }
      />
      <Card>
        <CardHeader
          title="Snowflake source"
          description={
            s && !s.configured
              ? `Snowflake credentials are not configured on the server${missing.length ? ` — missing: ${missing.join(', ')}` : ''}.`
              : undefined
          }
        />
        <CardBody>
          <KeyValue
            columns={3}
            items={[
              {
                label: 'Source',
                value: (
                  <span className="flex items-center gap-1.5">
                    <Database className="size-3.5 text-ink-3" />
                    {s?.source ?? '—'}
                  </span>
                ),
              },
              {
                label: 'Last successful sync',
                value: s?.last_success_at ? <span title={formatDateTime(s.last_success_at)}>{timeAgo(s.last_success_at)}</span> : 'Never',
              },
              {
                label: 'Latest run',
                value: run ? <Badge tone={STATUS[run.status].tone} dot>{STATUS[run.status].label}</Badge> : 'No runs yet',
              },
            ]}
          />
        </CardBody>
      </Card>
      <SyncScheduleCard configured={!!s?.configured} />
      <Card className="overflow-hidden">
        <CardHeader title="Sync history" description="The 20 most recent runs." />
        <DataTable
          columns={columns}
          rows={runs.data}
          rowKey={(r) => r.id}
          loading={runs.isLoading}
          error={runs.error}
          onRetry={() => runs.refetch()}
          skeletonRows={4}
          empty={<EmptyState icon={RefreshCw} title="No syncs yet" description="Run your first sync to load pipeline data from Snowflake." />}
        />
      </Card>
    </div>
  )
}
