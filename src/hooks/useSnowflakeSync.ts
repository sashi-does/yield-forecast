import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { syncApi } from '@/api/endpoints'
import { qk, WORKFLOW_KEYS } from '@/api/queryKeys'
import { useToast } from '@/context/ToastContext'
import { errorMessage } from '@/lib/api-client'

/**
 * Snowflake sync status (polled while a run is in progress) and the admin trigger.
 * Pass `idlePollMs` to also poll between runs, so scheduled syncs are picked up.
 */
export function useSnowflakeSync({ idlePollMs }: { idlePollMs?: number } = {}) {
  const qc = useQueryClient()
  const toast = useToast()
  const status = useQuery({
    queryKey: qk.syncStatus,
    queryFn: syncApi.status,
    refetchInterval: (q) => (q.state.data?.last_run?.status === 'running' ? 4000 : (idlePollMs ?? false)),
  })
  const run = status.data?.last_run
  const running = run?.status === 'running'

  // Diagnostics: what the backend actually loaded for Snowflake (logged when it changes).
  const loggedEnv = useRef('')
  useEffect(() => {
    const s = status.data
    if (!s?.env) return
    const key = JSON.stringify([s.configured, s.env])
    if (key === loggedEnv.current) return
    loggedEnv.current = key
    console.info(`[snowflake-sync] backend reports configured=${s.configured}, source=${s.source}`)
    console.table(s.env)
    if (!s.configured) {
      console.warn('[snowflake-sync] SNOWFLAKE_ACCOUNT, SNOWFLAKE_USER and SNOWFLAKE_PASSWORD must all be set on the backend to sync.')
    }
  }, [status.data])
  useEffect(() => {
    if (status.error) console.error('[snowflake-sync] could not load /sync/status:', status.error)
  }, [status.error])

  // When a running sync finishes, refresh every view and report the outcome.
  const wasRunning = useRef(false)
  useEffect(() => {
    if (wasRunning.current && run && run.status !== 'running') {
      qc.invalidateQueries({ queryKey: qk.syncRuns })
      qc.invalidateQueries({ queryKey: qk.syncSchedule })
      if (run.status === 'success') {
        for (const key of WORKFLOW_KEYS) qc.invalidateQueries({ queryKey: key })
        toast.success('Snowflake sync finished', `${run.stats.fields ?? 0} fields · ${run.stats.snapshots ?? 0} weekly assessments`)
      } else {
        console.error(`[snowflake-sync] run #${run.id} failed:`, run.error)
        toast.error('Snowflake sync failed', run.error ?? undefined)
      }
    }
    wasRunning.current = running
  }, [run, running, qc, toast])

  const start = useMutation({
    mutationFn: syncApi.start,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.syncStatus })
      qc.invalidateQueries({ queryKey: qk.syncRuns })
    },
    onError: (err) => {
      console.error('[snowflake-sync] POST /sync failed:', err)
      toast.error('Could not start sync', errorMessage(err))
    },
  })

  return { status, run, running, start }
}
