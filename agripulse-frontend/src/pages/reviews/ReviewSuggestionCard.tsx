import { useQuery } from '@tanstack/react-query'
import { Lightbulb } from 'lucide-react'
import { Link } from 'react-router'
import { reviewsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { ErrorState, Spinner } from '@/components/ui/States'
import { cn } from '@/lib/cn'
import { formatDate, formatPercent } from '@/lib/format'
import type { ReviewSuggestion } from '@/types/api'
import { ACTIONS } from './ReviewDecisionPanel'

const OUTCOMES: { key: keyof NonNullable<ReviewSuggestion['similar']>['outcomes']; label: string; bar: string }[] = [
  { key: 'approved', label: 'Approved', bar: 'bg-low' },
  { key: 'modified', label: 'Modified', bar: 'bg-info' },
  { key: 'rejected', label: 'Rejected', bar: 'bg-high' },
  { key: 'further_investigation', label: 'Further investigation', bar: 'bg-medium' },
]

export function useReviewSuggestion(reviewId: number) {
  return useQuery({ queryKey: qk.reviewSuggestion(reviewId), queryFn: () => reviewsApi.suggestion(reviewId) })
}

/** Advisory suggestion: rules on the evidence + how similar past cases were decided. The agronomist decides. */
export function ReviewSuggestionCard({ reviewId }: { reviewId: number }) {
  const q = useReviewSuggestion(reviewId)
  const s = q.data
  const action = ACTIONS.find((a) => a.value === s?.action)

  return (
    <Card>
      <CardHeader
        title="Suggested decision"
        description="Advisory, from the evidence and how similar past cases were decided. You make the decision."
        action={<Lightbulb className="size-4 text-medium" aria-hidden />}
      />
      <CardBody className="space-y-4">
        {q.isLoading ? (
          <Spinner />
        ) : q.error || !s ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} title="Could not load the suggestion" />
        ) : (
          <>
            <div className="flex items-start gap-3 rounded-lg border border-line bg-surface-2 p-3">
              {action && <action.icon className={cn('mt-0.5 size-5 shrink-0', action.tone)} />}
              <div className="min-w-0 space-y-1">
                <p className="text-[15px] font-semibold text-ink">{action?.label ?? s.action}</p>
                <ul className="space-y-1 text-[13px] text-ink-2">
                  {s.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            </div>

            <SimilarCases similar={s.similar} />

            <p className="text-xs text-ink-3">
              These rules matched the agronomist in about 71% of 179 past field decisions.
              {s.scouting && <> Scouting used: {formatDate(s.scouting.scouted_on)}.</>}
            </p>
          </>
        )}
      </CardBody>
    </Card>
  )
}

function SimilarCases({ similar }: { similar: ReviewSuggestion['similar'] }) {
  if (!similar) {
    return <p className="text-[13px] text-ink-3">Not enough similar past cases to compare yet (fewer than 20).</p>
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[13px] font-medium text-ink">Similar past cases</p>
        <p className="tabular text-[13px] text-ink-2">
          {similar.total} cases · <span className="font-semibold text-ink">{formatPercent(similar.approve_rate)}</span> approved or modified
        </p>
      </div>
      <p className="text-xs text-ink-3">{similar.criteria}</p>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
        {OUTCOMES.map((o) =>
          similar.outcomes[o.key] > 0 ? (
            <span key={o.key} className={o.bar} style={{ width: `${(similar.outcomes[o.key] / similar.total) * 100}%` }} />
          ) : null,
        )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
        {OUTCOMES.filter((o) => similar.outcomes[o.key] > 0).map((o) => (
          <li key={o.key} className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', o.bar)} aria-hidden />
            {o.label} <span className="tabular text-ink-3">{similar.outcomes[o.key]}</span>
          </li>
        ))}
      </ul>
      {similar.decision_ids.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
          Recent examples:
          {similar.decision_ids.map((id) => (
            <Link key={id} to={`/decisions/${id}`} className="font-medium text-brand-ink hover:underline">
              #{id}
            </Link>
          ))}
        </p>
      )}
    </div>
  )
}

/** One line for a completed review: what was suggested, and whether the decision followed it. */
export function SuggestionOutcome({ suggested, decided }: { suggested: string | null | undefined; decided: string }) {
  if (!suggested) return null
  const label = ACTIONS.find((a) => a.value === suggested)?.label ?? suggested
  const followed =
    (suggested === 'approve' && (decided === 'approved' || decided === 'modified')) ||
    (suggested === 'reject' && decided === 'rejected') ||
    (suggested === 'request_investigation' && decided === 'further_investigation')
  return (
    <p className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
      Suggested: <span className="font-medium text-ink">{label}</span>
      <Badge tone={followed ? 'low' : 'neutral'}>{followed ? 'Followed' : 'Agronomist chose differently'}</Badge>
    </p>
  )
}
