import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fieldsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { axisProps, CHART_COLORS, ChartTooltip } from '@/components/charts/ChartParts'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { KeyValue } from '@/components/ui/Misc'
import { ErrorState, Spinner } from '@/components/ui/States'
import { Tabs } from '@/components/ui/Tabs'
import { DemoCorner } from '@/components/risk/DemoMarker'
import { resolveFieldEvidence, type DemoFieldContext, type ResolvedFieldEvidence } from '@/lib/demoFieldEvidence'
import { formatDate, formatDateTime, formatPercent } from '@/lib/format'
import { humanize } from '@/lib/labels'
import type { FieldEvidence as Evidence } from '@/types/api'

type Tab = 'pest' | 'ndvi' | 'weather' | 'disease' | 'yield'

const num = (v: number | null | undefined, digits = 1) => (v == null ? '—' : v.toLocaleString(undefined, { maximumFractionDigits: digits }))

function levelTone(level: string | null | undefined): BadgeTone {
  const l = (level ?? '').toUpperCase()
  if (l === 'HIGH' || l === 'SEVERE') return 'high'
  if (l === 'MODERATE' || l === 'MEDIUM') return 'medium'
  if (l === 'LOW') return 'low'
  return 'neutral'
}

function Table({ head, children, empty }: { head: string[]; children: ReactNode[]; empty: string }) {
  if (!children.length) return <p className="py-6 text-center text-sm text-ink-3">{empty}</p>
  return (
    <div className="scrollbar-thin -mx-5 overflow-x-auto px-5">
      <table className="w-full min-w-[560px] text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-xs text-ink-3">
            {head.map((h) => (
              <th key={h} className="py-2 pr-4 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  )
}

const td = 'py-2 pr-4 align-top text-ink-2'

/** Pipeline evidence for one field-season (Snowflake: scouting, NDVI, weather, disease, yield, season intelligence). */
export function FieldEvidencePanel({ fieldCode, season, compact, risk }: {
  fieldCode: string
  season?: number | null
  compact?: boolean
  risk?: Partial<Pick<DemoFieldContext, 'weekIndex' | 'cropType' | 'riskLevel' | 'riskScore' | 'confidenceScore' | 'primaryDriver' | 'historicalYieldBaseline'>>
}) {
  const evidence = useQuery({ queryKey: qk.fieldEvidence(fieldCode, season), queryFn: () => fieldsApi.evidence(fieldCode, season) })
  const [tab, setTab] = useState<Tab>('pest')
  const e = evidence.data
  const resolved = e
    ? resolveFieldEvidence(e, {
        fieldCode,
        seasonYear: e.season_year,
        weekIndex: risk?.weekIndex ?? e.yield_forecast?.week_index ?? e.season_intelligence?.week_index ?? null,
        cropType: risk?.cropType ?? 'Unknown',
        riskLevel: risk?.riskLevel ?? null,
        riskScore: risk?.riskScore ?? null,
        confidenceScore: risk?.confidenceScore ?? null,
        primaryDriver: risk?.primaryDriver ?? null,
        historicalYieldBaseline: risk?.historicalYieldBaseline ?? null,
      }, { preferLatestSource: true })
    : undefined
  const demoUsed = resolved?.seasonIntelligenceIsDemo || resolved?.yieldForecastIsDemo

  return (
    <Card>
      <CardHeader
        title="Field evidence"
        description={e
          ? `${e.season_year} season · ${demoUsed ? 'Includes local demo estimates' : 'Snowflake pipeline data'}${e.synced_at ? ` · synced ${formatDateTime(e.synced_at)}` : ''}`
          : 'Snowflake pipeline data'}
      />
      <CardBody className="space-y-5">
        {evidence.isLoading ? (
          <Spinner />
        ) : evidence.error || !e ? (
          <ErrorState error={evidence.error} onRetry={() => evidence.refetch()} />
        ) : (
          <>
            {!compact && resolved && <OutlookStrip resolved={resolved} />}
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { value: 'pest', label: 'Pest scouting', count: e.pest_observations.length },
                { value: 'ndvi', label: 'NDVI', count: e.ndvi_readings.length },
                { value: 'weather', label: 'Weather', count: e.weather.length },
                { value: 'disease', label: 'Disease', count: e.disease_assessments.length },
                { value: 'yield', label: 'Yield', count: e.yield_history.length },
              ]}
            />
            {tab === 'pest' && <PestTable e={e} />}
            {tab === 'ndvi' && <NdviView e={e} />}
            {tab === 'weather' && <WeatherTable e={e} />}
            {tab === 'disease' && <DiseaseTable e={e} />}
            {tab === 'yield' && resolved && <YieldView e={e} resolved={resolved} />}
          </>
        )}
      </CardBody>
    </Card>
  )
}

function OutlookStrip({ resolved }: { resolved: ResolvedFieldEvidence }) {
  const f = resolved.yieldForecast
  const i = resolved.seasonIntelligence
  const yieldValue = f.forecast ?? f.predicted_yield ?? null
  const unit = f.unit ?? 'bu/acre'
  const risk = i.risk_level ?? i.deviation_level
  const conf = i.confidence ?? i.sde_confidence
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="relative rounded-lg bg-surface-2 p-3">
        {resolved.yieldForecastIsDemo && <DemoCorner />}
        <p className="text-xs text-ink-3">Yield forecast {f ? `· week ${f.week_index}` : ''}</p>
        {yieldValue != null ? (
          <>
            <p className="tabular mt-0.5 text-lg font-semibold text-ink">
              {num(yieldValue)} {unit}
            </p>
            <p className="text-xs text-ink-3">
              Range {num(f?.lower, 0)}–{num(f?.upper, 0)} · confidence {formatPercent(f?.confidence)}
              {f?.status && <> · {humanize(f.status.toLowerCase())}</>}
            </p>
            {f?.shap_explanations && f.shap_explanations.length > 0 && (
              <div className="mt-2.5 border-t border-line/60 pt-2">
                <p className="text-[11px] font-medium text-ink-3">Key drivers (SHAP impact):</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {f.shap_explanations.map((s, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded bg-surface px-1.5 py-0.5 text-[11px] font-mono text-ink-2"
                    >
                      <span className="text-ink">{s.feature}</span>
                      <span
                        className={
                          s.impact >= 0
                            ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                            : 'font-semibold text-rose-600 dark:text-rose-400'
                        }
                      >
                        {s.impact >= 0 ? `+${s.impact.toFixed(1)}` : s.impact.toFixed(1)}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="mt-0.5 text-sm text-ink-3">No forecast published for this field yet.</p>
        )}
      </div>
      <div className="relative rounded-lg bg-surface-2 p-3">
        {resolved.seasonIntelligenceIsDemo && <DemoCorner />}
        <p className="text-xs text-ink-3">Season intelligence {i ? `· week ${i.week_index}` : ''}</p>
        {i ? (
          <>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {i.state && (
                <Badge tone={i.state.includes('DEVIATION') ? 'medium' : 'low'}>
                  {humanize(i.state.toLowerCase())}
                </Badge>
              )}
              {i.deviation_state && i.deviation_state !== i.state && (
                <Badge tone="medium">{humanize(i.deviation_state.toLowerCase())}</Badge>
              )}
              {i.season_progression && <Badge>{humanize(i.season_progression.toLowerCase())}</Badge>}
              {i.vegetation_condition && <Badge>{humanize(i.vegetation_condition.toLowerCase())}</Badge>}
            </div>
            <p className="mt-1.5 text-xs text-ink-3">
              {risk && <span className="font-medium text-ink-2">{humanize(risk.toLowerCase())} risk · </span>}
              {conf && <span className="font-medium text-ink-2">{humanize(conf.toLowerCase())} confidence · </span>}
              Driver {i.primary_driver ? humanize(i.primary_driver.toLowerCase()) : '—'}
              {i.deviation_duration_weeks != null && <> · deviating {num(i.deviation_duration_weeks, 0)} wk</>}
            </p>
          </>
        ) : (
          <p className="mt-0.5 text-sm text-ink-3">No season-intelligence state for this field.</p>
        )}
      </div>
    </div>
  )
}

function PestTable({ e }: { e: Evidence }) {
  return (
    <Table head={['Date', 'Pest', 'Stage', 'Count', 'Threshold', 'ET ratio', 'Status']} empty="No scouting observations this season.">
      {e.pest_observations.map((p, idx) => (
        <tr key={p.id ?? idx}>
          <td className={`${td} tabular whitespace-nowrap`}>{formatDate(p.date)}</td>
          <td className={`${td} font-medium text-ink`}>{p.pest ?? '—'}</td>
          <td className={td}>{p.life_stage ?? '—'}</td>
          <td className={td}>
            <span className="tabular">{num(p.count, 2)}</span>
            {p.unit && <span className="block text-xs text-ink-3">{p.unit}</span>}
          </td>
          <td className={`${td} tabular`}>{num(p.threshold, 2)}</td>
          <td className={`${td} tabular`}>{num(p.et_ratio, 2)}</td>
          <td className={td}>
            {p.threshold_exceeded == null ? '—' : p.threshold_exceeded ? <Badge tone="high">Above threshold</Badge> : <Badge tone="low">Below threshold</Badge>}
          </td>
        </tr>
      ))}
    </Table>
  )
}

function NdviView({ e }: { e: Evidence }) {
  const rows = e.ndvi_readings.filter((r) => r.ndvi != null).map((r) => ({ date: formatDate(r.date), ndvi: r.ndvi, raw: r }))
  if (!rows.length) return <p className="py-6 text-center text-sm text-ink-3">No satellite NDVI readings this season.</p>
  return (
    <div className="space-y-4">
      <div style={{ height: 200 }} role="img" aria-label="NDVI by image date">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
            <XAxis dataKey="date" {...axisProps} dy={6} />
            <YAxis {...axisProps} domain={[0, 1]} width={44} />
            <Tooltip
              cursor={{ stroke: 'var(--line-strong)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const r = (payload[0]?.payload as (typeof rows)[number]).raw
                return (
                  <ChartTooltip
                    title={formatDate(r.date)}
                    rows={[
                      { label: 'NDVI', value: num(r.ndvi, 2), color: CHART_COLORS.brand },
                      { label: 'Change', value: num(r.change, 2) },
                      { label: 'Cloud cover', value: r.cloud_cover_pct != null ? `${num(r.cloud_cover_pct, 0)}%` : '—' },
                      { label: 'Stress flag', value: r.stress ? 'Yes' : 'No' },
                    ]}
                  />
                )
              }}
            />
            <Line
              type="monotone"
              dataKey="ndvi"
              stroke={CHART_COLORS.brand}
              strokeWidth={2}
              dot={{ r: 4, fill: CHART_COLORS.brand, strokeWidth: 2, stroke: CHART_COLORS.surface }}
              activeDot={{ r: 5, strokeWidth: 2, stroke: CHART_COLORS.surface }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <Table head={['Image date', 'NDVI', 'Change', 'Cloud cover', 'Stress']} empty="">
        {e.ndvi_readings.map((r) => (
          <tr key={r.date ?? ''}>
            <td className={`${td} tabular`}>{formatDate(r.date)}</td>
            <td className={`${td} tabular font-medium text-ink`}>{num(r.ndvi, 2)}</td>
            <td className={`${td} tabular`}>{num(r.change, 2)}</td>
            <td className={`${td} tabular`}>{r.cloud_cover_pct != null ? `${num(r.cloud_cover_pct, 0)}%` : '—'}</td>
            <td className={td}>{r.stress == null ? '—' : r.stress ? <Badge tone="high">Stress</Badge> : <Badge tone="low">Normal</Badge>}</td>
          </tr>
        ))}
      </Table>
    </div>
  )
}

function WeatherTable({ e }: { e: Evidence }) {
  const rows = [...e.weather].reverse()
  return (
    <Table head={['Week of', 'High / low °F', 'Avg °F', 'Humidity', 'Rain (in)', 'Leaf wetness (h)', 'GDD']} empty="No weather records this season.">
      {rows.map((w) => (
        <tr key={w.week_start ?? ''}>
          <td className={`${td} tabular whitespace-nowrap`}>{formatDate(w.week_start)}</td>
          <td className={`${td} tabular`}>
            {num(w.temp_high_f)} / {num(w.temp_low_f)}
          </td>
          <td className={`${td} tabular`}>{num(w.temp_avg_f)}</td>
          <td className={`${td} tabular`}>{w.humidity_pct != null ? `${num(w.humidity_pct, 0)}%` : '—'}</td>
          <td className={`${td} tabular`}>{num(w.rainfall_in, 2)}</td>
          <td className={`${td} tabular`}>{num(w.leaf_wetness_hours)}</td>
          <td className={`${td} tabular`}>{num(w.gdd, 0)}</td>
        </tr>
      ))}
    </Table>
  )
}

function DiseaseTable({ e }: { e: Evidence }) {
  return (
    <Table head={['Date', 'Disease', 'Risk', 'Severity', 'Confidence', 'Weather trigger']} empty="No disease assessments this season.">
      {e.disease_assessments.map((d, idx) => (
        <tr key={d.id ?? idx}>
          <td className={`${td} tabular whitespace-nowrap`}>{formatDate(d.date)}</td>
          <td className={`${td} font-medium text-ink`}>{d.disease ?? '—'}</td>
          <td className={td}>{d.risk_level ? <Badge tone={levelTone(d.risk_level)}>{d.risk_level}</Badge> : '—'}</td>
          <td className={`${td} tabular`}>{d.severity_pct != null ? `${num(d.severity_pct)}%` : '—'}</td>
          <td className={`${td} tabular`}>{formatPercent(d.confidence)}</td>
          <td className={`${td} max-w-[280px] text-xs`}>{d.trigger ?? '—'}</td>
        </tr>
      ))}
    </Table>
  )
}

function YieldView({ e, resolved }: { e: Evidence; resolved: ResolvedFieldEvidence }) {
  const f = resolved.yieldForecast
  const explanation = resolved.shapExplanation
  return (
    <div className="space-y-4">
      {f && (
        <div className="relative">
          {resolved.yieldForecastIsDemo && <DemoCorner />}
          <KeyValue
            columns={3}
            items={[
              { label: 'Forecast', value: f.forecast != null ? `${num(f.forecast)} bu/acre` : '—' },
              { label: 'Model', value: f.model_version ?? f.model ?? '—' },
              { label: 'Data completeness', value: formatPercent(f.data_completeness) },
            ]}
          />
        </div>
      )}
      {f && (
        <section className="relative space-y-2">
          {resolved.shapExplanationIsDemo && <DemoCorner />}
          <h3 className="text-sm font-semibold text-ink">Forecast explanation · week {f.week_index}</h3>
          {explanation.week_index === f.week_index ? (
            <Table head={['Feature', 'SHAP contribution']} empty="No feature contributions available.">
              {explanation.top_features.map((item, index) => (
                <tr key={item.feature ?? index}>
                  <td className={`${td} font-medium text-ink`}>{item.feature ? humanize(item.feature.toLowerCase()) : '—'}</td>
                  <td className={`${td} tabular`}>{item.shap_value == null ? '—' : `${item.shap_value > 0 ? '+' : ''}${num(item.shap_value, 3)}`}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <p className="text-sm text-ink-3">No matching SHAP explanation is available for this forecast week.</p>
          )}
        </section>
      )}
      <Table head={['Season', 'Actual yield', 'Status']} empty="No historical yield on record.">
        {[...e.yield_history].reverse().map((y) => (
          <tr key={y.season_year}>
            <td className={`${td} tabular`}>{y.season_year}</td>
            <td className={`${td} tabular font-medium text-ink`}>{y.actual_yield != null ? `${num(y.actual_yield)} ${y.unit}` : '—'}</td>
            <td className={td}>{y.status ?? '—'}</td>
          </tr>
        ))}
      </Table>
    </div>
  )
}
