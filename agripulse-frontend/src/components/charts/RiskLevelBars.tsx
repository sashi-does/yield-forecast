import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { axisProps, CHART_COLORS, ChartTooltip } from './ChartParts'

interface Datum {
  week_index: number
  high: number
  medium: number
  low: number
}

/** Stacked count of fields per risk level for each pipeline week. */
export function RiskLevelBars({ data, height = 220 }: { data: Datum[]; height?: number }) {
  const rows = data.map((d) => ({ ...d, week: `W${d.week_index}` }))
  const series = [
    { key: 'low', label: 'Low', color: CHART_COLORS.low },
    { key: 'medium', label: 'Medium', color: CHART_COLORS.medium },
    { key: 'high', label: 'High', color: CHART_COLORS.high },
  ] as const
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-ink-2">
        {[...series].reverse().map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -12 }} barCategoryGap="28%">
            <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
            <XAxis dataKey="week" {...axisProps} dy={6} />
            <YAxis {...axisProps} allowDecimals={false} width={36} />
            <Tooltip
              cursor={{ fill: 'var(--surface-3)', opacity: 0.6 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const d = payload[0]!.payload as Datum
                return (
                  <ChartTooltip
                    title={`Week ${d.week_index}`}
                    rows={[...series].reverse().map((s) => ({ label: s.label, value: d[s.key], color: s.color }))}
                  />
                )
              }}
            />
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId="lvl"
                fill={s.color}
                stroke={CHART_COLORS.surface}
                strokeWidth={1}
                radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
