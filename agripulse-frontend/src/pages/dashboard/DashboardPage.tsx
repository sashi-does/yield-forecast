import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  Map as MapIcon,
  ShieldAlert,
  ShieldCheck,
  ShieldHalf,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { dashboardApi, fieldsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { RiskDistribution } from '@/components/charts/RiskDistribution'
import { RiskLevelBars } from '@/components/charts/RiskLevelBars'
import { RiskTrendChart } from '@/components/charts/RiskTrendChart'
import { DataSourceBar } from '@/components/layout/DataSourceBar'
import { usePageContext } from '@/components/layout/PageContext'
import { FieldMiniList } from '@/components/risk/FieldMiniList'
import { ConfidenceValue, RiskBadge, RiskDelta, RiskScore } from '@/components/risk/RiskBadges'
import { SIGNAL_LABEL } from '@/components/risk/SignalBreakdown'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/Form'
import { PageHeader, StatCard } from '@/components/ui/Misc'
import { ErrorState, PageLoader } from '@/components/ui/States'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/cn'
import { formatPercent, greeting, timeAgo } from '@/lib/format'
import { ALERT_TYPE_LABEL } from '@/lib/labels'
import type { DashboardData, FieldPriorityItem } from '@/types/api'
import { MyWorkCard } from './MyWorkCard'

export function DashboardPage() {
  const { user, hasRole } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const seasonParam = searchParams.get('season') ? Number(searchParams.get('season')) : null
  const [localSeason, setLocalSeason] = useState<number | null>(null)
  const season = seasonParam ?? localSeason

  const setSeason = (val: number | null) => {
    setLocalSeason(val)
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (val) next.set('season', String(val))
        else next.delete('season')
        return next
      },
      { replace: true },
    )
  }

  const dash = useQuery({ queryKey: qk.dashboard(season), queryFn: () => dashboardApi.get(season) })
  const filters = useQuery({ queryKey: qk.fieldFilters, queryFn: fieldsApi.filters, staleTime: 5 * 60_000 })
  const d = dash.data
  usePageContext(d?.season_year ? `${d.season_year} Season Overview` : null)

  if (dash.isLoading) return <PageLoader label="Loading dashboard…" />
  if (dash.error || !d) return <ErrorState error={dash.error} onRetry={() => dash.refetch()} />

  const firstName = user?.full_name.split(' ')[0] ?? ''
  const s = d.summary
  const seasonFilter = (extra = '') => `season=${d.season_year ?? ''}${extra}`
  const isAgronomist = hasRole('agronomist')

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        description={
          isAgronomist
            ? `Review the cases field managers have sent you for the ${d.season_year ?? 'current'} season.`
            : `Monitor how the ${d.season_year ?? 'current'} season is changing across your fields.`
        }
        actions={
          <>
            <Select
              aria-label="Season"
              className="w-36"
              value={String(season ?? d.season_year ?? '')}
              onChange={(e) => setSeason(Number(e.target.value) || null)}
              options={(filters.data?.seasons ?? (d.season_year ? [d.season_year] : [])).map((y) => ({
                value: String(y),
                label: `${y} season`,
              }))}
            />
            {isAgronomist ? (
              <Button variant="primary" icon={ClipboardCheck} onClick={() => navigate('/reviews')}>
                Open review queue
              </Button>
            ) : (
              <Button variant="primary" icon={AlertTriangle} onClick={() => navigate('/alerts')}>
                Review alerts
              </Button>
            )}
          </>
        }
      />

      <DataSourceBar />

      <MyWorkCard />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard icon={MapIcon} tone="brand" label="Total fields" value={s.total_fields} sub={s.avg_confidence != null ? `Avg. confidence ${formatPercent(s.avg_confidence)}` : undefined} onClick={() => navigate(`/fields?${seasonFilter()}`)} />
        <StatCard icon={ShieldAlert} tone="high" label="High risk" value={s.high_risk} sub="Needs attention" onClick={() => navigate(`/fields?${seasonFilter('&risk_level=HIGH')}`)} />
        <StatCard icon={ShieldHalf} tone="medium" label="Medium risk" value={s.medium_risk} sub="Watch closely" onClick={() => navigate(`/fields?${seasonFilter('&risk_level=MEDIUM')}`)} />
        <StatCard icon={ShieldCheck} tone="low" label="Low risk" value={s.low_risk} sub="Routine monitoring" onClick={() => navigate(`/fields?${seasonFilter('&risk_level=LOW')}`)} />
        <StatCard icon={ClipboardCheck} tone="violet" label="Pending reviews" value={s.pending_reviews} sub={`${s.open_alerts} open alerts`} onClick={() => navigate('/reviews')} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Season risk trend" description="Average overall risk and confidence across fields, by pipeline week" />
          <CardBody>
            <RiskTrendChart
              data={d.trend.map((t) => ({ week_index: t.week_index, risk: t.avg_risk, confidence: t.avg_confidence }))}
              height={260}
            />
            <div className="mt-6 border-t border-line pt-5">
              <p className="mb-3 text-[13px] font-medium text-ink-2">Fields by risk level per week</p>
              <RiskLevelBars data={d.trend} height={170} />
            </div>
          </CardBody>
        </Card>
        <RecentAlertsCard data={d} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Risk distribution" description={`Current level across ${s.total_fields - s.unscored} scored fields`} />
            <CardBody>
              <RiskDistribution items={d.distribution} onSelect={(lvl) => navigate(`/fields?${seasonFilter(`&risk_level=${lvl}`)}`)} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Requires attention" description="High risk or rising sharply" />
            <CardBody>
              <FieldMiniList
                fields={d.attention_fields}
                empty="No fields need attention"
                meta={(f) => (
                  <span className="inline-flex items-center gap-1.5">
                    {f.risk?.primary_driver_label ?? '—'} · <RiskDelta delta={f.risk?.risk_delta} />
                  </span>
                )}
              />
            </CardBody>
          </Card>
        </div>
        <PriorityFieldsCard fields={d.priority_fields} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recently updated" description="Latest pipeline outputs" />
          <CardBody>
            <FieldMiniList fields={d.recently_updated} meta={(f) => `Week ${f.risk?.week_index ?? '—'} · ${timeAgo(f.risk?.observed_at)}`} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Low confidence & missing signals" description="Verify data before acting" />
          <CardBody>
            <FieldMiniList
              fields={d.low_confidence_fields}
              empty="All fields reporting with good confidence"
              meta={(f) =>
                `${formatPercent(f.risk?.confidence_score)} confidence${
                  f.risk?.missing_signals.length ? ` · missing ${f.risk.missing_signals.map((k) => SIGNAL_LABEL[k]).join(', ')}` : ''
                }`
              }
            />
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

function RecentAlertsCard({ data }: { data: DashboardData }) {
  const navigate = useNavigate()
  const statusTone = { connected: 'bg-low text-low-ink', degraded: 'bg-medium text-medium-ink', offline: 'bg-high text-high-ink' }
  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Recent alerts"
        action={
          <Link to="/alerts" className="text-[13px] font-medium text-brand-ink hover:underline">
            View all
          </Link>
        }
      />
      <CardBody className="flex flex-1 flex-col gap-2.5">
        {data.recent_alerts.length === 0 && <p className="py-6 text-center text-sm text-ink-3">No open alerts.</p>}
        {data.recent_alerts.map((a) => (
          <button
            key={a.id}
            onClick={() => navigate(`/fields/${a.field_code}`)}
            className="rounded-xl border border-line p-3 text-left transition-colors hover:border-line-strong hover:bg-surface-2"
          >
            <div className="flex items-center justify-between gap-2">
              <RiskBadge level={a.risk_level} uppercase />
              <span className="text-xs text-ink-3">{timeAgo(a.created_at)}</span>
            </div>
            <p className="mt-2 text-sm font-medium text-ink">
              {a.field_code} — {a.crop_type}
            </p>
            <p className="mt-0.5 line-clamp-1 text-[13px] text-ink-3">
              {ALERT_TYPE_LABEL[a.alert_type]}: {a.reason}
            </p>
          </button>
        ))}
        <div className="mt-auto border-t border-line pt-4">
          <p className="mb-2 text-[13px] font-medium text-ink-2">Signal data health</p>
          <ul className="space-y-1.5">
            {data.data_health.map((h) => (
              <li key={h.key} className="flex items-center justify-between text-[13px]">
                <span className="text-ink-3">{h.label}</span>
                <span className={cn('inline-flex items-center gap-1.5 font-medium', statusTone[h.status].split(' ')[1])}>
                  <span className={cn('size-1.5 rounded-full', statusTone[h.status].split(' ')[0])} />
                  <span className="capitalize">{h.status}</span>
                  <span className="tabular font-normal text-ink-3">{formatPercent(h.availability)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </CardBody>
    </Card>
  )
}

function PriorityFieldsCard({ fields }: { fields: FieldPriorityItem[] }) {
  const navigate = useNavigate()
  const columns: Column<FieldPriorityItem>[] = [
    {
      key: 'field',
      header: 'Field',
      cell: (f) => (
        <div>
          <p className="font-medium text-ink">{f.field_code}</p>
          <p className="text-xs text-ink-3">{f.crop_type}</p>
        </div>
      ),
    },
    { key: 'risk', header: 'Risk', cell: (f) => <RiskScore value={f.risk?.overall_risk_score} level={f.risk?.risk_level} /> },
    { key: 'conf', header: 'Confidence', cell: (f) => <ConfidenceValue value={f.risk?.confidence_score} /> },
    {
      key: 'driver',
      header: 'Driver · updated',
      hideBelow: 'md',
      cell: (f) => (
        <div>
          <p className="text-ink-2">{f.risk?.primary_driver_label ?? '—'}</p>
          <p className="text-xs text-ink-3">{timeAgo(f.updated_at)}</p>
        </div>
      ),
    },
    {
      key: 'action', wrap: true,
      header: 'Recommended action',
      className: 'min-w-[200px] max-w-[260px]',
      cell: (f) => <span className="line-clamp-2 text-[13px] text-ink-2">{f.recommended_action ?? '—'}</span>,
      hideBelow: 'md',
    },
  ]
  return (
    <Card className="self-start overflow-hidden xl:col-span-2">
      <CardHeader
        title="Highest-priority fields"
        description="Ranked by current overall risk"
        action={
          <Button size="sm" variant="ghost" onClick={() => navigate('/fields?sort_by=risk')}>
            All fields <ArrowRight className="size-3.5" />
          </Button>
        }
      />
      <DataTable columns={columns} rows={fields} rowKey={(f) => f.id} onRowClick={(f) => navigate(`/fields/${f.field_code}?season=${f.season_year}`)} />
    </Card>
  )
}
