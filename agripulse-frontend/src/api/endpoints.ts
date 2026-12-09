/* Typed API surface. Components/hooks call these — never fetch() directly. */
import { apiRequest, type Query } from '@/lib/api-client'
import type {
  Alert,
  AlertSummary,
  ChangePasswordPayload,
  DemoAccountsResponse,
  DashboardData,
  DecisionDetail,
  DecisionFilterOptions,
  DecisionListItem,
  DecisionOutput,
  DecisionStatus,
  FieldDataHealth,
  FieldDetail,
  FieldEvidence,
  FieldFilterOptions,
  FieldListItem,
  Investigation,
  InvestigationCreatePayload,
  InvestigationListItem,
  InvestigationUpdatePayload,
  MeResponse,
  NavCounts,
  Page,
  RegisterPayload,
  ReviewCounts,
  ReviewDecisionPayload,
  ReviewDetail,
  ReviewListItem,
  ReviewSuggestion,
  SeasonIntelligence,
  SyncRun,
  SyncSchedule,
  SyncScheduleUpdate,
  SyncStatus,
  TimelineEvent,
  TokenResponse,
  User,
  UserPreferences,
  UserRole,
  YieldForecast,
} from '@/types/api'

export const authApi = {
  login: (email: string, password: string) =>
    apiRequest<TokenResponse>('/auth/login', { method: 'POST', body: { email, password }, skipAuthHandler: true }),
  register: (payload: RegisterPayload) =>
    apiRequest<TokenResponse>('/auth/register', { method: 'POST', body: payload, skipAuthHandler: true }),
  me: () => apiRequest<MeResponse>('/auth/me'),
  demoAccounts: () => apiRequest<DemoAccountsResponse>('/auth/demo-accounts', { skipAuthHandler: true }),
  demoLogin: (role: UserRole) =>
    apiRequest<TokenResponse>('/auth/demo-login', { method: 'POST', body: { role }, skipAuthHandler: true }),
  refresh: () => apiRequest<TokenResponse>('/auth/refresh', { method: 'POST', skipAuthHandler: true }),
  logout: () => apiRequest<void>('/auth/logout', { method: 'POST', skipAuthHandler: true }),
  changePassword: (payload: ChangePasswordPayload) =>
    apiRequest<TokenResponse>('/auth/change-password', { method: 'POST', body: payload }),
}

export const usersApi = {
  updateMe: (payload: { full_name?: string; email?: string }) =>
    apiRequest<User>('/users/me', { method: 'PATCH', body: payload }),
  list: () => apiRequest<User[]>('/users'),
  update: (id: number, payload: { role?: UserRole; is_active?: boolean }) =>
    apiRequest<User>(`/users/${id}`, { method: 'PATCH', body: payload }),
}

export const dashboardApi = {
  get: (seasonYear?: number | null) =>
    apiRequest<DashboardData>('/dashboard', { query: { season_year: seasonYear ?? undefined } }),
  counts: () => apiRequest<NavCounts>('/dashboard/counts'),
}

export const fieldsApi = {
  list: (query: Query) => apiRequest<Page<FieldListItem>>('/fields', { query }),
  filters: () => apiRequest<FieldFilterOptions>('/fields/filters'),
  get: (code: string, season?: number | null) =>
    apiRequest<FieldDetail>(`/fields/${encodeURIComponent(code)}`, { query: { season: season ?? undefined } }),
  timeline: (code: string, season?: number | null) =>
    apiRequest<TimelineEvent[]>(`/fields/${encodeURIComponent(code)}/timeline`, { query: { season: season ?? undefined } }),
  evidence: (code: string, season?: number | null) =>
    apiRequest<FieldEvidence>(`/fields/${encodeURIComponent(code)}/evidence`, { query: { season: season ?? undefined } }),
  yieldForecast: (code: string, season?: number | null) =>
    apiRequest<YieldForecast | null>(`/fields/${encodeURIComponent(code)}/yield-forecast`, { query: { season: season ?? undefined } }),
  seasonIntelligence: (code: string, season?: number | null) =>
    apiRequest<SeasonIntelligence | null>(`/fields/${encodeURIComponent(code)}/season-intelligence`, { query: { season: season ?? undefined } }),
  decisionOutput: (code: string, snapshotId?: number | null) =>
    apiRequest<DecisionOutput>(`/fields/${encodeURIComponent(code)}/decision-output`, {
      query: snapshotId != null ? { snapshot_id: snapshotId } : undefined,
    }),
  dataHealth: (code: string, season?: number | null) =>
    apiRequest<FieldDataHealth>(`/fields/${encodeURIComponent(code)}/data-health`, {
      query: { season: season ?? undefined },
    }),
  reEvaluateDataHealth: (code: string, season?: number | null) =>
    apiRequest<FieldDataHealth>(`/fields/${encodeURIComponent(code)}/data-health/re-evaluate`, {
      method: 'POST',
      query: { season: season ?? undefined },
    }),
}

export const alertsApi = {
  list: (query: Query) => apiRequest<Page<Alert>>('/alerts', { query }),
  summary: () => apiRequest<AlertSummary>('/alerts/summary'),
  setStatus: (id: number, status: 'acknowledged' | 'resolved') =>
    apiRequest<Alert>(`/alerts/${id}/status`, { method: 'PATCH', body: { status } }),
  startInvestigation: (id: number) =>
    apiRequest<Investigation>(`/alerts/${id}/investigation`, { method: 'POST' }),
  sendForReview: (id: number) => apiRequest<Investigation>(`/alerts/${id}/send-for-review`, { method: 'POST' }),
}

export const investigationsApi = {
  list: (query: Query) => apiRequest<Page<InvestigationListItem>>('/investigations', { query }),
  get: (id: number) => apiRequest<Investigation>(`/investigations/${id}`),
  create: (payload: InvestigationCreatePayload) =>
    apiRequest<Investigation>('/investigations', { method: 'POST', body: payload }),
  update: (id: number, payload: InvestigationUpdatePayload) =>
    apiRequest<Investigation>(`/investigations/${id}`, { method: 'PATCH', body: payload }),
  addEntry: (id: number, kind: 'observation' | 'note' | 'action', content: string) =>
    apiRequest<Investigation>(`/investigations/${id}/entries`, { method: 'POST', body: { kind, content } }),
  escalate: (id: number, reason: string) =>
    apiRequest<Investigation>(`/investigations/${id}/escalate`, { method: 'POST', body: { reason } }),
  submitForReview: (id: number, notes?: string) =>
    apiRequest<Investigation>(`/investigations/${id}/submit-review`, { method: 'POST', body: { notes } }),
}

export const reviewsApi = {
  list: (query: Query) => apiRequest<Page<ReviewListItem>>('/reviews', { query }),
  counts: () => apiRequest<ReviewCounts>('/reviews/counts'),
  get: (id: number) => apiRequest<ReviewDetail>(`/reviews/${id}`),
  suggestion: (id: number) => apiRequest<ReviewSuggestion>(`/reviews/${id}/suggestion`),
  start: (id: number) => apiRequest<ReviewDetail>(`/reviews/${id}/start`, { method: 'POST' }),
  decide: (id: number, payload: ReviewDecisionPayload) =>
    apiRequest<ReviewDetail>(`/reviews/${id}/decision`, { method: 'POST', body: payload }),
}

export const decisionsApi = {
  list: (query: Query) => apiRequest<Page<DecisionListItem>>('/decisions', { query }),
  filters: () => apiRequest<DecisionFilterOptions>('/decisions/filters'),
  get: (id: number) => apiRequest<DecisionDetail>(`/decisions/${id}`),
  setStatus: (id: number, status: DecisionStatus) =>
    apiRequest<DecisionDetail>(`/decisions/${id}/status`, { method: 'PATCH', body: { status } }),
}

export const settingsApi = {
  get: () => apiRequest<UserPreferences>('/settings'),
  update: (payload: Partial<UserPreferences>) =>
    apiRequest<UserPreferences>('/settings', { method: 'PUT', body: payload }),
}

export const syncApi = {
  status: () => apiRequest<SyncStatus>('/sync/status'),
  start: () => apiRequest<SyncRun>('/sync', { method: 'POST' }),
  runs: (limit = 20) => apiRequest<SyncRun[]>(`/sync/runs?limit=${limit}`),
  schedule: () => apiRequest<SyncSchedule>('/sync/schedule'),
  updateSchedule: (payload: SyncScheduleUpdate) => apiRequest<SyncSchedule>('/sync/schedule', { method: 'PUT', body: payload }),
}
