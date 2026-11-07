import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChartNoAxesCombined, TrendingUp } from 'lucide-react'
import { Link } from 'react-router'
import { fieldsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody } from '@/components/ui/Card'
import { DemoCorner } from '@/components/risk/DemoMarker'
import { formatPercent } from '@/lib/format'
import { humanize } from '@/lib/labels'
import { resolveFieldEvidence } from '@/lib/demoFieldEvidence'
import { fieldEvidenceHref } from '@/lib/fieldEvidenceRoutes'

const number = (value: number | null | undefined, digits = 1) =>
  value == null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: digits })

export function FieldEvidenceCards({
  fieldCode,
  season,
  weekIndex,
  returnTo,
  cropType,
  riskLevel,
  riskScore,
  confidenceScore,
  primaryDriver,
  historicalYieldBaseline,
}: {
  fieldCode: string
  season: number
  weekIndex: number | null
  returnTo: string
  cropType?: string
  riskLevel?: string | null
  riskScore?: number | null
  confidenceScore?: number | null
  primaryDriver?: string | null
  historicalYieldBaseline?: number | null
}) {
  const evidence = useQuery({
    queryKey: qk.fieldEvidence(fieldCode, season),
    queryFn: () => fieldsApi.evidence(fieldCode, season),
  })
  const payload = evidence.data
  const pinToSnapshot = returnTo.split('?')[0]?.startsWith('/reviews/') ?? false
  const resolved = payload
    ? resolveFieldEvidence(payload, {
        fieldCode,
        seasonYear: season,
        weekIndex,
        cropType: cropType ?? 'Unknown',
        riskLevel: riskLevel ?? null,
        riskScore: riskScore ?? null,
        confidenceScore: confidenceScore ?? null,
        primaryDriver: primaryDriver ?? null,
        historicalYieldBaseline: historicalYieldBaseline ?? null,
      }, { preferLatestSource: !pinToSnapshot })
    : undefined
  const intelligence = resolved?.seasonIntelligence
  const forecast = resolved?.yieldForecast
  const intelligenceWeek = intelligence?.week_index ?? weekIndex
  const forecastWeek = forecast?.week_index ?? weekIndex
  const explanation = resolved?.shapExplanation
  const deviationTo = fieldEvidenceHref(fieldCode, 'season-deviation', season, intelligenceWeek, returnTo)
  const yieldTo = fieldEvidenceHref(fieldCode, 'yield-forecast', season, forecastWeek, returnTo)

  return (
    <section className="grid gap-4 lg:grid-cols-2" aria-label="Season and yield intelligence">
      <Link to={deviationTo} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        <Card className="relative h-full transition-colors group-hover:border-brand/50">
          {resolved?.seasonIntelligenceIsDemo && <DemoCorner />}
          <CardBody className="flex h-full flex-col gap-4 pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink">
                  <TrendingUp className="size-5" />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">Season deviation</h2>
                  <p className="text-xs text-ink-3">Field {fieldCode} · {season}{intelligenceWeek != null ? ` · W${intelligenceWeek}` : ''}{weekIndex != null && intelligenceWeek !== weekIndex ? ` · risk W${weekIndex}` : ''}</p>
                </div>
              </div>
              <ArrowUpRight className="size-4 text-ink-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </div>
            {evidence.isLoading ? (
              <p className="text-sm text-ink-3">Loading season assessment…</p>
            ) : intelligence ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={intelligence.deviation_level === 'HIGH' ? 'high' : intelligence.deviation_level === 'LOW' ? 'low' : 'medium'}>
                  {humanize((intelligence.deviation_state ?? intelligence.state ?? 'Assessment available').toLowerCase())}
                </Badge>
                {intelligence.deviation_level && <span className="text-xs text-ink-3">{humanize(intelligence.deviation_level.toLowerCase())} deviation</span>}
                <span className="text-xs text-ink-3">Confidence {intelligence.sde_confidence ? humanize(intelligence.sde_confidence.toLowerCase()) : '—'}</span>
                {intelligence.deviation_duration_weeks != null && (
                  <span className="text-xs text-ink-3">{number(intelligence.deviation_duration_weeks, 0)} wk duration</span>
                )}
              </div>
            ) : (
              <p className="text-sm text-ink-3">No season assessment for this field and week.</p>
            )}
            <span className="mt-auto inline-flex items-center gap-1 text-[13px] font-semibold text-brand-ink">
              Open season detail <ArrowUpRight className="size-3.5" />
            </span>
          </CardBody>
        </Card>
      </Link>

      <Link to={yieldTo} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        <Card className="relative h-full transition-colors group-hover:border-brand/50">
          {(resolved?.yieldForecastIsDemo || resolved?.shapExplanationIsDemo) && <DemoCorner />}
          <CardBody className="flex h-full flex-col gap-4 pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-info/10 text-info">
                  <ChartNoAxesCombined className="size-5" />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">Yield forecast</h2>
                  <p className="text-xs text-ink-3">Field {fieldCode} · {season}{forecastWeek != null ? ` · W${forecastWeek}` : ''}{weekIndex != null && forecastWeek !== weekIndex ? ` · risk W${weekIndex}` : ''}</p>
                </div>
              </div>
              <ArrowUpRight className="size-4 text-ink-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </div>
            {evidence.isLoading ? (
              <p className="text-sm text-ink-3">Loading yield forecast…</p>
            ) : forecast ? (
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="tabular text-xl font-semibold text-ink">{number(forecast.forecast)} bu/ac</span>
                <span className="text-xs text-ink-3">Range {number(forecast.lower, 0)}–{number(forecast.upper, 0)}</span>
                <span className="text-xs text-ink-3">Confidence {formatPercent(forecast.confidence)}</span>
                {explanation?.top_features[0]?.feature && (
                  <span className="w-full text-xs text-ink-3">
                    Top model feature: {humanize(explanation.top_features[0].feature.toLowerCase())}
                  </span>
                )}
              </div>
            ) : (
              <p className="text-sm text-ink-3">No forecast for this field and week.</p>
            )}
            <span className="mt-auto inline-flex items-center gap-1 text-[13px] font-semibold text-brand-ink">
              Open yield detail <ArrowUpRight className="size-3.5" />
            </span>
          </CardBody>
        </Card>
      </Link>
    </section>
  )
}