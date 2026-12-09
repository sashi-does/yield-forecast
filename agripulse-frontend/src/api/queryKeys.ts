import type { Query } from '@/lib/api-client'

export const qk = {
  me: ['auth', 'me'] as const,
  demoAccounts: ['auth', 'demo-accounts'] as const,
  dashboard: (season?: number | null) => ['dashboard', season ?? 'default'] as const,
  navCounts: ['dashboard', 'counts'] as const,
  fields: (q: Query) => ['fields', 'list', q] as const,
  fieldFilters: ['fields', 'filters'] as const,
  field: (code: string, season?: number | null) => ['fields', 'detail', code, season ?? null] as const,
  fieldTimeline: (code: string, season?: number | null) => ['fields', 'timeline', code, season ?? null] as const,
  fieldEvidence: (code: string, season?: number | null) => ['fields', 'evidence', code, season ?? null] as const,
  fieldYieldForecast: (code: string, season?: number | null) => ['fields', 'yield-forecast', code, season ?? null] as const,
  fieldSeasonIntelligence: (code: string, season?: number | null) =>
    ['fields', 'season-intelligence', code, season ?? null] as const,
  fieldDecisionOutput: (code: string, snapshotId?: number | null) =>
    ['fields', 'decision-output', code, snapshotId ?? null] as const,
  fieldDataHealth: (code: string, season?: number | null) =>
    ['fields', 'data-health', code, season ?? null] as const,
  alerts: (q: Query) => ['alerts', 'list', q] as const,
  alertSummary: ['alerts', 'summary'] as const,
  investigations: (q: Query) => ['investigations', 'list', q] as const,
  investigation: (id: number) => ['investigations', 'detail', id] as const,
  reviews: (q: Query) => ['reviews', 'list', q] as const,
  reviewCounts: ['reviews', 'counts'] as const,
  review: (id: number) => ['reviews', 'detail', id] as const,
  reviewSuggestion: (id: number) => ['reviews', 'suggestion', id] as const,
  decisions: (q: Query) => ['decisions', 'list', q] as const,
  decision: (id: number) => ['decisions', 'detail', id] as const,
  decisionFilters: ['decisions', 'filters'] as const,
  syncStatus: ['sync', 'status'] as const,
  syncRuns: ['sync', 'runs'] as const,
  syncSchedule: ['sync', 'schedule'] as const,
  settings: ['settings'] as const,
  users: ['users'] as const,
}

/** Workflow mutations touch many views; these prefixes are invalidated together. */
export const WORKFLOW_KEYS = [
  ['dashboard'],
  ['fields'],
  ['alerts'],
  ['investigations'],
  ['reviews'],
  ['decisions'],
] as const
