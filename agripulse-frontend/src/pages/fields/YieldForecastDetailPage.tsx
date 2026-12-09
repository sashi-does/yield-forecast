import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fieldsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { axisProps, CHART_COLORS, ChartTooltip, Legend } from '@/components/charts/ChartParts'
import { FieldEvidenceDetailHeader } from '@/components/risk/FieldEvidenceDetailHeader'
import { DemoCorner, DemoMarker } from '@/components/risk/DemoMarker'
import { Badge } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { KeyValue } from '@/components/ui/Misc'
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States'
import { formatDateTime, formatPercent } from '@/lib/format'
import { resolveFieldEvidence } from '@/lib/demoFieldEvidence'
import { humanize } from '@/lib/labels'
import { evidenceReturnLabel, evidenceReturnTo } from '@/lib/fieldEvidenceRoutes'

const number = (value: number | null | undefined, digits = 1) =>
  value == null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: digits })

export function YieldForecastDetailPage() {
  const { fieldCode = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const requestedSeason = Number(params.get('season')) || null
  const requestedWeek = Number(params.get('week')) || null
  const field = useQuery({ queryKey: qk.field(fieldCode, requestedSeason), queryFn: () => fieldsApi.get(fieldCode, requestedSeason) })
  const evidence = useQuery({ queryKey: qk.fieldEvidence(fieldCode, requestedSeason), queryFn: () => fieldsApi.evidence(fieldCode, requestedSeason) })

  const weeks = useMemo(() => {
    if (!field.data || !evidence.data) return []
    return [...new Set([
      ...field.data.history.map((item) => item.week_index),
      ...(evidence.data.yield_forecast_history ?? []).map((item) => item.week_index),
      ...(evidence.data.yield_forecast_shap_explanations ?? []).map((item) => item.week_index),
      ...(evidence.data.yield_forecast ? [evidence.data.yield_forecast.week_index] : []),
      ...(evidence.data.yield_forecast_shap_explanation ? [evidence.data.yield_forecast_shap_explanation.week_index] : []),
    ])].sort((left, right) => right - left)
  }, [field.data, evidence.data])

  if (field.isLoading || evidence.isLoading) return <PageLoader label="Loading yield forecast…" />
  if (field.error || evidence.error || !field.data || !evidence.data) {
    return <ErrorState error={field.error ?? evidence.error} onRetry={() => { void field.refetch(); void evidence.refetch() }} />
  }

  const selectedSeason = requestedSeason ?? field.data.season_year
  const week = requestedWeek ?? field.data.snapshot?.week_index ?? evidence.data.yield_forecast?.week_index ?? weeks[0] ?? null
  const resolved = resolveFieldEvidence(evidence.data, {
    fieldCode,
    seasonYear: selectedSeason,
    weekIndex: week,
    cropType: field.data.crop_type,
    riskLevel: field.data.risk?.risk_level ?? null,
    riskScore: field.data.risk?.overall_risk_score ?? null,
    confidenceScore: field.data.risk?.confidence_score ?? null,
    primaryDriver: field.data.risk?.primary_driver_label ?? null,
    historicalYieldBaseline: field.data.profile.historical_yield_baseline,
  })
  const forecast = resolved.yieldForecast
  const explanation = resolved.shapExplanation
  const history = [...resolved.yieldForecastHistory].sort((left, right) => left.week_index - right.week_index)
  const chartData = history.map((item) => ({ ...item, label: `W${item.week_index}` }))
  const seasons = [...new Set([field.data.season_year, ...field.data.profile.seasons])].sort((left, right) => right - left)
  const backTo = evidenceReturnTo(params.get('return_to'), fieldCode)
  const updateContext = (season: number, selectedWeek: number | null) => {
    const next = new URLSearchParams(params)
    next.set('season', String(season))
    if (selectedWeek == null) next.delete('week')
    else next.set('week', String(selectedWeek))
    setParams(next)
  }

  return (
    <div className="space-y-6">
      <FieldEvidenceDetailHeader
        field={field.data}
        title="Yield forecast"
        description={resolved.yieldForecastIsDemo
          ? 'Local demo estimate derived from this field’s current risk state'
          : 'Pipeline forecast, uncertainty range, model metadata, and week-matched feature explanations'}
        season={selectedSeason}
        seasons={seasons}
        week={week}
        weeks={weeks}
        backTo={backTo}
        backLabel={evidenceReturnLabel(params.get('return_to'))}
        demo={resolved.yieldForecastIsDemo || resolved.shapExplanationIsDemo}
        onSeasonChange={(season) => updateContext(season, null)}
        onWeekChange={(selectedWeek) => updateContext(selectedSeason, selectedWeek)}
      />

      {forecast ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Forecast yield" value={forecast.forecast != null ? `${number(forecast.forecast)} bu/ac` : '—'} />
            <Metric label="Forecast range" value={`${number(forecast.lower, 0)}–${number(forecast.upper, 0)} bu/ac`} />
            <Metric label="Confidence" value={formatPercent(forecast.confidence)} />
            <Metric label="Data completeness" value={formatPercent(forecast.data_completeness)} />
          </div>

          <Card>
            <CardHeader title="Forecast progression" description={`Forecasts published for ${selectedSeason} · by pipeline week`} />
            <CardBody className="space-y-3">
              {chartData.length ? (
                <>
                  <div className="h-[280px]" role="img" aria-label={`Yield forecast history for ${fieldCode}`}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                        <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
                        <XAxis dataKey="label" {...axisProps} dy={6} />
                        <YAxis {...axisProps} width={54} tickFormatter={(value: number) => `${value}`} />
                        <Tooltip
                          cursor={{ stroke: 'var(--line-strong)' }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null
                            const point = payload[0]?.payload as (typeof chartData)[number]
                            return <ChartTooltip title={`Pipeline week ${point.week_index}`} rows={[
                              { label: 'Forecast', value: `${number(point.forecast)} bu/ac`, color: CHART_COLORS.brand },
                              { label: 'Lower bound', value: `${number(point.lower)} bu/ac` },
                              { label: 'Upper bound', value: `${number(point.upper)} bu/ac` },
                              { label: 'Confidence', value: formatPercent(point.confidence) },
                            ]} />
                          }}
                        />
                        <Line type="monotone" dataKey="forecast" name="Forecast" stroke={CHART_COLORS.brand} strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 5 }} connectNulls={false} isAnimationActive={false} />
                        <Line type="monotone" dataKey="lower" name="Lower bound" stroke={CHART_COLORS.muted} strokeDasharray="5 4" strokeWidth={1.5} dot={false} connectNulls={false} isAnimationActive={false} />
                        <Line type="monotone" dataKey="upper" name="Upper bound" stroke={CHART_COLORS.accent} strokeDasharray="5 4" strokeWidth={1.5} dot={false} connectNulls={false} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <Legend items={[{ label: 'Forecast', color: CHART_COLORS.brand }, { label: 'Lower bound', color: CHART_COLORS.muted, dashed: true }, { label: 'Upper bound', color: CHART_COLORS.accent, dashed: true }]} />
                </>
              ) : (
                <EmptyState title="No forecast history" />
              )}
            </CardBody>
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title="Forecast model details" description={`Week ${forecast.week_index}${forecast.status ? ` · ${humanize(forecast.status.toLowerCase())}` : ''}`} />
              <CardBody>
                <KeyValue
                  columns={2}
                  items={[
                    { label: 'Model', value: forecast.model ?? '—' },
                    { label: 'Model version', value: forecast.model_version ?? '—' },
                    { label: 'Season day', value: forecast.season_day ?? '—' },
                    { label: 'Features used', value: forecast.feature_count ?? '—' },
                    { label: 'Missing features', value: forecast.missing_feature_count ?? '—' },
                    { label: 'P90 absolute error estimate', value: forecast.uncertainty_p90_abs_error != null ? `${number(forecast.uncertainty_p90_abs_error)} bu/ac` : '—' },
                    { label: 'Latest available week', value: forecast.latest_available_week ?? '—' },
                    { label: 'Generated', value: formatDateTime(forecast.generated_at) },
                    { label: 'Historical yield baseline', value: field.data.profile.historical_yield_baseline != null ? `${number(field.data.profile.historical_yield_baseline)} bu/ac` : '—' },
                  ]}
                />
              </CardBody>
            </Card>

            <Card className="relative">
              {resolved.shapExplanationIsDemo && <DemoCorner />}
              <CardHeader title="Forecast explanation" description={`Feature contributions aligned to week ${forecast.week_index}`} action={explanation ? <Badge tone="neutral">{resolved.shapExplanationIsDemo ? 'Demo' : 'XGBoost'} · W{explanation.week_index}</Badge> : undefined} />
              <CardBody>
                {explanation?.top_features.length ? (
                  <div className="space-y-4">
                    {explanation.xgboost_forecast != null && <p className="text-sm text-ink-2">Explained model output: <span className="tabular font-semibold text-ink">{number(explanation.xgboost_forecast)} bu/ac</span></p>}
                    <div className="space-y-3">
                      {explanation.top_features.map((item, index) => {
                        const magnitude = Math.abs(item.shap_value ?? 0)
                        const maxMagnitude = Math.max(1, ...explanation.top_features.map((feature) => Math.abs(feature.shap_value ?? 0)))
                        const positive = (item.shap_value ?? 0) >= 0
                        return (
                          <div key={item.feature ?? index} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
                            <span className="truncate text-[13px] font-medium text-ink" title={item.feature ?? undefined}>{item.feature ? humanize(item.feature.toLowerCase()) : 'Unnamed feature'}</span>
                            <span className={`tabular text-[13px] font-semibold ${positive ? 'text-brand-ink' : 'text-high-ink'}`}>{item.shap_value == null ? '—' : `${positive ? '+' : ''}${number(item.shap_value, 3)}`}</span>
                            <div className="col-span-2 h-2 overflow-hidden rounded-full bg-surface-2">
                              <div className={`h-full rounded-full ${positive ? 'bg-brand' : 'bg-high'}`} style={{ width: `${Math.max(3, (magnitude / maxMagnitude) * 100)}%` }} />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <p className="border-t border-line pt-3 text-xs text-ink-3">
                      {resolved.shapExplanationIsDemo
                        ? 'Illustrative contributions generated from the current field-risk state; not produced by the forecasting model.'
                        : 'Positive values raise the XGBoost output; negative values lower it. These are model contributions, not field-level causal effects.'}
                    </p>
                  </div>
                ) : (
                  <EmptyState title="No SHAP explanation for this week" description="The explanation is only shown when its field, season, and week match this forecast." />
                )}
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader title="Forecast history" description="Source-reported forecasts; gaps are left as gaps." />
            <CardBody>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-[13px]">
                  <thead className="border-b border-line text-xs text-ink-3">
                    <tr>{['Week', 'Forecast', 'Lower', 'Upper', 'Confidence', 'Completeness', 'Status', 'Generated'].map((label) => <th key={label} className="py-2 pr-4 font-medium">{label}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {history.map((item) => (
                      <tr key={item.week_index} className={item.week_index === week ? 'bg-brand-soft/50' : undefined}>
                        <td className="py-2.5 pr-4 font-medium text-ink"><span className="inline-flex items-center gap-1.5">W{item.week_index}{resolved.yieldForecastIsDemo && item.week_index === week && <DemoMarker />}</span></td>
                        <td className="py-2.5 pr-4 tabular">{number(item.forecast)}</td>
                        <td className="py-2.5 pr-4 tabular">{number(item.lower)}</td>
                        <td className="py-2.5 pr-4 tabular">{number(item.upper)}</td>
                        <td className="py-2.5 pr-4 tabular">{formatPercent(item.confidence)}</td>
                        <td className="py-2.5 pr-4 tabular">{formatPercent(item.data_completeness)}</td>
                        <td className="py-2.5 pr-4">{item.status ? humanize(item.status.toLowerCase()) : '—'}</td>
                        <td className="py-2.5 pr-4 whitespace-nowrap">{formatDateTime(item.generated_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>
        </>
      ) : (
        <Card>
          <EmptyState title={`No yield forecast for week ${week ?? '—'}`} description="The pipeline has no forecast aligned to this field, season, and week." />
        </Card>
      )}

      {evidence.data.yield_history.length > 0 && (
        <Card>
          <CardHeader title="Observed yield history" description="Harvest observations from prior seasons" />
          <CardBody>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-[13px]">
                <thead className="border-b border-line text-xs text-ink-3"><tr>{['Season', 'Actual yield', 'Status'].map((label) => <th key={label} className="py-2 pr-4 font-medium">{label}</th>)}</tr></thead>
                <tbody className="divide-y divide-line">
                  {evidence.data.yield_history.map((item) => <tr key={item.season_year}><td className="py-2.5 pr-4">{item.season_year}</td><td className="py-2.5 pr-4 tabular">{item.actual_yield != null ? `${number(item.actual_yield)} ${item.unit}` : '—'}</td><td className="py-2.5 pr-4">{item.status ?? '—'}</td></tr>)}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardBody className="py-4">
        <p className="text-xs text-ink-3">{label}</p>
        <p className="mt-1 text-lg font-semibold text-ink">{value}</p>
      </CardBody>
    </Card>
  )
}