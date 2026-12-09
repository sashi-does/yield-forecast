import { Check, PencilLine, Play, SearchCheck, X } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { FormField, Textarea } from '@/components/ui/Form'
import { ConfirmDialog } from '@/components/ui/Modal'
import { cn } from '@/lib/cn'
import type { ReviewAction, ReviewDecisionPayload, ReviewDetail } from '@/types/api'

export const ACTIONS: { value: ReviewAction; label: string; description: string; icon: React.ComponentType<{ className?: string }>; tone: string }[] = [
  { value: 'approve', label: 'Approve', description: 'Accept the recommendation as written', icon: Check, tone: 'text-low' },
  { value: 'modify', label: 'Modify', description: 'Approve with a revised recommendation', icon: PencilLine, tone: 'text-info' },
  { value: 'reject', label: 'Reject', description: 'No action; return field to monitoring', icon: X, tone: 'text-high' },
  { value: 'request_investigation', label: 'Request further investigation', description: 'Reopen the investigation', icon: SearchCheck, tone: 'text-medium' },
]

export function ReviewDecisionPanel({
  review,
  onStart,
  starting,
  onDecide,
  deciding,
  suggested,
}: {
  review: ReviewDetail
  onStart: () => void
  starting: boolean
  onDecide: (payload: ReviewDecisionPayload) => void
  deciding: boolean
  /** Advisory suggestion: marked on its option, never pre-selected. */
  suggested?: ReviewAction | null
}) {
  const [action, setAction] = useState<ReviewAction>('approve')
  const [finalRec, setFinalRec] = useState(review.investigation.recommended_action ?? '')
  const [comments, setComments] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<{ comments?: string; finalRec?: string }>({})
  const [confirming, setConfirming] = useState(false)

  const validate = () => {
    const next = {
      comments: comments.trim().length < 3 ? 'Add a comment explaining the decision' : undefined,
      finalRec: action === 'modify' && !finalRec.trim() ? 'Enter the modified recommendation' : undefined,
    }
    setErrors(next)
    return !next.comments && !next.finalRec
  }

  const selected = ACTIONS.find((a) => a.value === action)!

  return (
    <Card>
      <CardHeader
        title="Review decision"
        description={review.status === 'pending' ? 'Start the review to claim it, or decide directly.' : `In review${review.reviewer ? ` by ${review.reviewer}` : ''}`}
        action={
          review.status === 'pending' && (
            <Button size="sm" icon={Play} onClick={onStart} loading={starting}>
              Start review
            </Button>
          )
        }
      />
      <CardBody className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Decision">
          {ACTIONS.map((a) => (
            <button
              key={a.value}
              role="radio"
              aria-checked={action === a.value}
              onClick={() => setAction(a.value)}
              className={cn(
                'flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors',
                action === a.value ? 'border-brand bg-brand-soft' : 'border-line hover:bg-surface-2',
              )}
            >
              <a.icon className={cn('mt-0.5 size-4 shrink-0', a.tone)} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-ink">
                  {a.label}
                  {suggested === a.value && <Badge tone="medium">Suggested</Badge>}
                </span>
                <span className="block text-xs text-ink-3">{a.description}</span>
              </span>
            </button>
          ))}
        </div>
        {(action === 'modify' || action === 'reject') && (
          <FormField
            label={action === 'modify' ? 'Modified recommendation' : 'Alternative guidance (optional)'}
            htmlFor="final-rec"
            required={action === 'modify'}
            error={errors.finalRec}
          >
            <Textarea id="final-rec" rows={3} value={finalRec} onChange={(e) => setFinalRec(e.target.value)} invalid={!!errors.finalRec} />
          </FormField>
        )}
        <FormField label="Agronomist comments" htmlFor="comments" required error={errors.comments} hint="Recorded as the reason for the decision.">
          <Textarea id="comments" rows={3} value={comments} onChange={(e) => setComments(e.target.value)} invalid={!!errors.comments} />
        </FormField>
        <FormField label="Review notes" htmlFor="review-notes" hint="Internal notes, e.g. follow-up checks.">
          <Textarea id="review-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </FormField>
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => validate() && setConfirming(true)} loading={deciding}>
            Record decision
          </Button>
        </div>
      </CardBody>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`${selected.label}?`}
        description={`This records the decision for ${review.field_code} in Decision History and cannot be undone.`}
        confirmLabel="Record decision"
        tone={action === 'reject' ? 'danger' : 'primary'}
        loading={deciding}
        onConfirm={() =>
          onDecide({
            action,
            comments: comments.trim(),
            final_recommendation: action === 'modify' || action === 'reject' ? finalRec.trim() || undefined : undefined,
            review_notes: notes.trim() || undefined,
          })
        }
      />
    </Card>
  )
}
