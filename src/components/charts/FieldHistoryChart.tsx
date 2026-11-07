import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { usePreferences } from '@/context/PreferencesContext'
import { formatPercent, formatScore } from '@/lib/format'
import { RISK_LABEL } from '@/lib/labels'
import type { HistoryPoint } from '@/types/api'
import { axisProps, CHART_COLORS, ChartTooltip, Legend } from './ChartParts'

/** Single-field risk + confidence history across the season's pipeline weeks. */
export function FieldHistoryChart({ history, height = 240, metric = 'both' }: { history: HistoryPoint[]; height?: number; metric?: 'both' | 'risk' | 'confidence' }) {
  const { scoreFormat } = usePreferences()
  const k = scoreFormat === 'decimal' ? 1 : 100
  const rows = history.map((h) => ({
    week: `W${h.week_index}`,
    risk: Number((h.overall_risk_score * k).toFixed(2)),
    confidence: Number((h.confidence_score * k).toFixed(2)),
    raw: h,
  }))
  const showRisk = metric !== 'confidence'
  const showConf = metric !== 'risk'
  return (
    <div>
      {metric === 'both' && (
        <Legend
          className="mb-3"
          items={[
            { label: 'Overall risk', color: CHART_COLORS.brand },
            { label: 'Confidence', color: CHART_COLORS.accent, dashed: true },
          ]}
        />
      )}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
            <XAxis dataKey="week" {...axisProps} dy={6} />
            <YAxis {...axisProps} domain={[0, k]} width={44} />
            {showRisk && (
              <>
                <ReferenceLine y={0.65 * k} stroke={CHART_COLORS.high} strokeOpacity={0.5} strokeDasharray="3 4" />
                <ReferenceLine y={0.4 * k} stroke={CHART_COLORS.medium} strokeOpacity={0.5} strokeDasharray="3 4" />
              </>
            )}
            <Tooltip
              cursor={{ stroke: 'var(--line-strong)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const h = (payload[0]!.payload as { raw: HistoryPoint }).raw
                return (
                  <ChartTooltip
                    title={`Week ${h.week_index} · ${RISK_LABEL[h.risk_level]} risk`}
                    rows={[
                      ...(showRisk ? [{ label: 'Overall risk', value: formatScore(h.overall_risk_score, scoreFormat), color: CHART_COLORS.brand }] : []),
                      ...(showConf ? [{ label: 'Confidence', value: formatPercent(h.confidence_score), color: CHART_COLORS.accent }] : []),
                    ]}
                  />
                )
              }}
            />
            {showConf && (
              <Line
                type="monotone"
                dataKey="confidence"
                stroke={CHART_COLORS.accent}
                strokeWidth={2}
                strokeDasharray={metric === 'both' ? '5 4' : undefined}
                dot={metric === 'confidence' ? { r: 3, fill: CHART_COLORS.accent, strokeWidth: 0 } : false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: CHART_COLORS.surface }}
                isAnimationActive={false}
              />
            )}
            {showRisk && (
              <Line
                type="monotone"
                dataKey="risk"
                stroke={CHART_COLORS.brand}
                strokeWidth={2}
                dot={{ r: 3, fill: CHART_COLORS.brand, strokeWidth: 0 }}
                activeDot={{ r: 5, strokeWidth: 2, stroke: CHART_COLORS.surface }}
                isAnimationActive={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
