import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { fieldsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { FieldEvidenceDetailHeader } from '@/components/risk/FieldEvidenceDetailHeader'
import { DemoCorner, DemoMarker } from '@/components/risk/DemoMarker'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { KeyValue } from '@/components/ui/Misc'
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States'
import { formatDateTime } from '@/lib/format'
import { resolveFieldEvidence } from '@/lib/demoFieldEvidence'
import { humanize } from '@/lib/labels'
import { evidenceReturnLabel, evidenceReturnTo } from '@/lib/fieldEvidenceRoutes'

export function SeasonDeviationDetailPage() {
  const { fieldCode = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const requestedSeason = Number(params.get('season')) || null
  const requestedWeek = Number(params.get('week')) || null
  const field = useQuery({ queryKey: qk.field(fieldCode, requestedSeason), queryFn: () => fieldsApi.get(fieldCode, requestedSeason) })
  const evidence = useQuery({ queryKey: qk.fieldEvidence(fieldCode, requestedSeason), queryFn: () => fieldsApi.evidence(fieldCode, requestedSeason) })

  const weeks = useMemo(() => {
    if (!field.data || !evidence.data) return []
    return [...new Set([
      ...field.data.history.map((item) => item.week_index),
      ...(evidence.data.season_intelligence_history ?? []).map((item) => item.week_index),
      ...(evidence.data.season_intelligence ? [evidence.data.season_intelligence.week_index] : []),
    ])].sort((left, right) => right - left)
  }, [field.data, evidence.data])

  if (field.isLoading || evidence.isLoading) return <PageLoader label="Loading season deviation…" />
  if (field.error || evidence.error || !field.data || !evidence.data) {
    return <ErrorState error={field.error ?? evidence.error} onRetry={() => { void field.refetch(); void evidence.refetch() }} />
  }

  const selectedSeason = requestedSeason ?? field.data.season_year
  const week = requestedWeek ?? field.data.snapshot?.week_index ?? weeks[0] ?? null
  const resolved = resolveFieldEvidence(evidence.data, {
    fieldCode,
    seasonYear: selectedSeason,
    weekIndex: week,
    cropType: field.data.crop_type,
    riskLevel: field.data.risk?.risk_level ?? null,
    riskScore: field.data.risk?.overall_risk_score ?? null,
    confidenceScore: field.data.risk?.confidence_score ?? null,
    primaryDriver: field.data.risk?.primary_driver_label ?? null,
    historicalYieldBaseline: field.data.profile.historical_yield_baseline,
  })
  const assessment = resolved.seasonIntelligence
  const history = resolved.seasonIntelligenceHistory
  const seasons = [...new Set([field.data.season_year, ...field.data.profile.seasons])].sort((left, right) => right - left)
  const backTo = evidenceReturnTo(params.get('return_to'), fieldCode)

  const updateContext = (season: number, selectedWeek: number | null) => {
    const next = new URLSearchParams(params)
    next.set('season', String(season))
    if (selectedWeek == null) next.delete('week')
    else next.set('week', String(selectedWeek))
    setParams(next)
  }

  return (
    <div className="space-y-6">
      <FieldEvidenceDetailHeader
        field={field.data}
        title="Season deviation"
        description={resolved.seasonIntelligenceIsDemo
          ? 'Local demo estimate derived from this field’s current risk state'
          : 'Weekly season state and deviation signals from the pipeline'}
        season={selectedSeason}
        seasons={seasons}
        week={week}
        weeks={weeks}
        backTo={backTo}
        backLabel={evidenceReturnLabel(params.get('return_to'))}
        demo={resolved.seasonIntelligenceIsDemo}
        onSeasonChange={(season) => updateContext(season, null)}
        onWeekChange={(selectedWeek) => updateContext(selectedSeason, selectedWeek)}
      />

      {assessment ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Deviation state" value={humanize((assessment.deviation_state ?? assessment.state ?? '—').toLowerCase())} />
            <Metric label="Deviation level" value={assessment.deviation_level ? humanize(assessment.deviation_level.toLowerCase()) : '—'} />
            <Metric label="Direction" value={assessment.deviation_direction ? humanize(assessment.deviation_direction.toLowerCase()) : '—'} />
            <Metric label="Confidence" value={assessment.sde_confidence ? humanize(assessment.sde_confidence.toLowerCase()) : '—'} />
          </div>

          <Card className="relative">
            {resolved.seasonIntelligenceIsDemo && <DemoCorner />}
            <CardHeader title="Season assessment" description={`Field ${fieldCode} · ${selectedSeason} season · pipeline week ${assessment.week_index}`} action={assessment.multi_signal_confirmed != null ? <Badge tone={assessment.multi_signal_confirmed ? 'low' : 'neutral'}>{assessment.multi_signal_confirmed ? 'Signals confirmed' : 'Not multi-signal confirmed'}</Badge> : undefined} />
            <CardBody className="space-y-5">
              <KeyValue
                columns={3}
                items={[
                  { label: 'Season day', value: assessment.season_day ?? '—' },
                  { label: 'Season progression', value: assessment.season_progression ? humanize(assessment.season_progression.toLowerCase()) : '—' },
                  { label: 'Primary driver', value: assessment.primary_driver ? humanize(assessment.primary_driver.toLowerCase()) : '—' },
                  { label: 'Vegetation condition', value: assessment.vegetation_condition ? humanize(assessment.vegetation_condition.toLowerCase()) : '—' },
                  { label: 'Pressure condition', value: assessment.pressure_condition ? humanize(assessment.pressure_condition.toLowerCase()) : '—' },
                  { label: 'Evidence level', value: assessment.evidence_level ? humanize(assessment.evidence_level.toLowerCase()) : '—' },
                ]}
              />
              {assessment.state_reason && !isStructuredStateReason(assessment.state_reason) && <p className="border-t border-line pt-4 text-sm leading-relaxed text-ink-2">{assessment.state_reason}</p>}
              <div className="border-t border-line pt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">Signal counts</p>
                <KeyValue
                  columns={3}
                  items={[
                    { label: 'Available', value: assessment.available_signal_count ?? '—' },
                    { label: 'Abnormal', value: assessment.abnormal_signal_count ?? '—' },
                    { label: 'Confirming', value: assessment.signals_confirming_count ?? '—' },
                    { label: 'Missing', value: assessment.missing_signal_count ?? '—' },
                  ]}
                />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Deviation duration and model" />
            <CardBody>
              <KeyValue
                columns={3}
                items={[
                  { label: 'Deviation onset week', value: assessment.deviation_onset_week ?? '—' },
                  { label: 'Deviation duration', value: assessment.deviation_duration_weeks != null ? `${assessment.deviation_duration_weeks} ${assessment.deviation_duration_weeks === 1 ? 'week' : 'weeks'}` : '—' },
                  { label: 'Current condition duration', value: assessment.current_condition_duration_weeks != null ? `${assessment.current_condition_duration_weeks} ${assessment.current_condition_duration_weeks === 1 ? 'week' : 'weeks'}` : '—' },
                  { label: 'Model version', value: assessment.model_version ?? '—' },
                  { label: 'Calculated', value: formatDateTime(assessment.calculated_at) },
                ]}
              />
            </CardBody>
          </Card>
        </>
      ) : (
        <Card>
          <EmptyState title={`No deviation assessment for week ${week ?? '—'}`} description="The pipeline has no season-intelligence result aligned to this field, season, and week." />
        </Card>
      )}

      <Card>
        <CardHeader title="Weekly season history" description="Source-reported results in this field-season; weeks without an assessment are not interpolated." />
        <CardBody>
          {history.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead className="border-b border-line text-xs text-ink-3">
                  <tr>{['Week', 'State', 'Level', 'Direction', 'Confidence', 'Progression', 'Vegetation', 'Pressure'].map((label) => <th key={label} className="py-2 pr-4 font-medium">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {history.map((item) => (
                    <tr key={item.week_index} className={item.week_index === week ? 'bg-brand-soft/50' : undefined}>
                      <td className="py-2.5 pr-4 font-medium text-ink"><span className="inline-flex items-center gap-1.5">W{item.week_index}{resolved.seasonIntelligenceIsDemo && item.week_index === week && <DemoMarker />}</span></td>
                      <td className="py-2.5 pr-4">{humanize((item.deviation_state ?? item.state ?? '—').toLowerCase())}</td>
                      <td className="py-2.5 pr-4">{item.deviation_level ? humanize(item.deviation_level.toLowerCase()) : '—'}</td>
                      <td className="py-2.5 pr-4">{item.deviation_direction ? humanize(item.deviation_direction.toLowerCase()) : '—'}</td>
                      <td className="py-2.5 pr-4">{item.sde_confidence ? humanize(item.sde_confidence.toLowerCase()) : '—'}</td>
                      <td className="py-2.5 pr-4">{item.season_progression ? humanize(item.season_progression.toLowerCase()) : '—'}</td>
                      <td className="py-2.5 pr-4">{item.vegetation_condition ? humanize(item.vegetation_condition.toLowerCase()) : '—'}</td>
                      <td className="py-2.5 pr-4">{item.pressure_condition ? humanize(item.pressure_condition.toLowerCase()) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-5 text-sm text-ink-3">No season-intelligence history is available for this field-season.</p>
          )}
        </CardBody>
      </Card>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardBody className="py-4">
        <p className="text-xs text-ink-3">{label}</p>
        <p className="mt-1 text-lg font-semibold text-ink">{value}</p>
      </CardBody>
    </Card>
  )
}

function isStructuredStateReason(reason: string): boolean {
  return /^\s*[a-z][a-z0-9_ ]*=[^;]+;\s*[a-z][a-z0-9_ ]*=/i.test(reason)
}