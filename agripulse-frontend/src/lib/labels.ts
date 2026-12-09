import type {
  AlertStatus,
  AlertType,
  DecisionStatus,
  DecisionType,
  EntryKind,
  FieldStatus,
  InvestigationStatus,
  Priority,
  ReviewStatus,
  RiskLevel,
  UserRole,
} from '@/types/api'

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Admin',
  agronomist: 'Agronomist',
  field_manager: 'Field Manager',
}

export const RISK_LABEL: Record<RiskLevel, string> = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' }

export const FIELD_STATUS_LABEL: Record<FieldStatus, string> = {
  monitoring: 'Monitoring',
  under_investigation: 'Investigating',
  in_review: 'In review',
  action_planned: 'Action planned',
}

export const ALERT_TYPE_LABEL: Record<AlertType, string> = {
  high_risk: 'High risk',
  increasing_risk: 'Increasing risk',
  low_confidence: 'Low confidence',
  missing_data: 'Missing data',
  field_deviation: 'Field deviation',
  investigation_required: 'Investigation required',
  review_required: 'Review required',
}

export const ALERT_STATUS_LABEL: Record<AlertStatus, string> = {
  new: 'New',
  acknowledged: 'Acknowledged',
  in_review: 'In review',
  resolved: 'Resolved',
}

export const PRIORITY_LABEL: Record<Priority, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export const INVESTIGATION_STATUS_LABEL: Record<InvestigationStatus, string> = {
  open: 'Open',
  escalated: 'Escalated',
  sent_for_review: 'Sent for review',
  closed: 'Closed',
}

export const ENTRY_KIND_LABEL: Record<EntryKind, string> = {
  observation: 'Observation',
  note: 'Note',
  action: 'Action',
  escalation: 'Escalation',
  status_change: 'Update',
}

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  pending: 'Pending',
  in_review: 'In review',
  completed: 'Completed',
}

export const DECISION_TYPE_LABEL: Record<DecisionType, string> = {
  approved: 'Approved',
  modified: 'Modified',
  rejected: 'Rejected',
  further_investigation: 'Further investigation',
}

export const DECISION_STATUS_LABEL: Record<DecisionStatus, string> = {
  active: 'Active',
  implemented: 'Implemented',
  superseded: 'Superseded',
}

export const DATA_QUALITY_FLAG_LABEL: Record<string, string> = {
  cloud_cover: 'Cloud cover',
  no_scouting_report: 'No scouting report',
  station_offline: 'Weather station offline',
  station_gap: 'Station data gap',
  insufficient_history: 'Insufficient history',
  low_quality: 'Low quality reading',
  stale: 'Stale data',
}

export function humanize(value: string): string {
  return DATA_QUALITY_FLAG_LABEL[value] ?? value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
}

export function options<T extends string>(labels: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }))
}
