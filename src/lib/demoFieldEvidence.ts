import type { FieldEvidence, ForecastShapExplanation, SeasonIntelligence, YieldForecast } from '@/types/api'

export interface DemoFieldContext {
  fieldCode: string
  seasonYear: number
  weekIndex: number | null
  cropType: string
  riskLevel: string | null
  riskScore: number | null
  confidenceScore: number | null
  primaryDriver: string | null
  historicalYieldBaseline?: number | null
}

export interface ResolvedFieldEvidence {
  seasonIntelligence: SeasonIntelligence
  seasonIntelligenceIsDemo: boolean
  seasonIntelligenceHistory: SeasonIntelligence[]
  yieldForecast: YieldForecast
  yieldForecastIsDemo: boolean
  yieldForecastHistory: YieldForecast[]
  shapExplanation: ForecastShapExplanation
  shapExplanationIsDemo: boolean
  shapExplanations: ForecastShapExplanation[]
}

export type DemoEvidenceSource = Partial<Pick<
  FieldEvidence,
  | 'season_intelligence'
  | 'season_intelligence_history'
  | 'yield_forecast'
  | 'yield_forecast_history'
  | 'yield_forecast_shap_explanation'
  | 'yield_forecast_shap_explanations'
  | 'yield_history'
>>

type Severity = 'low' | 'medium' | 'high'

function severityOf(context: DemoFieldContext): Severity {
  const level = context.riskLevel?.toUpperCase()
  if (level === 'HIGH' || (context.riskScore ?? 0) >= 0.7) return 'high'
  if (level === 'MEDIUM' || (context.riskScore ?? 0) >= 0.35) return 'medium'
  return 'low'
}

function demoConfidence(context: DemoFieldContext, severity: Severity): number {
  if (context.confidenceScore != null) return Math.min(Math.max(context.confidenceScore, 0), 1)
  return severity === 'high' ? 0.58 : severity === 'medium' ? 0.72 : 0.88
}

function confidenceLabel(score: number): string {
  return score >= 0.75 ? 'HIGH' : score >= 0.5 ? 'MEDIUM' : 'LOW'
}

function historicalYield(source: DemoEvidenceSource, context: DemoFieldContext): number {
  if (context.historicalYieldBaseline != null) return context.historicalYieldBaseline
  const observed = (source.yield_history ?? [])
    .map((item) => item.actual_yield)
    .filter((value): value is number => value != null && Number.isFinite(value))
  if (observed.length) return observed.reduce((sum, value) => sum + value, 0) / observed.length
  const crop = context.cropType.toLowerCase()
  if (crop.includes('corn') || crop.includes('maize')) return 180
  if (crop.includes('soy')) return 58
  return 100
}

function contextFingerprint(context: DemoFieldContext, week: number, kind: string): string {
  return [
    'agripulse-demo-v1',
    kind,
    context.fieldCode,
    context.seasonYear,
    week,
    context.cropType,
    context.riskLevel ?? 'unknown',
    context.riskScore == null ? 'unknown' : context.riskScore.toFixed(4),
    context.confidenceScore == null ? 'unknown' : context.confidenceScore.toFixed(4),
    context.primaryDriver ?? 'unknown',
    context.historicalYieldBaseline ?? 'unknown',
  ].join(':')
}

function cachedDemo<T>(context: DemoFieldContext, week: number, kind: string, create: () => T): T {
  const key = `agripulse.demo-evidence:${encodeURIComponent(context.fieldCode)}:${context.seasonYear}:${week}:${kind}`
  const fingerprint = contextFingerprint(context, week, kind)
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(key)
      if (saved) {
        const parsed = JSON.parse(saved) as { fingerprint?: string; value?: T }
        if (parsed.fingerprint === fingerprint && parsed.value != null) return parsed.value
      }
    } catch {
      // Storage can be disabled; the current page can still show a generated demo.
    }
  }

  const value = create()
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, JSON.stringify({ fingerprint, value }))
    } catch {
      // Keep the generated value for this render if storage is unavailable.
    }
  }
  return value
}

function latest<T extends { week_index: number }>(items: T[]): T | undefined {
  return [...items].sort((left, right) => right.week_index - left.week_index)[0]
}

function normalizeSeason(item: SeasonIntelligence): SeasonIntelligence {
  return {
    ...item,
    sde_confidence: item.sde_confidence ?? item.confidence ?? null,
  }
}

function normalizeForecast(item: YieldForecast): YieldForecast {
  return {
    ...item,
    forecast: item.forecast ?? item.predicted_yield ?? null,
    feature_count: item.feature_count ?? item.shap_explanations?.length ?? null,
    missing_feature_count: item.missing_feature_count ?? null,
  }
}

function normalizeShap(item: ForecastShapExplanation): ForecastShapExplanation {
  return {
    ...item,
    top_features: item.top_features ?? [],
  }
}

function sourceForWeek<T extends { week_index: number }>(
  history: T[],
  summary: T | null | undefined,
  week: number,
  preferLatestSource: boolean,
): T | undefined {
  const rows = history.length ? history : summary ? [summary] : []
  return rows.find((item) => item.week_index === week) ?? (
    preferLatestSource ? summary ?? latest(rows) : undefined
  )
}

function mergeHistory<T extends { week_index: number }>(real: T[], fallback: T, fallbackIsDemo: boolean): T[] {
  const byWeek = new Map(real.map((item) => [item.week_index, item]))
  if (fallbackIsDemo && !byWeek.has(fallback.week_index)) byWeek.set(fallback.week_index, fallback)
  return [...byWeek.values()].sort((left, right) => right.week_index - left.week_index)
}

export function resolveFieldEvidence(
  source: DemoEvidenceSource,
  context: DemoFieldContext,
  options: { preferLatestSource?: boolean } = {},
): ResolvedFieldEvidence {
  const seasonRows = (source.season_intelligence_history?.length
    ? source.season_intelligence_history
    : source.season_intelligence
      ? [source.season_intelligence]
      : []).map(normalizeSeason)
  const forecastRows = (source.yield_forecast_history?.length
    ? source.yield_forecast_history
    : source.yield_forecast
      ? [source.yield_forecast]
      : []).map(normalizeForecast)
  const nestedShapRows = source.yield_forecast
    ? (source.yield_forecast.shap_explanations ?? []).map((item) => ({
        week_index: source.yield_forecast!.week_index,
        xgboost_forecast: source.yield_forecast!.forecast ?? source.yield_forecast!.predicted_yield ?? null,
        top_features: [{ feature: item.feature, shap_value: item.impact }],
      }))
    : []
  const shapRows = (source.yield_forecast_shap_explanations?.length
    ? source.yield_forecast_shap_explanations
    : source.yield_forecast_shap_explanation
      ? [source.yield_forecast_shap_explanation]
      : nestedShapRows).map(normalizeShap)
  const week = context.weekIndex ?? latest(seasonRows)?.week_index
    ?? latest(forecastRows)?.week_index ?? 1
  const preferLatestSource = options.preferLatestSource ?? false
  const realSeason = sourceForWeek(
    seasonRows,
    undefined,
    week,
    preferLatestSource,
  )
  const realForecast = sourceForWeek(
    forecastRows,
    undefined,
    week,
    preferLatestSource,
  )
  const severity = severityOf(context)
  const confidence = demoConfidence(context, severity)
  const confidenceText = confidenceLabel(confidence)
  const baseYield = historicalYield(source, context)
  const riskScore = context.riskScore ?? (severity === 'high' ? 0.78 : severity === 'medium' ? 0.48 : 0.2)

  const seasonIntelligenceIsDemo = realSeason == null
  const seasonIntelligence = realSeason ?? cachedDemo(context, week, 'season', () => {
    const deviationLevel = severity === 'high' ? 'HIGH' : severity === 'medium' ? 'MEDIUM' : 'LOW'
    const deviationState = severity === 'high' ? 'SUSTAINED_DEVIATION' : severity === 'medium' ? 'DEVIATING' : 'NO_DEVIATION'
    const progress = week < 8 ? 'VEGETATIVE' : 'REPRODUCTIVE'
    return {
      week_index: week,
      state: deviationState,
      season_day: week * 7,
      deviation_state: deviationState,
      deviation_level: deviationLevel,
      deviation_direction: severity === 'low' ? 'STABLE' : 'NEGATIVE',
      sde_confidence: confidenceText,
      multi_signal_confirmed: severity !== 'low',
      season_progression: progress,
      vegetation_condition: severity === 'high' ? 'STRESSED' : severity === 'medium' ? 'WATCH' : 'HEALTHY',
      pressure_condition: severity === 'high' ? 'ELEVATED_PRESSURE' : severity === 'medium' ? 'WATCH' : 'NORMAL',
      primary_driver: context.primaryDriver ?? 'RISK_STATUS',
      evidence_level: 'DEMO',
      available_signal_count: 5,
      abnormal_signal_count: severity === 'high' ? 3 : severity === 'medium' ? 1 : 0,
      signals_confirming_count: severity === 'high' ? 3 : severity === 'medium' ? 1 : 0,
      missing_signal_count: 0,
      deviation_onset_week: severity === 'low' ? null : Math.max(1, week - (severity === 'high' ? 3 : 1)),
      deviation_duration_weeks: severity === 'high' ? 3 : severity === 'medium' ? 1 : 0,
      current_condition_duration_weeks: 1,
      state_reason: `Local demo estimate based on current ${context.riskLevel ?? 'field'} risk status (${Math.round(riskScore * 100)}%).`,
      model_version: 'DEMO_LOCAL_V1',
      calculated_at: new Date().toISOString(),
    } satisfies SeasonIntelligence
  })

  const yieldForecastIsDemo = realForecast == null
  const yieldForecast = realForecast ?? cachedDemo(context, week, 'yield', () => {
    const adjustment = severity === 'high' ? 0.14 : severity === 'medium' ? 0.06 : -0.02
    const forecast = Math.round(baseYield * (1 - adjustment) * 10) / 10
    const margin = Math.round(baseYield * (severity === 'high' ? 0.12 : severity === 'medium' ? 0.08 : 0.05) * 10) / 10
    const completeness = severity === 'high' ? 0.68 : severity === 'medium' ? 0.82 : 0.94
    return {
      week_index: week,
      forecast,
      lower: Math.max(0, Math.round((forecast - margin) * 10) / 10),
      upper: Math.round((forecast + margin) * 10) / 10,
      confidence,
      status: `DEMO_${severity.toUpperCase()}_ESTIMATE`,
      model: 'Local demo estimator',
      model_version: 'DEMO_LOCAL_V1',
      season_day: week * 7,
      feature_count: 5,
      missing_feature_count: 0,
      data_completeness: completeness,
      uncertainty_p90_abs_error: Math.round(margin * 1.2 * 10) / 10,
      latest_available_week: week,
      generated_at: new Date().toISOString(),
    } satisfies YieldForecast
  })

  const realExplanation = shapRows.find((item) => item.week_index === yieldForecast.week_index)
  const shapExplanationIsDemo = realExplanation == null
  const shapExplanation = realExplanation ?? cachedDemo(context, yieldForecast.week_index, 'shap', () => {
    const negative = severity !== 'low'
    const primary = (context.primaryDriver ?? 'field risk')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'field_risk'
    const direction = negative ? -1 : 1
    const magnitude = severity === 'high' ? 3.2 : severity === 'medium' ? 1.6 : 0.7
    return {
      week_index: yieldForecast.week_index,
      xgboost_forecast: yieldForecast.forecast,
      top_features: [
        { feature: `${primary}_pressure`, shap_value: direction * magnitude },
        { feature: 'weather_disease_signal', shap_value: direction * magnitude * 0.72 },
        { feature: 'ndvi_stress', shap_value: direction * magnitude * 0.54 },
        { feature: 'historical_yield_baseline', shap_value: magnitude * 0.38 },
        { feature: 'data_completeness', shap_value: direction * magnitude * 0.2 },
      ],
    } satisfies ForecastShapExplanation
  })

  return {
    seasonIntelligence,
    seasonIntelligenceIsDemo,
    seasonIntelligenceHistory: mergeHistory(seasonRows, seasonIntelligence, seasonIntelligenceIsDemo),
    yieldForecast,
    yieldForecastIsDemo,
    yieldForecastHistory: mergeHistory(forecastRows, yieldForecast, yieldForecastIsDemo),
    shapExplanation,
    shapExplanationIsDemo,
    shapExplanations: mergeHistory(shapRows, shapExplanation, shapExplanationIsDemo),
  }
}
