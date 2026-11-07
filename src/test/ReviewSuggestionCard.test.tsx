import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { reviewsApi } from '@/api/endpoints'
import { ReviewSuggestionCard, SuggestionOutcome } from '@/pages/reviews/ReviewSuggestionCard'
import type { ReviewSuggestion } from '@/types/api'

const suggestion: ReviewSuggestion = {
  action: 'approve',
  reasons: [
    'Soybean Aphid at 296.7 aphids per plant vs threshold 250 (1.19× the economic threshold), scouted 2026-07-13.',
    'Pest pressure is at or above the level where treatment pays off.',
  ],
  scouting: { pest: 'Soybean Aphid', count: 296.7, unit: 'aphids per plant', threshold: 250, et_ratio: 1.19, scouted_on: '2026-07-13' },
  similar: {
    criteria: 'main driver Pest, pests 1–1.5× threshold, medium risk',
    total: 61,
    outcomes: { approved: 42, modified: 0, rejected: 19, further_investigation: 0 },
    approve_rate: 0.6885,
    decision_ids: [120, 101],
  },
  basis: 'rules-v1',
}

function wrap(children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  )
}

afterEach(() => vi.restoreAllMocks())

describe('ReviewSuggestionCard', () => {
  it('shows the suggested decision, its reasons and similar past cases', async () => {
    vi.spyOn(reviewsApi, 'suggestion').mockResolvedValue(suggestion)
    render(wrap(<ReviewSuggestionCard reviewId={7} />))

    expect(await screen.findByText('Approve')).toBeInTheDocument()
    expect(screen.getByText(/1\.19× the economic threshold/)).toBeInTheDocument()
    expect(screen.getByText(/61 cases/)).toBeInTheDocument()
    expect(screen.getByText('69%')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '#120' })).toHaveAttribute('href', '/decisions/120')
    expect(reviewsApi.suggestion).toHaveBeenCalledWith(7)
  })

  it('says when there are not enough similar cases', async () => {
    vi.spyOn(reviewsApi, 'suggestion').mockResolvedValue({ ...suggestion, action: 'request_investigation', similar: null })
    render(wrap(<ReviewSuggestionCard reviewId={8} />))
    expect(await screen.findByText('Request further investigation')).toBeInTheDocument()
    expect(screen.getByText(/Not enough similar past cases/)).toBeInTheDocument()
  })
})

describe('SuggestionOutcome', () => {
  it('marks whether the decision followed the suggestion', () => {
    const { rerender } = render(wrap(<SuggestionOutcome suggested="approve" decided="modified" />))
    expect(screen.getByText('Followed')).toBeInTheDocument()
    rerender(wrap(<SuggestionOutcome suggested="approve" decided="rejected" />))
    expect(screen.getByText('Agronomist chose differently')).toBeInTheDocument()
    rerender(wrap(<SuggestionOutcome suggested={null} decided="rejected" />))
    expect(screen.queryByText(/Suggested:/)).not.toBeInTheDocument()
  })
})
