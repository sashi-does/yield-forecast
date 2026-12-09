import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { syncApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { FormField, Input, Select, Toggle } from '@/components/ui/Form'
import { ErrorState, Skeleton } from '@/components/ui/States'
import { useToast } from '@/context/ToastContext'
import { errorMessage } from '@/lib/api-client'
import { formatDateTime, timeAgo } from '@/lib/format'
import type { SyncSchedule } from '@/types/api'

export function intervalLabel(hours: number): string {
  if (hours === 1) return 'Every hour'
  if (hours === 24) return 'Every day'
  if (hours === 168) return 'Every week'
  return hours % 24 === 0 ? `Every ${hours / 24} days` : `Every ${hours} hours`
}

/** ISO timestamp -> value for <input type="datetime-local"> in the viewer's timezone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

interface Draft {
  enabled: boolean
  interval: number
  firstRun: string
}

const fromSchedule = (s: SyncSchedule): Draft => ({ enabled: s.enabled, interval: s.interval_hours, firstRun: toLocalInput(s.next_run_at) })

/** Admin control for the recurring Snowflake sync run by the backend scheduler. */
export function SyncScheduleCard({ configured }: { configured: boolean }) {
  const qc = useQueryClient()
  const toast = useToast()
  // Scheduled runs happen server-side; poll so "next run" and history stay current.
  const schedule = useQuery({ queryKey: qk.syncSchedule, queryFn: syncApi.schedule, refetchInterval: 60_000 })
  const [draft, setDraft] = useState<Draft | null>(null)
  useEffect(() => {
    if (schedule.data) setDraft(fromSchedule(schedule.data))
  }, [schedule.data])

  const save = useMutation({
    mutationFn: (d: Draft) =>
      syncApi.updateSchedule({
        enabled: d.enabled,
        interval_hours: d.interval,
        next_run_at: d.enabled && d.firstRun ? new Date(d.firstRun).toISOString() : null,
      }),
    onSuccess: (s) => {
      qc.setQueryData(qk.syncSchedule, s)
      toast.success(
        s.enabled ? 'Sync schedule saved' : 'Scheduled sync turned off',
        s.enabled && s.next_run_at ? `${intervalLabel(s.interval_hours)} · next run ${formatDateTime(s.next_run_at)}` : undefined,
      )
    },
    onError: (err) => toast.error('Could not save schedule', errorMessage(err)),
  })

  const s = schedule.data
  const dirty = !!s && !!draft && JSON.stringify(draft) !== JSON.stringify(fromSchedule(s))

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <CalendarClock className="size-4 text-brand" />
            Scheduled sync
          </span>
        }
        description={
          s?.enabled && s.next_run_at
            ? `${intervalLabel(s.interval_hours)} · next run ${formatDateTime(s.next_run_at)}`
            : 'Automatically pull the latest pipeline outputs from Snowflake on a fixed interval.'
        }
      />
      <CardBody className="space-y-4">
        {schedule.isError && !s ? (
          <ErrorState error={schedule.error} onRetry={() => schedule.refetch()} title="Could not load the schedule" />
        ) : !s || !draft ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <>
            <Toggle
              label="Sync automatically"
              description={configured ? 'Runs in the background; you can still sync manually any time.' : 'Snowflake credentials are not configured on the server.'}
              checked={draft.enabled}
              disabled={save.isPending}
              onChange={(enabled) => setDraft({ ...draft, enabled })}
            />
            {draft.enabled && (
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Frequency" htmlFor="sync-interval">
                  <Select
                    id="sync-interval"
                    value={String(draft.interval)}
                    onChange={(e) => setDraft({ ...draft, interval: Number(e.target.value) })}
                    options={s.interval_options.map((h) => ({ value: String(h), label: intervalLabel(h) }))}
                  />
                </FormField>
                <FormField label="Next run" htmlFor="sync-first-run" hint="Your local time. Leave empty to start one interval from now.">
                  <Input
                    id="sync-first-run"
                    type="datetime-local"
                    value={draft.firstRun}
                    onChange={(e) => setDraft({ ...draft, firstRun: e.target.value })}
                  />
                </FormField>
              </div>
            )}
            <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-ink-3">
                {s.updated_by && s.updated_at ? `Last changed by ${s.updated_by} ${timeAgo(s.updated_at)}` : 'Not configured yet'}
              </p>
              <div className="flex gap-2">
                {dirty && (
                  <Button variant="ghost" size="sm" onClick={() => setDraft(fromSchedule(s))} disabled={save.isPending}>
                    Cancel
                  </Button>
                )}
                <Button variant="primary" size="sm" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate(draft)}>
                  Save schedule
                </Button>
              </div>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  )
}
