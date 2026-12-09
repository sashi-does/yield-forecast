import { beforeEach, describe, expect, it } from 'vitest'
import { resolveFieldEvidence } from '@/lib/demoFieldEvidence'
import type { FieldEvidence } from '@/types/api'

const context = {
  fieldCode: 'FLD-DEMO',
  seasonYear: 2026,
  weekIndex: 12,
  cropType: 'Soybean',
  riskLevel: 'HIGH',
  riskScore: 0.82,
  confidenceScore: 0.61,
  primaryDriver: 'Pest',
  historicalYieldBaseline: 60,
}

const emptyEvidence: Partial<FieldEvidence> = {
  yield_history: [],
  season_intelligence_history: [],
  yield_forecast_history: [],
  yield_forecast_shap_explanations: [],
}

describe('resolveFieldEvidence', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('generates and persists status-driven demo season, yield and SHAP data when source rows are absent', () => {
    const first = resolveFieldEvidence(emptyEvidence, context)
    const second = resolveFieldEvidence(emptyEvidence, context)

    expect(first.seasonIntelligenceIsDemo).toBe(true)
    expect(first.seasonIntelligence.deviation_level).toBe('HIGH')
    expect(first.seasonIntelligence.deviation_state).toBe('SUSTAINED_DEVIATION')
    expect(first.yieldForecastIsDemo).toBe(true)
    expect(first.yieldForecast.forecast).toBeLessThan(60)
    expect(first.shapExplanationIsDemo).toBe(true)
    expect(first.shapExplanation.week_index).toBe(12)
    expect(first.seasonIntelligence).toEqual(second.seasonIntelligence)
    expect(first.yieldForecast).toEqual(second.yieldForecast)
    expect(first.shapExplanation).toEqual(second.shapExplanation)
    expect(window.localStorage.length).toBe(3)
  })

  it('generates a normal demo state and forecast for low-risk fields', () => {
    const normal = resolveFieldEvidence(emptyEvidence, {
      ...context,
      fieldCode: 'FLD-NORMAL',
      riskLevel: 'LOW',
      riskScore: 0.12,
    })

    expect(normal.seasonIntelligence.deviation_state).toBe('NO_DEVIATION')
    expect(normal.seasonIntelligence.deviation_level).toBe('LOW')
    expect(normal.yieldForecast.forecast).toBeGreaterThan(60)
  })

  it('uses real source rows instead of generating demo replacements', () => {
    const realSeason = { ...resolveFieldEvidence(emptyEvidence, context).seasonIntelligence, state_reason: 'Source result' }
    const realForecast = { ...resolveFieldEvidence(emptyEvidence, context).yieldForecast, model: 'Snowflake model' }
    window.localStorage.clear()

    const resolved = resolveFieldEvidence({
      ...emptyEvidence,
      season_intelligence: realSeason,
      season_intelligence_history: [realSeason],
      yield_forecast: realForecast,
      yield_forecast_history: [realForecast],
      yield_forecast_shap_explanations: [{
        week_index: 12,
        xgboost_forecast: realForecast.forecast,
        top_features: [{ feature: 'real_feature', shap_value: 1.5 }],
      }],
    }, context)

    expect(resolved.seasonIntelligenceIsDemo).toBe(false)
    expect(resolved.yieldForecastIsDemo).toBe(false)
    expect(resolved.shapExplanationIsDemo).toBe(false)
    expect(resolved.seasonIntelligence.state_reason).toBe('Source result')
    expect(resolved.yieldForecast.model).toBe('Snowflake model')
    expect(window.localStorage.length).toBe(0)
  })

  it('normalizes summary-only responses and nested SHAP explanations from the season-intelligence branch', () => {
    const resolved = resolveFieldEvidence({
      season_intelligence: {
        week_index: 11,
        state: 'SUSTAINED_DEVIATION',
        deviation_state: 'CONFIRMED',
        deviation_level: 'HIGH',
        deviation_direction: 'NEGATIVE',
        confidence: 'HIGH',
        season_progression: 'DELAYED_PROGRESS',
        vegetation_condition: 'VEGETATION_WITHIN_EXPECTED',
        pressure_condition: 'NO_HIGH_PRESSURE_SIGNAL',
        primary_driver: 'WEATHER',
        evidence_level: 'STRONG',
        deviation_onset_week: 5,
        deviation_duration_weeks: 4,
        model_version: 'SI_V1.0',
      },
      yield_forecast: {
        week_index: 11,
        forecast: 206.5,
        predicted_yield: null,
        unit: 'bu/acre',
        lower: 75,
        upper: 338,
        confidence: 0.36,
        status: 'PROVISIONAL',
        model: 'Yield Forecasting XGBoost Model',
        model_version: 'xgboost_yield_forecast_v1',
        data_completeness: 0.98,
        generated_at: '2026-10-01T01:05:19.924000',
        shap_explanations: [{ feature: 'rainfall', impact: -1.25 }],
      },
    }, { ...context, weekIndex: 11 })

    expect(resolved.seasonIntelligenceIsDemo).toBe(false)
    expect(resolved.seasonIntelligenceHistory).toHaveLength(1)
    expect(resolved.seasonIntelligence.sde_confidence).toBe('HIGH')
    expect(resolved.yieldForecastIsDemo).toBe(false)
    expect(resolved.yieldForecastHistory).toHaveLength(1)
    expect(resolved.shapExplanationIsDemo).toBe(false)
    expect(resolved.shapExplanation.top_features).toEqual([{ feature: 'rainfall', shap_value: -1.25 }])
    expect(window.localStorage.length).toBe(0)
  })
})
