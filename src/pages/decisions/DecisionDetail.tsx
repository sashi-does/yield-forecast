import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, ExternalLink } from 'lucide-react'
import { Link } from 'react-router'
import { decisionsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import {
  ConfidenceValue,
  DecisionStatusBadge,
  DecisionTypeBadge,
  InvestigationStatusBadge,
  RiskBadge,
  RiskScore,
} from '@/components/risk/RiskBadges'
import { MissingSignals, SignalBreakdown } from '@/components/risk/SignalBreakdown'
import { Timeline } from '@/components/risk/Timeline'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Drawer } from '@/components/ui/Modal'
import { KeyValue, TextBlock } from '@/components/ui/Misc'
import { ErrorState, PageLoader } from '@/components/ui/States'
import { usePermissions } from '@/lib/permissions'
import { useWorkflowMutation } from '@/hooks/useWorkflowMutation'
import { formatDate, formatDateTime } from '@/lib/format'
import { ENTRY_KIND_LABEL } from '@/lib/labels'

export function DecisionDrawer({ id, onClose }: { id: number | null; onClose: () => void }) {
  const can = usePermissions()
  const decision = useQuery({ queryKey: qk.decision(id ?? 0), queryFn: () => decisionsApi.get(id!), enabled: !!id })
  const implement = useWorkflowMutation(() => decisionsApi.setStatus(id!, 'implemented'), { success: 'Marked as implemented' })
  const d = decision.data

  return (
    <Drawer
      open={!!id}
      onClose={onClose}
      title={d ? `Decision #${d.id} · ${d.field_code}` : 'Decision'}
      actions={
        can.fieldOps && d?.status === 'active' && (d.decision_type === 'approved' || d.decision_type === 'modified') ? (
          <Button size="sm" icon={CheckCircle2} loading={implement.isPending} onClick={() => implement.mutate(undefined)}>
            Mark implemented
          </Button>
        ) : null
      }
    >
      {decision.isLoading ? (
        <PageLoader />
      ) : decision.error || !d ? (
        <ErrorState error={decision.error} onRetry={() => decision.refetch()} />
      ) : (
        <div className="space-y-5">
          <Card>
            <CardBody className="pt-5">
              <div className="flex flex-wrap items-center gap-2">
                <DecisionTypeBadge type={d.decision_type} />
                <DecisionStatusBadge status={d.status} />
                <span className="text-[13px] text-ink-3">
                  {d.decided_by ?? 'Unknown'} · {formatDateTime(d.decided_at)}
                </span>
              </div>
              <div className="mt-4 grid items-stretch gap-3 sm:grid-cols-[1fr_auto_1fr]">
                <div className="rounded-lg bg-surface-2 p-3">
                  <TextBlock label="Original recommendation">{d.original_recommendation}</TextBlock>
                </div>
                <ArrowRight className="hidden size-4 self-center text-ink-3 sm:block" />
                <div className="rounded-lg bg-brand-soft p-3">
                  <TextBlock label="Final decision" empty="No action">
                    {d.final_recommendation}
                  </TextBlock>
                </div>
              </div>
              {d.source === 'pipeline' && (
                <div className="mt-4 rounded-lg border border-line p-3">
                  <KeyValue
                    columns={3}
                    items={[
                      { label: 'Source', value: 'Field intervention record' },
                      { label: 'Triggered by', value: d.trigger_source ?? '—' },
                      { label: 'Action date', value: formatDate(d.action_date) },
                      { label: 'Agronomist', value: d.agronomist_ref ?? '—' },
                      { label: 'Action', value: d.action_type ?? '—' },
                    ]}
                  />
                  <div className="mt-3">
                    <TextBlock label="Outcome" empty="No outcome recorded">
                      {d.treatment_outcome}
                    </TextBlock>
                  </div>
                </div>
              )}
              <div className="mt-4 space-y-4">
                <TextBlock label="Reason / agronomist comments">{d.reason}</TextBlock>
                <TextBlock label={d.source === 'pipeline' ? 'Override' : 'Review notes'} empty={d.source === 'pipeline' ? 'No override' : 'No notes'}>
                  {d.review_notes ?? d.comments}
                </TextBlock>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Field information"
              action={
                <Link to={`/fields/${d.field_code}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-ink hover:underline">
                  Open field <ExternalLink className="size-3" />
                </Link>
              }
            />
            <CardBody>
              <KeyValue
                columns={3}
                items={[
                  { label: 'Field', value: d.field.field_code },
                  { label: 'Crop', value: d.field.crop_type },
                  { label: 'Season', value: d.field.season_year },
                  { label: 'Current risk', value: <RiskBadge level={d.field.risk?.risk_level} /> },
                  { label: 'Location', value: d.field.region ?? '—' },
                  { label: 'Area', value: d.field.acreage != null ? `${d.field.acreage} ac` : d.field.area_hectares != null ? `${d.field.area_hectares} ha` : '—' },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Risk state at decision" description={d.snapshot ? `Pipeline week ${d.snapshot.week_index} · ${formatDateTime(d.snapshot.observed_at)}` : undefined} />
            <CardBody className="space-y-5">
              <KeyValue
                columns={3}
                items={[
                  { label: 'Overall risk', value: <RiskScore value={d.risk_score} level={d.risk_level} showBar={false} /> },
                  { label: 'Risk level', value: <RiskBadge level={d.risk_level} /> },
                  { label: 'Confidence', value: <ConfidenceValue value={d.confidence_score} /> },
                ]}
              />
              <SignalBreakdown signals={d.signals} />
              <div>
                <p className="mb-1.5 text-xs text-ink-3">Missing signals</p>
                <MissingSignals keys={d.snapshot?.missing_signals ?? []} />
              </div>
            </CardBody>
          </Card>

          {d.investigation && (
            <Card>
              <CardHeader
                title={`Investigation #${d.investigation.id}`}
                description={d.investigation.reason}
                action={<InvestigationStatusBadge status={d.investigation.status} />}
              />
              <CardBody className="space-y-4">
                <TextBlock label="Findings">{d.investigation.findings}</TextBlock>
                <ul className="space-y-2">
                  {d.investigation.entries
                    .filter((e) => e.kind !== 'status_change')
                    .map((e) => (
                      <li key={e.id} className="rounded-lg bg-surface-2 p-2.5 text-[13px]">
                        <span className="font-medium text-ink-2">{ENTRY_KIND_LABEL[e.kind]}: </span>
                        <span className="text-ink">{e.content}</span>
                      </li>
                    ))}
                </ul>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="History" />
            <CardBody>
              <Timeline events={d.timeline} />
            </CardBody>
          </Card>
        </div>
      )}
    </Drawer>
  )
}
