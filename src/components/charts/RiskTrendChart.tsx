import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { usePreferences } from '@/context/PreferencesContext'
import { formatPercent, formatScore } from '@/lib/format'
import { axisProps, CHART_COLORS, ChartTooltip, Legend } from './ChartParts'

export interface TrendDatum {
  week_index: number
  risk: number
  confidence: number
}

/**
 * Average overall risk vs average confidence per pipeline week. Both are 0..1
 * values from the pipeline, so they share one axis.
 */
export function RiskTrendChart({ data, height = 260, highlightWeek }: { data: TrendDatum[]; height?: number; highlightWeek?: number }) {
  const { scoreFormat } = usePreferences()
  const scale = (v: number) => (scoreFormat === 'decimal' ? Number(v.toFixed(2)) : Math.round(v * 100))
  const rows = data.map((d) => ({ week: `W${d.week_index}`, risk: scale(d.risk), confidence: scale(d.confidence), raw: d }))
  return (
    <div>
      <Legend
        className="mb-3"
        items={[
          { label: 'Overall risk', color: CHART_COLORS.brand },
          { label: 'Confidence', color: CHART_COLORS.muted, dashed: true },
        ]}
      />
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <defs>
              <linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.14} />
                <stop offset="100%" stopColor="var(--brand)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
            <XAxis dataKey="week" {...axisProps} dy={6} />
            <YAxis {...axisProps} domain={scoreFormat === 'decimal' ? [0, 1] : [0, 100]} width={44} />
            {highlightWeek !== undefined && (
              <ReferenceLine x={`W${highlightWeek}`} stroke={CHART_COLORS.high} strokeDasharray="3 3" />
            )}
            <Tooltip
              cursor={{ stroke: 'var(--line-strong)' }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <ChartTooltip
                    title={`Week ${(payload[0]!.payload as { raw: TrendDatum }).raw.week_index}`}
                    rows={[
                      { label: 'Overall risk', value: formatScore((payload[0]!.payload as { raw: TrendDatum }).raw.risk, scoreFormat), color: CHART_COLORS.brand },
                      { label: 'Confidence', value: formatPercent((payload[0]!.payload as { raw: TrendDatum }).raw.confidence), color: CHART_COLORS.muted },
                    ]}
                  />
                ) : null
              }
            />
            <Area type="monotone" dataKey="risk" stroke="none" fill="url(#riskFill)" isAnimationActive={false} />
            <Line
              type="monotone"
              dataKey="confidence"
              stroke={CHART_COLORS.muted}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: CHART_COLORS.surface }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="risk"
              stroke={CHART_COLORS.brand}
              strokeWidth={2}
              dot={{ r: 3, fill: CHART_COLORS.brand, strokeWidth: 0 }}
              activeDot={{ r: 5, strokeWidth: 2, stroke: CHART_COLORS.surface }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
