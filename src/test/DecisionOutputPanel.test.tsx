import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fieldsApi } from '@/api/endpoints'
import { DecisionOutputPanel } from '@/components/risk/DecisionOutputPanel'
import { AuthProvider } from '@/context/AuthContext'
import { PreferencesProvider } from '@/context/PreferencesContext'
import type { DecisionOutput } from '@/types/api'

// Mock matchMedia for jsdom
beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
})

const mockDecisionOutput: DecisionOutput = {
  field_code: 'FIELD-001',
  snapshot_id: 10,
  week_index: 5,
  risk_score: 0.78,
  risk_level: 'HIGH',
  confidence: 0.85,
  primary_driver: 'pest',
  missing_signals: [],
  conflicting_signals: null,
  review_required: true,
  review_reasons: ['High overall risk driven by Pest'],
  priority: 'high',
  recommended_action: 'Schedule targeted scouting and verify pest thresholds',
  action_reason: 'Primary driver is Pest',
  field_status: 'monitoring',
  review_status: null,
  last_decision_type: null,
  decision_is_current: false,
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <PreferencesProvider>{children}</PreferencesProvider>
        </AuthProvider>
      </QueryClientProvider>
    )
  }
}

describe('DecisionOutputPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders recommended action, action reason, priority, and review status for high-risk field', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue(mockDecisionOutput)

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    expect(await screen.findByText('Review required')).toBeInTheDocument()
    expect(screen.getByText('Schedule targeted scouting and verify pest thresholds')).toBeInTheDocument()
    expect(screen.getByText('Primary driver is Pest')).toBeInTheDocument()
    expect(screen.getByText('High overall risk driven by Pest')).toBeInTheDocument()
    expect(screen.getByText('High')).toBeInTheDocument()
  })

  it('renders "No review needed" and "No action recommended" when appropriate', async () => {
    const lowRiskOutput: DecisionOutput = {
      ...mockDecisionOutput,
      review_required: false,
      review_reasons: [],
      priority: 'low',
      recommended_action: null,
      action_reason: null,
    }
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue(lowRiskOutput)

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    expect(await screen.findByText('No review needed')).toBeInTheDocument()
    expect(screen.getByText('No action recommended')).toBeInTheDocument()
    expect(screen.getByText('Low')).toBeInTheDocument()
    expect(screen.queryByText('Action reason')).not.toBeInTheDocument()
  })

  it('does NOT render conflicting signals row when conflicting_signals is null', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue({
      ...mockDecisionOutput,
      conflicting_signals: null,
    })

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('Review required')
    expect(screen.queryByText(/conflicting signals/i)).not.toBeInTheDocument()
  })

  it('does NOT render conflicting signals row when conflicting_signals is false', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue({
      ...mockDecisionOutput,
      conflicting_signals: false,
    })

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('Review required')
    expect(screen.queryByText(/conflicting signals/i)).not.toBeInTheDocument()
  })

  it('DOES render conflicting signals row when conflicting_signals is true', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue({
      ...mockDecisionOutput,
      conflicting_signals: true,
    })

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('Review required')
    expect(screen.getByText(/conflicting signals detected/i)).toBeInTheDocument()
  })

  it('does NOT render conflicting signals row when conflicting_signals is true but hideConflicts is passed', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue({
      ...mockDecisionOutput,
      conflicting_signals: true,
    })

    render(<DecisionOutputPanel fieldCode="FIELD-001" hideConflicts />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('Review required')
    expect(screen.queryByText(/conflicting signals detected/i)).not.toBeInTheDocument()
  })

  it('renders error state and retry is available when query fails', async () => {
    const spy = vi.spyOn(fieldsApi, 'decisionOutput').mockRejectedValue(new Error('Network error'))

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    expect(await screen.findByText('Could not load decision output')).toBeInTheDocument()
    const retryButton = screen.getByRole('button', { name: /try again/i })
    expect(retryButton).toBeInTheDocument()

    // Test retry
    spy.mockResolvedValueOnce(mockDecisionOutput)
    const user = userEvent.setup()
    await user.click(retryButton)

    expect(await screen.findByText('Review required')).toBeInTheDocument()
  })

  it('renders "Awaiting agronomist review" when review_status is pending', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue({
      ...mockDecisionOutput,
      review_status: 'pending',
      last_decision_type: null,
    })

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('Review required')
    expect(screen.getByText('Awaiting agronomist review')).toBeInTheDocument()
  })

  it('renders "Review in progress" when review_status is in_review', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue({
      ...mockDecisionOutput,
      review_status: 'in_review',
      last_decision_type: null,
    })

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('Review required')
    expect(screen.getByText('Review in progress')).toBeInTheDocument()
  })

  it('renders "Decision recorded: Approved" when last_decision_type is approved and decision_is_current', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue({
      ...mockDecisionOutput,
      review_required: false,
      last_decision_type: 'approved',
      review_status: 'completed',
      decision_is_current: true,
    })

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('No review needed')
    expect(screen.getByText('Decision recorded: Approved')).toBeInTheDocument()
  })

  it('renders "Previous decision: Modified" when decision_is_current is false', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue({
      ...mockDecisionOutput,
      review_required: false,
      last_decision_type: 'modified',
      review_status: 'completed',
      decision_is_current: false,
    })

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('No review needed')
    expect(screen.getByText('Previous decision: Modified')).toBeInTheDocument()
  })

  it('shows "Awaiting agronomist review" when pending even with a past decision', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue({
      ...mockDecisionOutput,
      review_status: 'pending',
      last_decision_type: 'modified',
      decision_is_current: false,
    })

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('Review required')
    expect(screen.getByText('Awaiting agronomist review')).toBeInTheDocument()
    expect(screen.queryByText(/previous decision/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/decision recorded/i)).not.toBeInTheDocument()
  })

  it('shows "Review in progress" when in_review even with a past decision', async () => {
    vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue({
      ...mockDecisionOutput,
      review_status: 'in_review',
      last_decision_type: 'approved',
      decision_is_current: false,
    })

    render(<DecisionOutputPanel fieldCode="FIELD-001" />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('Review required')
    expect(screen.getByText('Review in progress')).toBeInTheDocument()
    expect(screen.queryByText(/previous decision/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/decision recorded/i)).not.toBeInTheDocument()
  })

  it('passes snapshotId to the API call when provided', async () => {
    const spy = vi.spyOn(fieldsApi, 'decisionOutput').mockResolvedValue(mockDecisionOutput)

    render(<DecisionOutputPanel fieldCode="FIELD-001" snapshotId={42} />, {
      wrapper: createWrapper(),
    })

    await screen.findByText('Review required')
    expect(spy).toHaveBeenCalledWith('FIELD-001', 42)
  })
})

