import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, ClipboardCheck, FileSearch, Gavel, History, Lightbulb } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { fieldsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { FieldHistoryChart } from '@/components/charts/FieldHistoryChart'
import { usePageContext } from '@/components/layout/PageContext'
import { FieldEvidencePanel } from '@/components/risk/FieldEvidence'
import { FieldEvidenceCards } from '@/components/risk/FieldEvidenceCards'
import { FieldDataHealthPanel } from '@/components/risk/FieldDataHealth'
import { FieldSummaryHeader } from '@/components/risk/FieldSummaryHeader'
import { MissingSignals, SignalBreakdown } from '@/components/risk/SignalBreakdown'
import { Timeline } from '@/components/risk/Timeline'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { SegmentedControl, Select } from '@/components/ui/Form'
import { KeyValue } from '@/components/ui/Misc'
import { EmptyState, ErrorState, PageLoader, Spinner } from '@/components/ui/States'
import { ApiError } from '@/lib/api-client'
import { usePermissions } from '@/lib/permissions'
import { formatDate, formatDateTime, formatPercent, timeAgo } from '@/lib/format'
import { humanize } from '@/lib/labels'
import type { FieldDetail } from '@/types/api'

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink">
      <ArrowLeft className="size-3.5" /> {label}
    </Link>
  )
}

export function FieldDetailPage() {
  const can = usePermissions()
  const { fieldCode = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const season = Number(params.get('season')) || null
  const field = useQuery({ queryKey: qk.field(fieldCode, season), queryFn: () => fieldsApi.get(fieldCode, season) })
  const timeline = useQuery({ queryKey: qk.fieldTimeline(fieldCode, season), queryFn: () => fieldsApi.timeline(fieldCode, season) })
  const setSeason = (value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set('season', value)
    else next.delete('season')
    setParams(next, { replace: true })
  }
  const [metric, setMetric] = useState<'both' | 'risk' | 'confidence'>('both')
  usePageContext(fieldCode)

  if (field.isLoading) return <PageLoader label="Loading field…" />
  if (field.error || !field.data) {
    const notFound = field.error instanceof ApiError && field.error.status === 404
    return (
      <div>
        <BackLink to="/fields" label="Fields" />
        <ErrorState title={notFound ? 'Field not found' : 'Could not load field'} error={field.error} onRetry={notFound ? undefined : () => field.refetch()} />
      </div>
    )
  }
  const f = field.data
  const currentSeason = f.profile.seasons[0] ?? f.season_year
  const isPastSeason = f.season_year !== currentSeason

  return (
    <div className="space-y-6">
      <div>
        <BackLink to="/fields" label="Fields" />
        <FieldSummaryHeader
          field={f}
          actions={
            <>
              {f.profile.seasons.length > 1 && (
                <Select
                  aria-label="Season"
                  className="w-36"
                  value={String(f.season_year)}
                  onChange={(e) => setSeason(Number(e.target.value) === currentSeason ? '' : e.target.value)}
                  options={f.profile.seasons.map((y) => ({ value: String(y), label: `${y} season${y === currentSeason ? ' (current)' : ''}` }))}
                />
              )}
              {f.counts.open_alerts > 0 && (
                <Button icon={AlertTriangle} onClick={() => navigate(`/alerts?field=${f.field_code}`)}>
                  {f.counts.open_alerts} open alert{f.counts.open_alerts > 1 ? 's' : ''}
                </Button>
              )}
              {(can.fieldOps || f.active_investigation_id) && (
                <Button variant="primary" icon={FileSearch} onClick={() => navigate(`/investigations/${f.field_code}`)}>
                  {f.active_investigation_id ? 'Open investigation' : 'Investigate'}
                </Button>
              )}
            </>
          }
        />
        {isPastSeason && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-2 px-4 py-2.5 text-[13px] text-ink-2">
            <History className="size-4 text-ink-3" />
            Viewing the {f.season_year} season (archive). Alerts, investigations and decisions shown on the right are for the current season.
            <button type="button" onClick={() => setSeason('')} className="ml-auto font-medium text-brand-ink hover:underline">
              Back to {currentSeason}
            </button>
          </div>
        )}
      </div>

      <FieldEvidenceCards
        fieldCode={f.field_code}
        season={f.season_year}
        weekIndex={f.snapshot?.week_index ?? f.risk?.week_index ?? null}
        returnTo={`${location.pathname}${location.search}`}
        cropType={f.crop_type}
        riskLevel={f.risk?.risk_level ?? null}
        riskScore={f.risk?.overall_risk_score ?? null}
        confidenceScore={f.risk?.confidence_score ?? null}
        primaryDriver={f.risk?.primary_driver_label ?? null}
        historicalYieldBaseline={f.profile.historical_yield_baseline}
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader
              title="Risk & confidence history"
              description={`${f.season_year} season, by pipeline week`}
              action={
                <SegmentedControl
                  value={metric}
                  onChange={setMetric}
                  options={[
                    { value: 'both', label: 'Both' },
                    { value: 'risk', label: 'Risk' },
                    { value: 'confidence', label: 'Confidence' },
                  ]}
                />
              }
            />
            <CardBody>
              {f.history.length ? <FieldHistoryChart history={f.history} metric={metric} /> : <EmptyState title="No history yet" />}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Risk breakdown" description="Signal values from the latest pipeline run, with week-over-week trend" />
            <CardBody>
              <SignalBreakdown signals={f.signals} detailed />
            </CardBody>
          </Card>
          <FieldEvidencePanel
            fieldCode={f.field_code}
            season={f.season_year}
            risk={{
              weekIndex: f.snapshot?.week_index ?? f.risk?.week_index ?? null,
              cropType: f.crop_type,
              riskLevel: f.risk?.risk_level ?? null,
              riskScore: f.risk?.overall_risk_score ?? null,
              confidenceScore: f.risk?.confidence_score ?? null,
              primaryDriver: f.risk?.primary_driver_label ?? null,
              historicalYieldBaseline: f.profile.historical_yield_baseline,
            }}
          />
          <FieldDataHealthPanel fieldCode={f.field_code} season={f.season_year} />
        </div>

        <div className="space-y-6">
          <ProfileCard field={f} currentSeason={currentSeason} />
          <DataQualityCard field={f} />
          <WorkflowCard field={f} archived={isPastSeason} />
          <Card>
            <CardHeader title="Field observations" description="Recorded during investigations" />
            <CardBody>
              {f.observations.length === 0 ? (
                <p className="text-sm text-ink-3">No observations recorded yet.</p>
              ) : (
                <ul className="space-y-3">
                  {f.observations.map((o) => (
                    <li key={o.id} className="rounded-lg bg-surface-2 p-3">
                      <p className="text-sm leading-relaxed text-ink">{o.content}</p>
                      <p className="mt-1.5 text-xs text-ink-3">
                        {o.author_name ?? 'Unknown'} · {timeAgo(o.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title="Activity" description="Risk changes, alerts, investigations and decisions" />
        <CardBody>
          {timeline.isLoading ? <Spinner /> : timeline.error ? <ErrorState error={timeline.error} /> : <Timeline events={timeline.data ?? []} />}
        </CardBody>
      </Card>
    </div>
  )
}

function ProfileCard({ field, currentSeason }: { field: FieldDetail; currentSeason: number }) {
  const p = field.profile
  const s = field.snapshot
  return (
    <Card>
      <CardHeader title="Field profile" description={field.name ?? undefined} />
      <CardBody>
        <KeyValue
          items={[
            { label: 'Location', value: field.region ?? '—' },
            { label: 'Area', value: field.acreage != null ? `${field.acreage} ac (${field.area_hectares ?? '—'} ha)` : '—' },
            { label: 'Variety', value: p.crop_variety ?? field.crop_type },
            { label: 'Soil', value: p.soil_type ?? '—' },
            { label: `Planted (${currentSeason})`, value: formatDate(p.planting_date) },
            { label: `Harvest (${currentSeason})`, value: formatDate(p.harvest_date) },
            { label: 'Winter severity', value: p.winter_severity ?? '—' },
            { label: 'Yield baseline', value: p.historical_yield_baseline != null ? `${p.historical_yield_baseline} bu/acre` : '—' },
            { label: 'Dominant pest', value: s?.dominant_pest ?? '—' },
            { label: 'Dominant disease', value: s?.dominant_disease ?? '—' },
            { label: 'Seasons on record', value: p.seasons.length ? p.seasons.join(', ') : '—' },
          ]}
        />
      </CardBody>
    </Card>
  )
}

function DataQualityCard({ field }: { field: FieldDetail }) {
  const s = field.snapshot
  const flags = Object.entries(s?.data_quality_flags ?? {})
  return (
    <Card>
      <CardHeader
        title="Data quality"
        description={
          s
            ? `${s.period_start ? `Week ${s.week_index}: ${formatDate(s.period_start)} – ${formatDate(s.period_end)} · ` : ''}synced ${formatDateTime(s.ingested_at)}`
            : undefined
        }
      />
      <CardBody className="space-y-4">
        <KeyValue
          items={[
            { label: 'Quality score', value: <span className="tabular font-semibold">{formatPercent(s?.data_quality_score)}</span> },
            { label: 'Confidence', value: <span className="tabular font-semibold">{formatPercent(s?.confidence_score)}</span> },
            {
              label: 'Risk range',
              value:
                s?.risk_lower_bound != null ? (
                  <span className="tabular">
                    {formatPercent(s.risk_lower_bound)} – {formatPercent(s.risk_upper_bound)}
                  </span>
                ) : (
                  '—'
                ),
            },
            { label: 'Model', value: s?.model_version ?? '—' },
          ]}
        />
        {(s?.insufficient_data || s?.is_provisional || s?.conflicting_signals) && (
          <ul className="space-y-1 text-[13px] text-medium-ink">
            {s.insufficient_data && <li>Pipeline marked this week as insufficient data — treat the risk level as indicative.</li>}
            {s.is_provisional && <li>Assessment is provisional (not every signal weight was available).</li>}
            {s.conflicting_signals && <li>Signals disagree with each other this week.</li>}
          </ul>
        )}
        <div>
          <p className="mb-1.5 text-xs text-ink-3">Missing signals</p>
          <MissingSignals keys={s?.missing_signals ?? []} />
        </div>
        {flags.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs text-ink-3">Quality flags</p>
            <ul className="space-y-1 text-sm">
              {flags.map(([k, v]) => (
                <li key={k} className="flex justify-between gap-3">
                  <span className="text-ink-2">{humanize(k)}</span>
                  <span className="text-medium-ink">{humanize(v)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardBody>
    </Card>
  )
}

function WorkflowCard({ field, archived }: { field: FieldDetail; archived: boolean }) {
  const rows = [
    { icon: AlertTriangle, label: 'Open alerts', value: field.counts.open_alerts, to: `/alerts?field=${field.field_code}` },
    { icon: FileSearch, label: 'Active investigations', value: field.counts.open_investigations, to: `/investigations/${field.field_code}` },
    { icon: ClipboardCheck, label: 'Pending reviews', value: field.counts.pending_reviews, to: `/reviews` },
    { icon: Gavel, label: 'Decisions', value: field.counts.decisions, to: `/decisions?field=${field.field_code}` },
  ]
  return (
    <Card>
      <CardHeader title="Workflow" />
      <CardBody className="space-y-4">
        {field.recommended_action && !archived && (
          <div className="flex gap-2.5 rounded-lg bg-brand-soft p-3">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand" />
            <div>
              <p className="text-xs font-medium text-brand-ink">Suggested next step</p>
              <p className="mt-0.5 text-sm text-ink">{field.recommended_action}</p>
            </div>
          </div>
        )}
        <ul className="-mx-2">
          {rows.map((r) => (
            <li key={r.label}>
              <Link to={r.to} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-surface-2">
                <r.icon className="size-4 text-ink-3" />
                <span className="flex-1 text-ink-2">{r.label}</span>
                <span className="tabular font-semibold text-ink">{r.value}</span>
              </Link>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  )
}
