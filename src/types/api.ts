/* Typed mirrors of the FastAPI response/request schemas (backend/app/schemas). */

export type UserRole = 'admin' | 'agronomist' | 'field_manager'
export type RiskLevel = 'HIGH' | 'MEDIUM' | 'LOW'
export type SignalKey = 'pest' | 'gdd' | 'weather_disease' | 'ndvi' | 'historical_deviation'
export type Trend = 'up' | 'down' | 'flat' | 'unknown'
export type FieldStatus = 'monitoring' | 'under_investigation' | 'in_review' | 'action_planned'
export type AlertType =
  | 'high_risk'
  | 'increasing_risk'
  | 'low_confidence'
  | 'missing_data'
  | 'field_deviation'
  | 'investigation_required'
  | 'review_required'
export type Priority = 'critical' | 'high' | 'medium' | 'low'
export type AlertStatus = 'new' | 'acknowledged' | 'in_review' | 'resolved'
export type InvestigationStatus = 'open' | 'escalated' | 'sent_for_review' | 'closed'
export type EntryKind = 'observation' | 'note' | 'action' | 'escalation' | 'status_change'
export type ReviewStatus = 'pending' | 'in_review' | 'completed'
export type DecisionType = 'approved' | 'modified' | 'rejected' | 'further_investigation'
export type DecisionStatus = 'active' | 'implemented' | 'superseded'
export type DecisionSource = 'app' | 'pipeline'
export type ConfidenceBucket = 'high' | 'medium' | 'low'
export type SortDir = 'asc' | 'desc'

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

// ---------------- auth ----------------
export interface User {
  id: number
  full_name: string
  email: string
  role: UserRole
  is_active: boolean
  created_at: string
  last_login_at: string | null
}
export interface SessionInfo {
  issued_at: string
  expires_at: string
}
export interface TokenResponse {
  access_token: string
  token_type: string
  expires_at: string
  user: User
}
export interface MeResponse {
  user: User
  session: SessionInfo
}
export interface RegisterPayload {
  full_name: string
  email: string
  password: string
  confirm_password: string
  role: UserRole
}
export interface DemoAccount {
  role: UserRole
  full_name: string
  email: string
  description: string
}
export interface DemoAccountsResponse {
  enabled: boolean
  accounts: DemoAccount[]
}
export interface ChangePasswordPayload {
  current_password: string
  new_password: string
  confirm_password: string
}

// ---------------- risk ----------------
export interface SignalReading {
  key: SignalKey
  label: string
  value: number | null
  previous_value: number | null
  delta: number | null
  trend: Trend
  contribution: number | null
  missing: boolean
  quality_flag: string | null
}
export interface RiskDriver {
  key: SignalKey
  label: string
  score: number
  weight: number
  weighted_score: number
  rank: number
}
export interface RiskSummary {
  snapshot_id: number
  week_index: number
  overall_risk_score: number
  risk_level: RiskLevel
  confidence_score: number
  risk_delta: number | null
  primary_driver: SignalKey | null
  primary_driver_label: string | null
  missing_signals: SignalKey[]
  data_quality_score: number | null
  insufficient_data: boolean
  is_provisional: boolean | null
  observed_at: string
  top_drivers?: RiskDriver[]
}
export interface RiskSnapshot {
  id: number
  field_code: string
  season_year: number
  week_index: number
  crop_type: string
  pest_risk: number | null
  gdd_risk: number | null
  weather_disease_risk: number | null
  ndvi_stress: number | null
  historical_deviation_risk: number | null
  overall_risk_score: number
  risk_level: RiskLevel
  confidence_score: number
  missing_signals: SignalKey[]
  data_quality_score: number | null
  data_quality_flags: Record<string, string>
  observed_at: string
  ingested_at: string
  assessment_id: string | null
  risk_lower_bound: number | null
  risk_upper_bound: number | null
  confidence_level: string | null
  is_provisional: boolean | null
  insufficient_data: boolean
  conflicting_signals: boolean | null
  dominant_pest: string | null
  dominant_disease: string | null
  dominant_driver?: string | null
  top_drivers?: RiskDriver[]
  gdd_direction: string | null
  model_version: string | null
  period_start: string | null
  period_end: string | null
}
export interface HistoryPoint {
  week_index: number
  overall_risk_score: number
  confidence_score: number
  risk_level: RiskLevel
  pest_risk: number | null
  gdd_risk: number | null
  weather_disease_risk: number | null
  ndvi_stress: number | null
  historical_deviation_risk: number | null
  observed_at: string
}
export interface FieldListItem {
  id: number
  field_code: string
  name: string | null
  region: string | null
  area_hectares: number | null
  acreage: number | null
  crop_type: string
  season_year: number
  status: FieldStatus
  risk: RiskSummary | null
  season_intelligence: SeasonIntelligence | null
  yield_forecast: YieldForecast | null
  updated_at: string
}
export interface FieldPriorityItem extends FieldListItem {
  recommended_action: string | null
}
export interface FieldObservation {
  id: number
  investigation_id: number
  content: string
  author_name: string | null
  created_at: string
}
export interface FieldProfile {
  crop_variety: string | null
  soil_type: string | null
  planting_date: string | null
  harvest_date: string | null
  winter_severity: string | null
  historical_yield_baseline: number | null
  seasons: number[]
}
export interface FieldDetail extends FieldListItem {
  profile: FieldProfile
  snapshot: RiskSnapshot | null
  signals: SignalReading[]
  history: HistoryPoint[]
  observations: FieldObservation[]
  counts: { open_alerts: number; open_investigations: number; pending_reviews: number; decisions: number }
  recommended_action: string | null
  active_investigation_id: number | null
}
export interface PestObservation {
  id: string | null
  date: string | null
  pest: string | null
  life_stage: string | null
  count: number | null
  unit: string | null
  threshold: number | null
  injury_level: number | null
  threshold_exceeded: boolean | null
  et_ratio: number | null
  growth_rate: number | null
}
export interface NdviReading {
  date: string | null
  ndvi: number | null
  change: number | null
  stress: boolean | null
  cloud_cover_pct: number | null
}
export interface WeatherWeek {
  week_start: string | null
  temp_high_f: number | null
  temp_low_f: number | null
  temp_avg_f: number | null
  humidity_pct: number | null
  rainfall_in: number | null
  leaf_wetness_hours: number | null
  gdd: number | null
}
export interface DiseaseAssessment {
  id: string | null
  date: string | null
  disease: string | null
  risk_level: string | null
  risk_score: number | null
  severity_pct: number | null
  confidence: number | null
  trigger: string | null
  model_basis: string | null
}
export interface ShapImpact {
  feature: string
  impact: number
}

export interface YieldForecast {
  week_index: number
  forecast: number | null
  predicted_yield?: number | null
  unit?: string
  lower: number | null
  upper: number | null
  confidence: number | null
  status: string | null
  model: string | null
  model_version: string | null
  season_day?: number | null
  feature_count?: number | null
  missing_feature_count?: number | null
  data_completeness: number | null
  uncertainty_p90_abs_error?: number | null
  latest_available_week?: number | null
  generated_at: string | null
  shap_explanations?: { feature: string; impact: number }[]
}

export interface SeasonIntelligence {
  week_index: number
  state: string | null
  season_day?: number | null
  deviation_state: string | null
  deviation_level: string | null
  deviation_direction: string | null
  sde_confidence?: string | null
  confidence?: string | null
  risk_level?: string | null
  multi_signal_confirmed?: boolean | null
  season_progression: string | null
  vegetation_condition: string | null
  pressure_condition: string | null
  primary_driver: string | null
  evidence_level: string | null
  available_signal_count?: number | null
  abnormal_signal_count?: number | null
  signals_confirming_count?: number | null
  missing_signal_count?: number | null
  deviation_onset_week: number | null
  deviation_duration_weeks: number | null
  current_condition_duration_weeks?: number | null
  state_reason?: string | null
  model_version: string | null
  calculated_at?: string | null
}
export interface ForecastShapExplanation {
  week_index: number
  xgboost_forecast: number | null
  top_features: { feature: string | null; shap_value: number | null }[]
}
export interface FieldEvidence {
  field_code: string
  season_year: number
  synced_at: string | null
  pest_observations: PestObservation[]
  ndvi_readings: NdviReading[]
  weather: WeatherWeek[]
  disease_assessments: DiseaseAssessment[]
  yield_history: { season_year: number; actual_yield: number | null; unit: string; status: string | null }[]
  yield_forecast: YieldForecast | null
  yield_forecast_history?: YieldForecast[]
  season_intelligence: SeasonIntelligence | null
  season_intelligence_history?: SeasonIntelligence[]
  yield_forecast_shap_explanation?: ForecastShapExplanation | null
  yield_forecast_shap_explanations?: ForecastShapExplanation[]
}
export interface FieldFilterOptions {
  crops: string[]
  seasons: number[]
  regions: string[]
}
export interface TimelineEvent {
  id: string
  type: 'risk_change' | 'alert' | 'investigation' | 'entry' | 'review' | 'decision'
  title: string
  description: string | null
  timestamp: string
  risk_level: RiskLevel | null
  actor: string | null
  ref_id: number | null
}

// ---------------- decision output (Team 1 – Decision Engine) ----------------
export interface DecisionOutput {
  field_code: string
  snapshot_id: number
  week_index: number
  // Risk Intelligence pass-through — never recomputed here
  risk_score: number
  risk_level: RiskLevel
  confidence: number
  primary_driver: SignalKey | null
  missing_signals: SignalKey[]
  conflicting_signals: boolean | null
  // Decision Engine outputs
  review_required: boolean
  review_reasons: string[]
  priority: Priority
  recommended_action: string | null
  action_reason: string | null
  // Workflow state — read-only from existing records
  field_status: string | null
  review_status: 'pending' | 'in_review' | 'completed' | null
  last_decision_type: DecisionType | null
  decision_is_current: boolean
}

// ---------------- alerts ----------------
export interface Alert {
  id: number
  field_id: number
  field_code: string
  crop_type: string
  alert_type: AlertType
  priority: Priority
  status: AlertStatus
  reason: string
  risk_score: number | null
  confidence_score: number | null
  risk_level: RiskLevel | null
  investigation_id: number | null
  acknowledged_by: string | null
  resolved_by: string | null
  created_at: string
  updated_at: string
}
export interface AlertSummary {
  new: number
  acknowledged: number
  in_review: number
  resolved: number
  critical_open: number
  high_open: number
}

// ---------------- investigations ----------------
export interface InvestigationEntry {
  id: number
  kind: EntryKind
  content: string
  author_name: string | null
  created_at: string
}
export interface ReviewBrief {
  id: number
  status: ReviewStatus
  submitted_at: string
  completed_at: string | null
  decision_type: DecisionType | null
}
export interface InvestigationListItem {
  id: number
  field_code: string
  crop_type: string
  reason: string
  priority: Priority
  status: InvestigationStatus
  created_by: string | null
  created_at: string
  updated_at: string
  entry_count: number
  risk_level: RiskLevel | null
  risk_score: number | null
  confidence_score: number | null
}
export interface Investigation extends InvestigationListItem {
  field_id: number
  alert_id: number | null
  findings: string | null
  recommended_action: string | null
  notes: string | null
  closed_at: string | null
  entries: InvestigationEntry[]
  reviews: ReviewBrief[]
}
export interface InvestigationCreatePayload {
  field_code: string
  alert_id?: number | null
  reason: string
  observation?: string
  findings?: string
  recommended_action?: string
  priority: Priority
  notes?: string
}
export type InvestigationUpdatePayload = Partial<
  Pick<Investigation, 'reason' | 'findings' | 'recommended_action' | 'notes' | 'priority'>
>

// ---------------- reviews ----------------
export interface ReviewListItem {
  id: number
  field_id: number
  field_code: string
  crop_type: string
  status: ReviewStatus
  priority: Priority
  risk_level: RiskLevel | null
  risk_score: number | null
  confidence_score: number | null
  primary_driver_label: string | null
  investigation_id: number
  investigation_status: InvestigationStatus
  submitted_by: string | null
  reviewer: string | null
  submitted_at: string
  completed_at: string | null
}
export interface DecisionBrief {
  id: number
  decision_type: DecisionType
  status: DecisionStatus
  final_recommendation: string | null
  reason: string
  decided_by: string | null
  decided_at: string
  suggested_action?: ReviewAction | null
}
export interface ReviewDetail extends ReviewListItem {
  field: FieldListItem
  snapshot: RiskSnapshot | null
  signals: SignalReading[]
  investigation: Investigation
  previous_decisions: DecisionBrief[]
  decision: DecisionBrief | null
  submission_notes: string | null
  comments: string | null
  review_notes: string | null
  started_at: string | null
}
export interface ReviewCounts {
  pending: number
  in_review: number
  completed: number
}
export type ReviewAction = 'approve' | 'modify' | 'reject' | 'request_investigation'
/** Advisory suggested decision (rules + similar past cases). The agronomist still decides. */
export interface ReviewSuggestion {
  action: ReviewAction
  reasons: string[]
  scouting: {
    pest: string | null
    count: number | null
    unit: string | null
    threshold: number | null
    et_ratio: number | null
    scouted_on: string
  } | null
  similar: {
    criteria: string
    total: number
    outcomes: Record<'approved' | 'modified' | 'rejected' | 'further_investigation', number>
    approve_rate: number | null
    decision_ids: number[]
  } | null
  basis: string
}
export interface ReviewDecisionPayload {
  action: ReviewAction
  final_recommendation?: string
  comments: string
  review_notes?: string
}

// ---------------- decisions ----------------
export interface DecisionListItem {
  id: number
  field_id: number
  field_code: string
  crop_type: string
  decision_type: DecisionType
  status: DecisionStatus
  reason: string
  final_recommendation: string | null
  risk_score: number | null
  risk_level: RiskLevel | null
  confidence_score: number | null
  decided_by: string | null
  decided_at: string
  source: DecisionSource
  action_type: string | null
  trigger_source: string | null
  treatment_outcome: string | null
  agronomist_ref: string | null
  action_date: string | null
  season_year: number | null
}
export interface DecisionFilterOptions {
  trigger_sources: string[]
  seasons: number[]
}
export interface DecisionDetail extends DecisionListItem {
  field: FieldListItem
  snapshot: RiskSnapshot | null
  signals: SignalReading[]
  original_recommendation: string | null
  comments: string | null
  review_notes: string | null
  review_id: number | null
  investigation: Investigation | null
  timeline: TimelineEvent[]
}

// ---------------- dashboard ----------------
export interface DashboardData {
  season_year: number | null
  latest_week: number | null
  last_updated: string | null
  summary: {
    total_fields: number
    high_risk: number
    medium_risk: number
    low_risk: number
    unscored: number
    pending_reviews: number
    open_alerts: number
    avg_confidence: number | null
    avg_risk: number | null
  }
  distribution: { risk_level: RiskLevel; count: number }[]
  trend: { week_index: number; avg_risk: number; avg_confidence: number; high: number; medium: number; low: number }[]
  priority_fields: FieldPriorityItem[]
  attention_fields: FieldListItem[]
  recently_updated: FieldListItem[]
  low_confidence_fields: FieldListItem[]
  recent_alerts: Alert[]
  data_health: { key: SignalKey; label: string; availability: number; status: 'connected' | 'degraded' | 'offline' }[]
}
export interface NavCounts {
  new_alerts: number
  open_alerts: number
  pending_reviews: number
  open_investigations: number
}

// ---------------- snowflake sync ----------------
export interface SyncRun {
  id: number
  status: 'running' | 'success' | 'failed'
  started_at: string
  finished_at: string | null
  triggered_by: string | null
  stats: Record<string, number>
  error: string | null
  trigger: 'manual' | 'scheduled' | 'cli'
}
export interface SyncSchedule {
  enabled: boolean
  interval_hours: number
  next_run_at: string | null
  updated_at: string | null
  updated_by: string | null
  interval_options: number[]
}
export interface SyncScheduleUpdate {
  enabled: boolean
  interval_hours: number
  next_run_at?: string | null
}
export interface SyncStatus {
  configured: boolean
  source: string
  last_run: SyncRun | null
  last_success_at: string | null
  /** Admins only: masked SNOWFLAKE_* values the backend loaded (password shown as length only). */
  env?: Record<string, string> | null
}

// ---------------- settings ----------------
export type ThemePreference = 'light' | 'dark' | 'system'
export type ScoreFormat = 'percent' | 'decimal'
export interface UserPreferences {
  theme: ThemePreference
  notify_high_risk: boolean
  notify_review_requests: boolean
  notify_decisions: boolean
  notify_email_digest: boolean
  risk_score_format: ScoreFormat
  show_risk_colors: boolean
  dashboard_default_season: number | null
  dashboard_priority_count: number
  compact_tables: boolean
}

// ---------------- data health ----------------
export type HealthStatus = 'HEALTHY' | 'MISSING' | 'INVALID' | 'UNAVAILABLE' | 'STALE'
export type IssueSeverity = 'CRITICAL' | 'WARNING' | 'INFO'
export type HealthIssueCode =
  | 'DATA_MISSING'
  | 'DATA_INVALID'
  | 'SOURCE_UNAVAILABLE'
  | 'DATA_STALE'
  | 'FIELD_ID_UNMAPPED'
  | 'DUPLICATE_RECORD'
  | 'INVALID_DATE'
  | 'INVALID_VALUE_RANGE'

export interface HealthIssue {
  code: HealthIssueCode
  message: string
  severity: IssueSeverity
  field?: string | null
  impact: string
}

export interface SlaDayPoint {
  date: string
  is_available: boolean
  quality_score: number
}

export interface ConfidenceImpactItem {
  source_key: string
  source_name: string
  impact_pct: number
  reason: string
}

export interface SourceHealth {
  source_key: string
  source_name: string
  status: HealthStatus
  last_updated: string | null
  record_count: number
  freshness_days: number | null
  issues: HealthIssue[]
  confidence_impact: number | null
  requires_review: boolean
  remediation_advice?: string | null
  sla_timeline?: SlaDayPoint[]
}

export interface FieldDataHealth {
  field_code: string
  season_year: number
  overall_status: HealthStatus
  overall_quality_score: number
  confidence_degraded: boolean
  missing_data_count: number
  invalid_data_count: number
  stale_data_count: number
  evaluated_at: string
  sources: SourceHealth[]
  global_issues: HealthIssue[]
  rule_notice: string
  confidence_impact_breakdown?: ConfidenceImpactItem[]
  base_confidence?: number
  adjusted_confidence?: number
  is_sync_recommended?: boolean
}

