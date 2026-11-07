import { useQuery } from '@tanstack/react-query'
import { FileSearch, Gavel, Lock } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { reviewsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { usePageContext } from '@/components/layout/PageContext'
import { FieldSummaryHeader } from '@/components/risk/FieldSummaryHeader'
import { FieldEvidenceCards } from '@/components/risk/FieldEvidenceCards'
import {
  ConfidenceValue,
  DecisionStatusBadge,
  DecisionTypeBadge,
  PriorityBadge,
  ReviewStatusBadge,
  RiskBadge,
  RiskScore,
} from '@/components/risk/RiskBadges'
import { MissingSignals, SignalBreakdown } from '@/components/risk/SignalBreakdown'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { KeyValue, TextBlock } from '@/components/ui/Misc'
import { ErrorState, PageLoader } from '@/components/ui/States'
import { useAuth } from '@/context/AuthContext'
import { useWorkflowMutation } from '@/hooks/useWorkflowMutation'
import { formatDateTime, timeAgo } from '@/lib/format'
import { DECISION_TYPE_LABEL, ENTRY_KIND_LABEL } from '@/lib/labels'
import type { ReviewDecisionPayload } from '@/types/api'
import { BackLink } from '../fields/FieldDetailPage'
import { ReviewDecisionPanel } from './ReviewDecisionPanel'
import { ReviewSuggestionCard, SuggestionOutcome, useReviewSuggestion } from './ReviewSuggestionCard'
import { DecisionOutputPanel } from '@/components/risk/DecisionOutputPanel'

export function ReviewDetailPage() {
  const id = Number(useParams().reviewId)
  const location = useLocation()
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const review = useQuery({ queryKey: qk.review(id), queryFn: () => reviewsApi.get(id), enabled: Number.isFinite(id) })
  const suggestion = useReviewSuggestion(id)
  usePageContext(review.data ? `${review.data.field_code} · Review #${id}` : null)

  const start = useWorkflowMutation(() => reviewsApi.start(id), { success: 'Review started' })
  const decide = useWorkflowMutation((p: ReviewDecisionPayload) => reviewsApi.decide(id, p), {
    success: (r) => `Decision recorded: ${r.decision ? DECISION_TYPE_LABEL[r.decision.decision_type] : ''}`,
  })

  if (review.isLoading) return <PageLoader label="Loading review…" />
  if (review.error || !review.data) return <ErrorState error={review.error} onRetry={() => review.refetch()} />
  const r = review.data
  const inv = r.investigation
  const canDecide = hasRole('agronomist', 'admin')
  const observations = inv.entries.filter((e) => e.kind !== 'status_change')

  return (
    <div className="space-y-6">
      <div>
        <BackLink to="/reviews" label="Agronomist Review" />
        <FieldSummaryHeader
          field={r.field}
          extra={
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-3">
              <ReviewStatusBadge status={r.status} />
              <PriorityBadge priority={r.priority} />
              <span>
                Submitted by {r.submitted_by ?? 'unknown'} · {formatDateTime(r.submitted_at)}
              </span>
            </div>
          }
          actions={
            <Button icon={FileSearch} onClick={() => navigate(`/investigations/${r.field_code}?id=${inv.id}`)}>
              Investigation #{inv.id}
            </Button>
          }
        />
      </div>

      <FieldEvidenceCards
        fieldCode={r.field_code}
        season={r.snapshot?.season_year ?? r.field.season_year}
        weekIndex={r.snapshot?.week_index ?? r.field.risk?.week_index ?? null}
        returnTo={`${location.pathname}${location.search}`}
        cropType={r.crop_type}
        riskLevel={r.risk_level}
        riskScore={r.risk_score}
        confidenceScore={r.confidence_score}
        primaryDriver={r.primary_driver_label}
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Investigation" description={inv.reason} />
            <CardBody className="space-y-5">
              {r.submission_notes && (
                <div className="rounded-lg border border-line bg-surface-2 p-3">
                  <TextBlock label="Submission notes">{r.submission_notes}</TextBlock>
                </div>
              )}
              <div className="grid gap-5 md:grid-cols-2">
                <TextBlock label="Findings">{inv.findings}</TextBlock>
                <div className="rounded-lg bg-brand-soft p-3">
                  <TextBlock label="Existing recommendation">{inv.recommended_action}</TextBlock>
                </div>
              </div>
              <TextBlock label="Notes" empty="No notes">
                {inv.notes}
              </TextBlock>
              <div>
                <p className="mb-2 text-xs font-medium text-ink-3">Observations & actions</p>
                {observations.length === 0 ? (
                  <p className="text-sm text-ink-3">None recorded.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {observations.map((e) => (
                      <li key={e.id} className="rounded-lg bg-surface-2 p-3">
                        <p className="text-sm text-ink">{e.content}</p>
                        <p className="mt-1 text-xs text-ink-3">
                          {ENTRY_KIND_LABEL[e.kind]} · {e.author_name ?? 'Unknown'} · {timeAgo(e.created_at)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardBody>
          </Card>

          {r.status === 'completed' && r.decision ? (
            <Card>
              <CardHeader title="Decision" action={<DecisionStatusBadge status={r.decision.status} />} />
              <CardBody className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <DecisionTypeBadge type={r.decision.decision_type} />
                  <span className="text-[13px] text-ink-3">
                    by {r.decision.decided_by ?? 'unknown'} · {formatDateTime(r.decision.decided_at)}
                  </span>
                </div>
                <SuggestionOutcome suggested={r.decision.suggested_action} decided={r.decision.decision_type} />
                <TextBlock label="Final recommendation" empty="No action recommended">
                  {r.decision.final_recommendation}
                </TextBlock>
                <TextBlock label="Agronomist comments">{r.comments}</TextBlock>
                <TextBlock label="Review notes" empty="No notes">
                  {r.review_notes}
                </TextBlock>
                <Link to={`/decisions/${r.decision.id}`} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand-ink hover:underline">
                  <Gavel className="size-3.5" /> View in Decision History
                </Link>
              </CardBody>
            </Card>
          ) : (
            <>
              <ReviewSuggestionCard reviewId={r.id} />
              {canDecide ? (
                <ReviewDecisionPanel
                  key={r.id}
                  review={r}
                  onStart={() => start.mutate(undefined)}
                  starting={start.isPending}
                  onDecide={(p) => decide.mutate(p)}
                  deciding={decide.isPending}
                  suggested={suggestion.data?.action}
                />
              ) : (
                <Card className="flex items-center gap-3 p-5">
                  <Lock className="size-4 text-ink-3" />
                  <p className="text-sm text-ink-2">Only agronomists and admins can record review decisions.</p>
                </Card>
              )}
            </>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Risk summary" description={`Pipeline output at submission · week ${r.snapshot?.week_index ?? '—'}`} />
            <CardBody>
              <KeyValue
                columns={3}
                items={[
                  { label: 'Overall risk', value: <RiskScore value={r.risk_score} level={r.risk_level} showBar={false} /> },
                  { label: 'Risk level', value: <RiskBadge level={r.risk_level} /> },
                  { label: 'Confidence', value: <ConfidenceValue value={r.confidence_score} /> },
                ]}
              />
            </CardBody>
          </Card>
          <DecisionOutputPanel fieldCode={r.field_code} snapshotId={r.snapshot?.id} />
          <Card>
            <CardHeader title="Signal breakdown" />
            <CardBody>
              <SignalBreakdown signals={r.signals} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Data quality" />
            <CardBody className="space-y-3">
              <KeyValue
                items={[
                  { label: 'Quality score', value: r.snapshot?.data_quality_score != null ? `${Math.round(r.snapshot.data_quality_score * 100)}%` : '—' },
                  { label: 'Pipeline week', value: r.snapshot?.week_index ?? '—' },
                ]}
              />
              <div>
                <p className="mb-1.5 text-xs text-ink-3">Missing signals</p>
                <MissingSignals keys={r.snapshot?.missing_signals ?? []} />
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Previous decisions" description={`For ${r.field_code}`} />
            <CardBody>
              {r.previous_decisions.length === 0 ? (
                <p className="text-sm text-ink-3">No earlier decisions.</p>
              ) : (
                <ul className="-mx-2">
                  {r.previous_decisions.map((d) => (
                    <li key={d.id}>
                      <Link to={`/decisions/${d.id}`} className="block rounded-lg px-2 py-2 hover:bg-surface-2">
                        <div className="flex items-center justify-between gap-2">
                          <DecisionTypeBadge type={d.decision_type} />
                          <span className="text-xs text-ink-3">{timeAgo(d.decided_at)}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[13px] text-ink-2">{d.final_recommendation ?? d.reason}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}
