import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, ClipboardCheck, FileSearch, Flag, Hammer, Hourglass, type LucideIcon } from 'lucide-react'
import { useNavigate } from 'react-router'
import { dashboardApi, decisionsApi, investigationsApi, reviewsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { StatCard, type Tone } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'
import type { UserRole } from '@/types/api'

interface WorkItem {
  key: string
  icon: LucideIcon
  tone: Tone
  label: string
  sub: string
  to: string
  value: number | undefined
}

const HEADINGS: Record<UserRole, { title: string; description: string }> = {
  field_manager: { title: 'Your field work', description: 'Alerts to handle, investigations to run and approved actions to carry out' },
  agronomist: { title: 'Your review queue', description: 'Cases sent by field managers that need your expert decision' },
  admin: { title: 'Workflow at a glance', description: 'Open work across field operations and agronomist review' },
}

/** Which tiles each role sees, in order. */
const ROLE_ITEMS: Record<UserRole, string[]> = {
  field_manager: ['newAlerts', 'openInvestigations', 'awaitingAgronomist', 'toImplement'],
  agronomist: ['pendingReviews', 'inReview', 'escalated', 'completedReviews'],
  admin: ['newAlerts', 'openInvestigations', 'pendingReviews', 'inReview', 'escalated', 'toImplement'],
}

const activeAppDecisions = (decision_type: 'approved' | 'modified') =>
  ({ status: 'active', source: 'app', decision_type, page_size: 1 }) as const
const ESCALATED = { status: 'escalated', page_size: 1 } as const

/**
 * Role-specific "what needs me" tiles at the top of the dashboard. Field managers and agronomists
 * see the same data elsewhere, but their work differs (backend roles in app/api/deps.py), so the
 * home page leads with each role's own queue.
 */
export function MyWorkCard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const role = user?.role
  const keys = role ? ROLE_ITEMS[role] : []
  const needs = (...k: string[]) => k.some((x) => keys.includes(x))

  const counts = useQuery({ queryKey: qk.navCounts, queryFn: dashboardApi.counts, enabled: needs('newAlerts', 'openInvestigations') })
  const reviews = useQuery({
    queryKey: qk.reviewCounts,
    queryFn: reviewsApi.counts,
    enabled: needs('awaitingAgronomist', 'pendingReviews', 'inReview', 'completedReviews'),
  })
  const approved = useQuery({
    queryKey: qk.decisions(activeAppDecisions('approved')),
    queryFn: () => decisionsApi.list(activeAppDecisions('approved')),
    enabled: needs('toImplement'),
  })
  const modified = useQuery({
    queryKey: qk.decisions(activeAppDecisions('modified')),
    queryFn: () => decisionsApi.list(activeAppDecisions('modified')),
    enabled: needs('toImplement'),
  })
  const escalated = useQuery({
    queryKey: qk.investigations(ESCALATED),
    queryFn: () => investigationsApi.list(ESCALATED),
    enabled: needs('escalated'),
  })

  if (!role) return null

  const r = reviews.data
  const toImplement = approved.data && modified.data ? approved.data.total + modified.data.total : undefined
  const all: Record<string, WorkItem> = {
    newAlerts: { key: 'newAlerts', icon: AlertTriangle, tone: 'high', label: 'New alerts', sub: 'Acknowledge or start an investigation', to: '/alerts?status=new', value: counts.data?.new_alerts },
    openInvestigations: { key: 'openInvestigations', icon: FileSearch, tone: 'info', label: 'Open investigations', sub: 'Gather evidence, then send for review', to: '/investigations', value: counts.data?.open_investigations },
    awaitingAgronomist: { key: 'awaitingAgronomist', icon: Hourglass, tone: 'violet', label: 'Waiting on agronomist', sub: 'Sent for expert review', to: '/reviews', value: r ? r.pending + r.in_review : undefined },
    toImplement: { key: 'toImplement', icon: Hammer, tone: 'low', label: 'Approved, to implement', sub: 'Carry out and mark implemented', to: '/decisions?source=app&decision_type=approved', value: toImplement },
    pendingReviews: { key: 'pendingReviews', icon: ClipboardCheck, tone: 'violet', label: 'Waiting for review', sub: 'Start and decide', to: '/reviews', value: r?.pending },
    inReview: { key: 'inReview', icon: Hourglass, tone: 'medium', label: 'In review', sub: 'Started, decision not yet made', to: '/reviews?status=in_review', value: r?.in_review },
    escalated: { key: 'escalated', icon: Flag, tone: 'high', label: 'Escalated investigations', sub: 'Add expert notes before review', to: '/investigations?tab=escalated', value: escalated.data?.total },
    completedReviews: { key: 'completedReviews', icon: CheckCircle2, tone: 'low', label: 'Reviews completed', sub: 'Your past decisions', to: '/reviews?status=completed', value: r?.completed },
  }
  const items = keys.map((k) => all[k])
  const anyLoading = [counts, reviews, approved, modified, escalated].some((q) => q.isLoading)
  const heading = HEADINGS[role]

  return (
    <Card>
      <CardHeader title={heading.title} description={heading.description} />
      <CardBody>
        <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${items.length > 4 ? 'xl:grid-cols-3' : 'xl:grid-cols-4'}`}>
          {items.map((it) => (
            <StatCard
              key={it.key}
              icon={it.icon}
              tone={it.tone}
              label={it.label}
              value={it.value ?? '—'}
              sub={it.sub}
              loading={it.value === undefined && anyLoading}
              onClick={() => navigate(it.to)}
            />
          ))}
        </div>
      </CardBody>
    </Card>
  )
}
