import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Activity,
  CheckCircle2,
  Clock,
  Database,
  HelpCircle,
  Info,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react'
import { fieldsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ErrorState, Spinner } from '@/components/ui/States'
import { formatDateTime, formatPercent, timeAgo } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { ConfidenceImpactItem, HealthStatus, SlaDayPoint, SourceHealth } from '@/types/api'


function statusBadgeProps(status: HealthStatus): { label: string; tone: BadgeTone; icon: typeof CheckCircle2 } {
  switch (status) {
    case 'HEALTHY':
      return { label: 'Healthy', tone: 'low', icon: CheckCircle2 }
    case 'MISSING':
      return { label: 'Missing Data', tone: 'medium', icon: AlertTriangle }
    case 'INVALID':
      return { label: 'Invalid Values', tone: 'high', icon: XCircle }
    case 'UNAVAILABLE':
      return { label: 'Unavailable', tone: 'high', icon: ShieldAlert }
    case 'STALE':
      return { label: 'Stale (> Threshold)', tone: 'medium', icon: Clock }
    default:
      return { label: status, tone: 'neutral', icon: HelpCircle }
  }
}

export function FieldDataHealthPanel({
  fieldCode,
  season,
}: {
  fieldCode: string
  season?: number | null
}) {
  const queryClient = useQueryClient()

  const healthQuery = useQuery({
    queryKey: qk.fieldDataHealth(fieldCode, season),
    queryFn: () => fieldsApi.dataHealth(fieldCode, season),
    staleTime: 60_000,
  })

  const reEvaluateMutation = useMutation({
    mutationFn: () => fieldsApi.reEvaluateDataHealth(fieldCode, season),
    onSuccess: (data) => {
      queryClient.setQueryData(qk.fieldDataHealth(fieldCode, season), data)
    },
  })

  const h = healthQuery.data

  return (
    <Card>
      <CardHeader
        title="Field Data Health & Telemetry SLA"
        description={
          h
            ? `Enterprise stream verification · ${h.season_year} season · evaluated ${timeAgo(h.evaluated_at)}`
            : 'Data quality and stream validation'
        }
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => reEvaluateMutation.mutate()}
            disabled={reEvaluateMutation.isPending || healthQuery.isLoading}
            className="flex items-center gap-1.5"
          >
            <RefreshCw className={cn('size-3.5', reEvaluateMutation.isPending && 'animate-spin')} />
            <span>{reEvaluateMutation.isPending ? 'Diagnosing...' : 'Re-Evaluate Telemetry'}</span>
          </Button>
        }
      />

      <CardBody className="space-y-6">
        {healthQuery.isLoading ? (
          <Spinner />
        ) : healthQuery.error || !h ? (
          <ErrorState error={healthQuery.error} onRetry={() => healthQuery.refetch()} />
        ) : (
          <>
            {/* Top Metric Cards */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-line bg-surface-2 p-3.5">
                <p className="text-xs font-medium text-ink-3">Overall Health Status</p>
                <div className="mt-1 flex items-center gap-2">
                  {(() => {
                    const { label, tone, icon: Icon } = statusBadgeProps(h.overall_status)
                    return (
                      <Badge tone={tone} className="px-2.5 py-1 text-xs font-semibold">
                        <Icon className="mr-1 size-3.5" />
                        {label}
                      </Badge>
                    )
                  })()}
                </div>
              </div>

              <div className="rounded-xl border border-line bg-surface-2 p-3.5">
                <p className="text-xs font-medium text-ink-3">Quality Score</p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-xl font-bold tracking-tight text-ink">
                    {formatPercent(h.overall_quality_score)}
                  </span>
                  <span className="text-xs text-ink-3">completeness</span>
                </div>
              </div>

              <div className="rounded-xl border border-line bg-surface-2 p-3.5">
                <p className="text-xs font-medium text-ink-3">Confidence Impact</p>
                <div className="mt-1 flex items-center gap-1.5">
                  <span
                    className={cn(
                      'text-sm font-semibold',
                      h.confidence_degraded ? 'text-risk-high-ink dark:text-rose-400' : 'text-risk-low-ink dark:text-emerald-400',
                    )}
                  >
                    {h.confidence_degraded ? 'Degraded (Review Req.)' : 'Normal / High'}
                  </span>
                  {h.adjusted_confidence && (
                    <span className="text-xs text-ink-3">({formatPercent(h.adjusted_confidence)})</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-line bg-surface-2 p-3.5">
                <p className="text-xs font-medium text-ink-3">Telemetry Issues</p>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  {h.missing_data_count > 0 && (
                    <span className="font-semibold text-medium-ink">{h.missing_data_count} Missing</span>
                  )}
                  {h.invalid_data_count > 0 && (
                    <span className="font-semibold text-high-ink">{h.invalid_data_count} Invalid</span>
                  )}
                  {h.stale_data_count > 0 && (
                    <span className="font-semibold text-medium-ink">{h.stale_data_count} Stale</span>
                  )}
                  {h.missing_data_count === 0 && h.invalid_data_count === 0 && h.stale_data_count === 0 && (
                    <span className="font-semibold text-low-ink">0 Active Issues</span>
                  )}
                </div>
              </div>
            </div>

            {/* Core Business Rule Notice Banner */}
            <div className="flex items-start gap-2.5 rounded-lg border border-brand/20 bg-brand-soft p-3 text-xs text-brand-ink">
              <Info className="mt-0.5 size-4 shrink-0" />
              <div>
                <span className="font-semibold">Core Agronomic Rule: </span>
                <span>{h.rule_notice}</span>
              </div>
            </div>

            {/* Telemetry Stream & 30-Day SLA Timeline Matrix */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-3 flex items-center gap-1.5">
                  <Activity className="size-3.5" />
                  <span>Telemetry Sources & 30-Day Availability SLA</span>
                </p>
                <span className="text-[11px] text-ink-3">Updated deterministically from real observations</span>
              </div>

              <div className="overflow-x-auto rounded-xl border border-line bg-surface">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-2 text-xs font-semibold text-ink-3">
                      <th className="py-2.5 px-3.5">Data Stream</th>
                      <th className="py-2.5 px-3.5">Status</th>
                      <th className="py-2.5 px-3.5">Last Observed</th>
                      <th className="py-2.5 px-3.5">30-Day SLA Uptime</th>
                      <th className="py-2.5 px-3.5">Remediation / Root Cause</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {h.sources.map((src: SourceHealth) => {
                      const { label, tone, icon: Icon } = statusBadgeProps(src.status)
                      return (
                        <tr key={src.source_key} className="hover:bg-surface-2/60 transition-colors">
                          <td className="py-3 px-3.5 font-medium text-ink">
                            <div className="flex items-center gap-2">
                              <Database className="size-4 text-ink-3 shrink-0" />
                              <div>
                                <span>{src.source_name}</span>
                                <div className="text-[11px] text-ink-3">
                                  {src.record_count > 0 ? `${src.record_count} records` : '0 records recorded'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            <Badge tone={tone} className="text-xs">
                              <Icon className="mr-1 size-3" />
                              {label}
                            </Badge>
                          </td>
                          <td className="py-3 px-3.5 tabular text-ink-2 whitespace-nowrap">
                            {src.last_updated ? (
                              <span title={formatDateTime(src.last_updated)}>
                                {timeAgo(src.last_updated)}
                              </span>
                            ) : (
                              <span className="text-ink-3">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3.5">
                            {src.sla_timeline && src.sla_timeline.length > 0 ? (
                              <div className="flex items-center gap-0.5">
                                {src.sla_timeline.map((day: SlaDayPoint, idx: number) => (
                                  <div
                                    key={idx}
                                    title={`${day.date}: ${day.is_available ? 'Available' : 'No Data'}`}
                                    className={cn(
                                      'h-4 w-1 rounded-sm transition-opacity',
                                      day.is_available
                                        ? 'bg-emerald-500 dark:bg-emerald-400'
                                        : 'bg-zinc-300 dark:bg-zinc-700',
                                    )}
                                  />
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-ink-3">No SLA history</span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-ink-2 max-w-sm">
                            {src.remediation_advice ? (
                              <div className="flex items-start gap-1.5 text-xs text-ink-2 bg-surface-2/80 p-2 rounded-lg border border-line">
                                <Wrench className="size-3.5 text-brand shrink-0 mt-0.5" />
                                <span>{src.remediation_advice}</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1 text-xs text-risk-low-ink">
                                <Sparkles className="size-3 shrink-0" />
                                <span>Active & telemetry within freshness limits</span>
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Confidence Impact Breakdown */}
            {h.confidence_impact_breakdown && h.confidence_impact_breakdown.length > 0 && (
              <div className="rounded-xl border border-line bg-surface-2/60 p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Sliders className="size-4 text-brand" />
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-ink">
                      Confidence Degradation Audit Breakdown
                    </h4>
                  </div>
                  <div className="text-xs text-ink-2">
                    Base: <span className="font-semibold">{formatPercent(h.base_confidence ?? 0.95)}</span> → Adjusted:{' '}
                    <span className="font-bold text-risk-high-ink">{formatPercent(h.adjusted_confidence ?? 0.85)}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  {h.confidence_impact_breakdown.map((item: ConfidenceImpactItem, idx: number) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between text-xs rounded-lg border border-line bg-surface px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink">{item.source_name}</span>
                        <span className="text-ink-3">— {item.reason}</span>
                      </div>
                      <Badge tone="medium" className="tabular text-xs">
                        -{formatPercent(item.impact_pct)}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  )
}

