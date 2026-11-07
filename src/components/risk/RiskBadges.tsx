import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { usePreferences } from '@/context/PreferencesContext'
import { cn } from '@/lib/cn'
import { formatDelta, formatPercent, formatScore } from '@/lib/format'
import {
  ALERT_STATUS_LABEL,
  ALERT_TYPE_LABEL,
  DECISION_STATUS_LABEL,
  DECISION_TYPE_LABEL,
  FIELD_STATUS_LABEL,
  INVESTIGATION_STATUS_LABEL,
  PRIORITY_LABEL,
  REVIEW_STATUS_LABEL,
  RISK_LABEL,
} from '@/lib/labels'
import type {
  AlertStatus,
  AlertType,
  DecisionStatus,
  DecisionType,
  FieldStatus,
  InvestigationStatus,
  Priority,
  ReviewStatus,
  RiskLevel,
  Trend,
} from '@/types/api'

export const RISK_TONE: Record<RiskLevel, BadgeTone> = { HIGH: 'high', MEDIUM: 'medium', LOW: 'low' }
const RISK_TEXT: Record<RiskLevel, string> = { HIGH: 'text-high-ink', MEDIUM: 'text-medium-ink', LOW: 'text-low-ink' }
const RISK_BAR: Record<RiskLevel, string> = { HIGH: 'bg-high', MEDIUM: 'bg-medium', LOW: 'bg-low' }

export function RiskBadge({ level, uppercase }: { level: RiskLevel | null | undefined; uppercase?: boolean }) {
  const { prefs } = usePreferences()
  if (!level) return <Badge>Unscored</Badge>
  return (
    <Badge tone={prefs.show_risk_colors ? RISK_TONE[level] : 'neutral'} dot uppercase={uppercase}>
      {uppercase ? `${RISK_LABEL[level]} risk` : RISK_LABEL[level]}
    </Badge>
  )
}

/** Overall risk score with a thin bar; values are displayed as provided by the pipeline. */
export function RiskScore({
  value,
  level,
  showBar = true,
  className,
}: {
  value: number | null | undefined
  level?: RiskLevel | null
  showBar?: boolean
  className?: string
}) {
  const { scoreFormat, prefs } = usePreferences()
  const colored = prefs.show_risk_colors && level
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span className={cn('tabular w-9 text-sm font-semibold', colored ? RISK_TEXT[level] : 'text-ink')}>
        {formatScore(value, scoreFormat)}
      </span>
      {showBar && value !== null && value !== undefined && (
        <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-surface-3 sm:block" aria-hidden>
          <div
            className={cn('h-full rounded-full', colored ? RISK_BAR[level] : 'bg-ink-3')}
            style={{ width: `${Math.max(3, Math.min(100, value * 100))}%` }}
          />
        </div>
      )}
    </div>
  )
}

export function ConfidenceValue({ value, className }: { value: number | null | undefined; className?: string }) {
  if (value === null || value === undefined) return <span className="text-ink-3">—</span>
  const tone = value >= 0.75 ? 'text-ink' : value >= 0.5 ? 'text-medium-ink' : 'text-high-ink'
  const filled = value >= 0.75 ? 3 : value >= 0.5 ? 2 : 1
  const label = value >= 0.75 ? 'High confidence' : value >= 0.5 ? 'Moderate confidence' : 'Low confidence'
  return (
    <span className={cn('tabular inline-flex items-center gap-1.5 text-sm', tone, className)} title={label}>
      <span className="flex items-end gap-px" aria-hidden>
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            className={cn('w-1 rounded-sm', bar <= filled ? 'bg-current' : 'bg-line-strong')}
            style={{ height: 4 + bar * 3 }}
          />
        ))}
      </span>
      {formatPercent(value)}
      <span className="sr-only">{label}</span>
    </span>
  )
}

export function TrendIndicator({ trend, delta }: { trend: Trend; delta?: number | null }) {
  const { scoreFormat } = usePreferences()
  const map = {
    up: { Icon: ArrowUpRight, cls: 'text-high-ink', label: 'Rising' },
    down: { Icon: ArrowDownRight, cls: 'text-low-ink', label: 'Falling' },
    flat: { Icon: ArrowRight, cls: 'text-ink-3', label: 'Stable' },
    unknown: { Icon: Minus, cls: 'text-ink-3', label: 'No prior data' },
  }[trend]
  return (
    <span className={cn('tabular inline-flex items-center gap-1 text-xs font-medium', map.cls)} title={map.label}>
      <map.Icon className="size-3.5" />
      {delta !== undefined && delta !== null ? formatDelta(delta, scoreFormat) : map.label}
    </span>
  )
}

export function RiskDelta({ delta }: { delta: number | null | undefined }) {
  if (delta === null || delta === undefined) return <span className="text-xs text-ink-3">—</span>
  const trend: Trend = delta > 0.03 ? 'up' : delta < -0.03 ? 'down' : 'flat'
  return <TrendIndicator trend={trend} delta={delta} />
}

const FIELD_STATUS_TONE: Record<FieldStatus, BadgeTone> = {
  monitoring: 'neutral',
  under_investigation: 'info',
  in_review: 'violet',
  action_planned: 'accent',
}
export function FieldStatusBadge({ status }: { status: FieldStatus }) {
  return <Badge tone={FIELD_STATUS_TONE[status]}>{FIELD_STATUS_LABEL[status]}</Badge>
}

const PRIORITY_TONE: Record<Priority, BadgeTone> = { critical: 'high', high: 'high', medium: 'medium', low: 'neutral' }
export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <Badge tone={PRIORITY_TONE[priority]} dot uppercase={priority === 'critical'}>
      {PRIORITY_LABEL[priority]}
    </Badge>
  )
}

const ALERT_STATUS_TONE: Record<AlertStatus, BadgeTone> = {
  new: 'info',
  acknowledged: 'neutral',
  in_review: 'violet',
  resolved: 'low',
}
export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  return <Badge tone={ALERT_STATUS_TONE[status]}>{ALERT_STATUS_LABEL[status]}</Badge>
}

export function AlertTypeLabel({ type }: { type: AlertType }) {
  return <span className="text-sm text-ink">{ALERT_TYPE_LABEL[type]}</span>
}

const INV_TONE: Record<InvestigationStatus, BadgeTone> = {
  open: 'info',
  escalated: 'high',
  sent_for_review: 'violet',
  closed: 'neutral',
}
export function InvestigationStatusBadge({ status }: { status: InvestigationStatus }) {
  return <Badge tone={INV_TONE[status]}>{INVESTIGATION_STATUS_LABEL[status]}</Badge>
}

const REVIEW_TONE: Record<ReviewStatus, BadgeTone> = { pending: 'medium', in_review: 'violet', completed: 'low' }
export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  return <Badge tone={REVIEW_TONE[status]}>{REVIEW_STATUS_LABEL[status]}</Badge>
}

const DECISION_TONE: Record<DecisionType, BadgeTone> = {
  approved: 'low',
  modified: 'info',
  rejected: 'high',
  further_investigation: 'medium',
}
export function DecisionTypeBadge({ type }: { type: DecisionType }) {
  return (
    <Badge tone={DECISION_TONE[type]} dot>
      {DECISION_TYPE_LABEL[type]}
    </Badge>
  )
}

const DECISION_STATUS_TONE: Record<DecisionStatus, BadgeTone> = { active: 'brand', implemented: 'accent', superseded: 'neutral' }
export function DecisionStatusBadge({ status }: { status: DecisionStatus }) {
  return <Badge tone={DECISION_STATUS_TONE[status]}>{DECISION_STATUS_LABEL[status]}</Badge>
}
