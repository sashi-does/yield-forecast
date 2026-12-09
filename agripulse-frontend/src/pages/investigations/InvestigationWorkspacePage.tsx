import { useQuery } from '@tanstack/react-query'
import {
  ClipboardCheck,
  Eye,
  FilePlus2,
  FileSearch,
  Flag,
  Hammer,
  MessageSquarePlus,
  NotebookPen,
  Pencil,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { fieldsApi, investigationsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { usePageContext } from '@/components/layout/PageContext'
import { FieldEvidencePanel } from '@/components/risk/FieldEvidence'
import { FieldEvidenceCards } from '@/components/risk/FieldEvidenceCards'
import { FieldSummaryHeader } from '@/components/risk/FieldSummaryHeader'
import { InvestigationStatusBadge, PriorityBadge, ReviewStatusBadge } from '@/components/risk/RiskBadges'
import { SignalBreakdown } from '@/components/risk/SignalBreakdown'
import { Timeline } from '@/components/risk/Timeline'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { TextBlock } from '@/components/ui/Misc'
import { EmptyState, ErrorState, PageLoader, Spinner } from '@/components/ui/States'
import { usePermissions } from '@/lib/permissions'
import { useWorkflowMutation } from '@/hooks/useWorkflowMutation'
import { cn } from '@/lib/cn'
import { formatDateTime, timeAgo } from '@/lib/format'
import { DECISION_TYPE_LABEL, ENTRY_KIND_LABEL } from '@/lib/labels'
import type { EntryKind, FieldDetail, Investigation, Priority } from '@/types/api'
import { BackLink } from '../fields/FieldDetailPage'
import { InvestigationForm, TextPromptModal, type InvestigationFormValues } from './InvestigationForm'
import { DecisionOutputPanel } from '@/components/risk/DecisionOutputPanel'
import { RiskIntelligencePanel } from '@/components/risk/RiskIntelligencePanel'

type EntryModal = { kind: 'observation' | 'note' | 'action' } | null

const ENTRY_COPY = {
  observation: { title: 'Add observation', label: 'Observation', placeholder: 'What did you observe in the field?' },
  note: { title: 'Add note', label: 'Note', placeholder: 'Context, calls, follow-ups…' },
  action: { title: 'Record action', label: 'Action taken', placeholder: 'e.g. Collected tissue samples for lab analysis' },
}

export function InvestigationWorkspacePage() {
  const can = usePermissions()
  const { fieldCode = '' } = useParams()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  usePageContext(fieldCode)

  const field = useQuery({ queryKey: qk.field(fieldCode), queryFn: () => fieldsApi.get(fieldCode) })
  const timeline = useQuery({ queryKey: qk.fieldTimeline(fieldCode), queryFn: () => fieldsApi.timeline(fieldCode) })
  const history = useQuery({
    queryKey: qk.investigations({ field: fieldCode, page_size: 20 }),
    queryFn: () => investigationsApi.list({ field: fieldCode, page_size: 20 }),
  })
  const requestedId = Number(params.get('id')) || null
  const invId = requestedId ?? field.data?.active_investigation_id ?? null
  const inv = useQuery({ queryKey: qk.investigation(invId ?? 0), queryFn: () => investigationsApi.get(invId!), enabled: !!invId })

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [entry, setEntry] = useState<EntryModal>(null)
  const [escalateOpen, setEscalateOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)

  // Deep link from “New investigation” opens the create form once the field loads.
  useEffect(() => {
    if (params.get('new') && can.fieldOps && field.data && !field.data.active_investigation_id) setFormOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field.data?.field_code])

  const clearNew = () => {
    if (params.get('new')) {
      params.delete('new')
      setParams(params, { replace: true })
    }
  }

  const create = useWorkflowMutation(
    (v: InvestigationFormValues) =>
      investigationsApi.create({
        field_code: fieldCode,
        reason: v.reason.trim(),
        observation: v.observation.trim() || undefined,
        findings: v.findings.trim() || undefined,
        recommended_action: v.recommended_action.trim() || undefined,
        priority: v.priority,
        notes: v.notes.trim() || undefined,
      }),
    {
      success: (i) => `Investigation #${i.id} created`,
      onSuccess: () => {
        setFormOpen(false)
        clearNew()
      },
    },
  )
  const update = useWorkflowMutation(
    (v: InvestigationFormValues) =>
      investigationsApi.update(invId!, {
        reason: v.reason.trim(),
        findings: v.findings.trim(),
        recommended_action: v.recommended_action.trim(),
        notes: v.notes.trim(),
        priority: v.priority,
      }),
    { success: 'Investigation updated', onSuccess: () => setEditing(false) },
  )
  const addEntry = useWorkflowMutation(
    ({ kind, content }: { kind: 'observation' | 'note' | 'action'; content: string }) => investigationsApi.addEntry(invId!, kind, content),
    { success: (_d, v) => `${ENTRY_KIND_LABEL[v.kind]} added`, onSuccess: () => setEntry(null) },
  )
  const escalate = useWorkflowMutation((reason: string) => investigationsApi.escalate(invId!, reason), {
    success: 'Investigation escalated',
    onSuccess: () => setEscalateOpen(false),
  })
  const submit = useWorkflowMutation((notes: string) => investigationsApi.submitForReview(invId!, notes || undefined), {
    success: 'Sent to agronomist review',
    onSuccess: () => setReviewOpen(false),
  })

  if (field.isLoading) return <PageLoader label="Loading investigation…" />
  if (field.error || !field.data) return <ErrorState error={field.error} onRetry={() => field.refetch()} />
  const f = field.data
  const i = inv.data
  const closed = i?.status === 'closed'
  const awaitingReview = i?.status === 'sent_for_review'
  const latestReview = i?.reviews[i.reviews.length - 1]

  return (
    <div className="space-y-6">
      <div>
        <BackLink to="/investigations" label="Investigations" />
        <FieldSummaryHeader
          field={f}
          actions={
            <Button icon={Eye} onClick={() => navigate(`/fields/${f.field_code}`)}>
              Field details
            </Button>
          }
        />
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
          {!invId ? (
            <Card>
              <EmptyState
                icon={FileSearch}
                title="No active investigation"
                description={`Open an investigation to record observations, findings and a recommended action for ${f.field_code}.`}
                action={
                  can.fieldOps ? (
                    <Button variant="primary" icon={FilePlus2} onClick={() => setFormOpen(true)}>
                      Create investigation
                    </Button>
                  ) : (
                    <p className="text-[13px] text-ink-3">Investigations are opened by Field Managers.</p>
                  )
                }
              />
            </Card>
          ) : inv.isLoading ? (
            <Card className="flex justify-center p-10">
              <Spinner />
            </Card>
          ) : inv.error || !i ? (
            <Card>
              <ErrorState error={inv.error} onRetry={() => inv.refetch()} />
            </Card>
          ) : (
            <>
              <Card>
                <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-ink">Investigation #{i.id}</h2>
                      <InvestigationStatusBadge status={i.status} />
                      <PriorityBadge priority={i.priority} />
                    </div>
                    <p className="mt-1 text-[13px] text-ink-3">
                      Opened by {i.created_by ?? 'unknown'} · {formatDateTime(i.created_at)}
                    </p>
                  </div>
                  {!closed && can.fieldOps && (
                    <Button size="sm" icon={Pencil} onClick={() => setEditing(true)}>
                      Edit
                    </Button>
                  )}
                </div>
                <CardBody className="space-y-5 pt-5">
                  <TextBlock label="Investigation reason">{i.reason}</TextBlock>
                  <div className="grid gap-5 md:grid-cols-2">
                    <TextBlock label="Findings" empty="No findings recorded yet">
                      {i.findings}
                    </TextBlock>
                    <div className={cn('rounded-lg p-3', i.recommended_action ? 'bg-brand-soft' : 'bg-surface-2')}>
                      <TextBlock label="Recommended action" empty="Required before review">
                        {i.recommended_action}
                      </TextBlock>
                    </div>
                  </div>
                  <TextBlock label="Notes" empty="No notes">
                    {i.notes}
                  </TextBlock>
                  {latestReview && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-[13px]">
                      <ClipboardCheck className="size-4 text-violet" />
                      <span className="text-ink-2">Agronomist review</span>
                      <ReviewStatusBadge status={latestReview.status} />
                      {latestReview.decision_type && <Badge tone="neutral">{DECISION_TYPE_LABEL[latestReview.decision_type]}</Badge>}
                      <Link to={`/reviews/${latestReview.id}`} className="ml-auto font-medium text-brand-ink hover:underline">
                        Open review
                      </Link>
                    </div>
                  )}
                </CardBody>
                {!closed && (
                  <div className="flex flex-wrap gap-2 border-t border-line px-5 py-3.5">
                    <Button size="sm" icon={MessageSquarePlus} onClick={() => setEntry({ kind: 'observation' })}>
                      Add observation
                    </Button>
                    <Button size="sm" icon={NotebookPen} onClick={() => setEntry({ kind: 'note' })}>
                      Add note
                    </Button>
                    {can.fieldOps && (
                      <Button size="sm" icon={Hammer} onClick={() => setEntry({ kind: 'action' })}>
                        Record action
                      </Button>
                    )}
                    <div className="flex-1" />
                    {!awaitingReview && can.fieldOps && (
                      <>
                        {i.status !== 'escalated' && (
                          <Button size="sm" variant="ghost" icon={Flag} onClick={() => setEscalateOpen(true)} className="text-high-ink">
                            Escalate
                          </Button>
                        )}
                        <Button size="sm" variant="primary" icon={ClipboardCheck} onClick={() => setReviewOpen(true)}>
                          Send to Agronomist Review
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </Card>

              <Card>
                <CardHeader title="Investigation log" description="Observations, notes, actions and status changes" />
                <CardBody>
                  <EntryLog investigation={i} />
                </CardBody>
              </Card>
            </>
          )}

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

          <Card>
            <CardHeader title="Field timeline" description="Risk changes, alerts, previous investigations and decisions" />
            <CardBody>
              {timeline.isLoading ? <Spinner /> : <Timeline events={timeline.data ?? []} />}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <DecisionOutputPanel fieldCode={f.field_code} hideConflicts />
          <RiskIntelligencePanel fieldCode={f.field_code} field={f} />
          <Card>
            <CardHeader title="Risk signal breakdown" description={f.risk ? `Week ${f.risk.week_index} pipeline output` : undefined} />
            <CardBody>
              <SignalBreakdown signals={f.signals} detailed />
            </CardBody>
          </Card>
          <PreviousInvestigations field={f} currentId={invId} items={history.data?.items ?? []} />
        </div>
      </div>

      <InvestigationForm
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          clearNew()
        }}
        fieldCode={f.field_code}
        submitting={create.isPending}
        onSubmit={(v) => create.mutate(v)}
        defaults={{
          reason: f.risk ? `${f.risk.risk_level === 'HIGH' ? 'High' : 'Elevated'} risk driven by ${f.risk.primary_driver_label ?? 'multiple signals'}` : '',
          recommended_action: f.recommended_action ?? '',
          priority: (f.risk?.risk_level === 'HIGH' ? 'high' : 'medium') as Priority,
        }}
      />
      {i && (
        <InvestigationForm open={editing} onClose={() => setEditing(false)} fieldCode={f.field_code} initial={i} submitting={update.isPending} onSubmit={(v) => update.mutate(v)} />
      )}
      {entry && (
        <TextPromptModal
          open
          onClose={() => setEntry(null)}
          title={ENTRY_COPY[entry.kind].title}
          label={ENTRY_COPY[entry.kind].label}
          placeholder={ENTRY_COPY[entry.kind].placeholder}
          submitLabel="Save"
          submitting={addEntry.isPending}
          onSubmit={(content) => addEntry.mutate({ kind: entry.kind, content })}
        />
      )}
      <TextPromptModal
        open={escalateOpen}
        onClose={() => setEscalateOpen(false)}
        title="Escalate investigation"
        description="Raises priority and creates an “Agronomist review required” alert."
        label="Escalation reason"
        submitLabel="Escalate"
        tone="danger"
        submitting={escalate.isPending}
        onSubmit={(r) => escalate.mutate(r)}
      />
      <TextPromptModal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Send to Agronomist Review"
        description={i?.recommended_action ? `Recommendation: “${i.recommended_action}”` : 'Add a recommended action first — the agronomist reviews it.'}
        label="Notes for the agronomist"
        placeholder="Optional context for the reviewer"
        required={false}
        submitLabel="Send for review"
        submitting={submit.isPending}
        onSubmit={(notes) => submit.mutate(notes)}
      />
    </div>
  )
}

const KIND_STYLE: Record<EntryKind, string> = {
  observation: 'bg-info-soft text-info-ink',
  note: 'bg-surface-3 text-ink-2',
  action: 'bg-brand-soft text-brand-ink',
  escalation: 'bg-high-soft text-high-ink',
  status_change: 'bg-surface-3 text-ink-3',
}

function EntryLog({ investigation }: { investigation: Investigation }) {
  const entries = [...investigation.entries].reverse()
  if (!entries.length) return <p className="text-sm text-ink-3">No entries yet.</p>
  return (
    <ul className="space-y-3">
      {entries.map((e) => (
        <li key={e.id} className={cn('flex gap-3', e.kind === 'status_change' && 'opacity-80')}>
          <span className={cn('mt-0.5 h-fit w-[88px] shrink-0 rounded-md px-1.5 py-0.5 text-center text-[11px] font-semibold', KIND_STYLE[e.kind])}>
            {ENTRY_KIND_LABEL[e.kind]}
          </span>
          <div className="min-w-0 flex-1">
            <p className={cn('text-sm leading-relaxed', e.kind === 'status_change' ? 'text-ink-3' : 'text-ink')}>{e.content}</p>
            <p className="mt-0.5 text-xs text-ink-3">
              {e.author_name ?? 'System'} · {timeAgo(e.created_at)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}

function PreviousInvestigations({ field, currentId, items }: { field: FieldDetail; currentId: number | null; items: { id: number; reason: string; status: Investigation['status']; created_at: string }[] }) {
  const others = items.filter((x) => x.id !== currentId)
  return (
    <Card>
      <CardHeader title="Previous investigations" />
      <CardBody>
        {others.length === 0 ? (
          <p className="text-sm text-ink-3">None for {field.field_code}.</p>
        ) : (
          <ul className="-mx-2">
            {others.map((x) => (
              <li key={x.id}>
                <Link to={`/investigations/${field.field_code}?id=${x.id}`} className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-sm text-ink">{x.reason}</p>
                    <p className="text-xs text-ink-3">
                      #{x.id} · {timeAgo(x.created_at)}
                    </p>
                  </div>
                  <InvestigationStatusBadge status={x.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {currentId && field.active_investigation_id && currentId !== field.active_investigation_id && (
          <Link to={`/investigations/${field.field_code}`} className="mt-3 block text-[13px] font-medium text-brand-ink hover:underline">
            Back to active investigation
          </Link>
        )}
      </CardBody>
    </Card>
  )
}
