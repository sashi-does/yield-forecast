import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Gavel } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { decisionsApi, fieldsApi } from "@/api/endpoints";
import { qk } from "@/api/queryKeys";
import {
  ConfidenceValue,
  DecisionStatusBadge,
  DecisionTypeBadge,
  RiskBadge,
  RiskScore,
} from "@/components/risk/RiskBadges";
import { Card } from "@/components/ui/Card";
import { DataTable, type Column } from "@/components/ui/DataTable";
import {
  DateInput,
  FilterBar,
  FilterSelect,
  SearchInput,
} from "@/components/ui/Filters";
import { PageHeader } from "@/components/ui/Misc";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/States";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { dayBoundary, formatDate, formatDateTime } from "@/lib/format";
import { DECISION_TYPE_LABEL, options, RISK_LABEL } from "@/lib/labels";
import type { DecisionListItem, SortDir } from "@/types/api";
import { DecisionDrawer } from "./DecisionDetail";

const KEYS = [
  "search",
  "field",
  "source",
  "trigger_source",
  "season",
  "decision_type",
  "risk_level",
  "date_from",
  "date_to",
  "sort_by",
  "sort_dir",
] as const;

export function DecisionsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { decisionId } = useParams();
  const { values, set, reset, page, pageSize, activeCount } = useUrlFilters(
    KEYS,
    { page_size: "15" },
  );
  const sortBy = values.sort_by || "decided";
  const sortDir = (values.sort_dir || "desc") as SortDir;
  const query = {
    search: values.search,
    field: values.field,
    source: values.source,
    trigger_source: values.trigger_source,
    season: values.season,
    decision_type: values.decision_type,
    risk_level: values.risk_level,
    date_from: dayBoundary(values.date_from),
    date_to: dayBoundary(values.date_to, true),
    sort_by: sortBy,
    sort_dir: sortDir,
    page,
    page_size: pageSize,
  };
  const list = useQuery({
    queryKey: qk.decisions(query),
    queryFn: () => decisionsApi.list(query),
    placeholderData: keepPreviousData,
  });
  const fieldsQuery = {
    page_size: 100,
    sort_by: "field_code",
    sort_dir: "asc",
  };
  const fields = useQuery({
    queryKey: qk.fields(fieldsQuery),
    queryFn: () => fieldsApi.list(fieldsQuery),
    staleTime: 5 * 60_000,
  });
  const filterOptions = useQuery({
    queryKey: qk.decisionFilters,
    queryFn: decisionsApi.filters,
    staleTime: 5 * 60_000,
  });
  const filterCount =
    activeCount - (values.sort_by ? 1 : 0) - (values.sort_dir ? 1 : 0);

  const openDecision = (id: number) =>
    navigate({ pathname: `/decisions/${id}`, search: searchParams.toString() });
  const closeDecision = () =>
    navigate({ pathname: "/decisions", search: searchParams.toString() });

  const columns: Column<DecisionListItem>[] = [
    {
      key: "field",
      header: "Field",
      sortKey: "field",
      cell: (d) => (
        <div>
          <p className="font-medium text-ink">{d.field_code}</p>
          <p className="text-xs text-ink-3">{d.crop_type}</p>
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      sortKey: "action",
      wrap: true,
      className: "max-w-[220px]",
      cell: (d) => (
        <div>
          <p className="line-clamp-2 text-[13px] text-ink">
            {d.action_type ?? d.final_recommendation ?? "—"}
          </p>
          <p className="text-xs text-ink-3">
            {d.source === "pipeline"
              ? `Field record${d.trigger_source ? ` · ${d.trigger_source}` : ""}`
              : "Agronomist review"}
          </p>
        </div>
      ),
    },
    {
      key: "decision",
      header: "Decision",
      cell: (d) => <DecisionTypeBadge type={d.decision_type} />,
    },
    {
      key: "risk",
      header: "Previous risk",
      sortKey: "risk",
      cell: (d) => <RiskScore value={d.risk_score} level={d.risk_level} />,
    },
    {
      key: "level",
      header: "Risk level",
      hideBelow: "md",
      cell: (d) => <RiskBadge level={d.risk_level} />,
    },
    {
      key: "conf",
      header: "Confidence",
      hideBelow: "lg",
      cell: (d) => <ConfidenceValue value={d.confidence_score} />,
    },
    {
      key: "by",
      header: "Decision maker",
      hideBelow: "lg",
      cell: (d) => <span className="text-ink-2">{d.decided_by ?? "—"}</span>,
    },
    {
      key: "date",
      header: "Decision date",
      sortKey: "decided",
      cell: (d) => (
        <span className="text-ink-2" title={formatDateTime(d.decided_at)}>
          {formatDate(d.decided_at)}
        </span>
      ),
    },
    {
      key: "reason",
      wrap: true,
      header: "Reason / outcome",
      hideBelow: "xl",
      className: "max-w-[260px]",
      cell: (d) => (
        <span
          className="line-clamp-2 text-[13px] text-ink-2"
          title={d.treatment_outcome ?? d.reason}
        >
          {d.treatment_outcome ?? d.reason}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (d) => <DecisionStatusBadge status={d.status} />,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Decision History"
        description="Every agronomist decision — from the review workflow and from field intervention records — with the risk state it was made against."
      />
      <Card className="overflow-hidden">
        <div className="border-b border-line p-4">
          <FilterBar activeCount={filterCount} onReset={reset}>
            <SearchInput
              value={values.search}
              onChange={(v) => set({ search: v })}
              placeholder="Search decisions"
            />
            <FilterSelect
              value={values.field}
              onChange={(v) => set({ field: v })}
              placeholder="All fields"
              options={(fields.data?.items ?? []).map((f) => ({
                value: f.field_code,
                label: f.field_code,
              }))}
            />
            <FilterSelect
              value={values.source}
              onChange={(v) => set({ source: v })}
              placeholder="All sources"
              options={[
                { value: "app", label: "Agronomist review" },
                { value: "pipeline", label: "Field records" },
              ]}
            />
            <FilterSelect
              value={values.trigger_source}
              onChange={(v) => set({ trigger_source: v })}
              placeholder="Any trigger"
              options={(filterOptions.data?.trigger_sources ?? []).map((t) => ({
                value: t,
                label: t,
              }))}
            />
            <FilterSelect
              value={values.season}
              onChange={(v) => set({ season: v })}
              placeholder="All seasons"
              options={(filterOptions.data?.seasons ?? []).map((y) => ({
                value: String(y),
                label: String(y),
              }))}
            />
            <FilterSelect
              value={values.decision_type}
              onChange={(v) => set({ decision_type: v })}
              placeholder="All decisions"
              options={options(DECISION_TYPE_LABEL)}
            />
            <FilterSelect
              value={values.risk_level}
              onChange={(v) => set({ risk_level: v })}
              placeholder="All risk levels"
              options={options(RISK_LABEL)}
            />
            <DateInput
              label="Decided from"
              value={values.date_from}
              onChange={(v) => set({ date_from: v })}
            />
            <DateInput
              label="Decided to"
              value={values.date_to}
              onChange={(v) => set({ date_to: v })}
            />
          </FilterBar>
        </div>
        <DataTable
          columns={columns}
          rows={list.data?.items}
          rowKey={(d) => d.id}
          loading={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          onRowClick={(d) => openDecision(d.id)}
          sort={{ by: sortBy, dir: sortDir }}
          onSort={(by, dir) => set({ sort_by: by, sort_dir: dir })}
          rowClassName={(d) =>
            d.status === "superseded" ? "opacity-70" : undefined
          }
          empty={
            <EmptyState
              icon={Gavel}
              title="No decisions found"
              description="Decisions appear once agronomists complete reviews or field interventions are synced from Snowflake."
            />
          }
        />
        {list.data && (
          <Pagination
            page={list.data.page}
            pages={list.data.pages}
            total={list.data.total}
            pageSize={pageSize}
            pageSizeOptions={[5, 10, 15, 20, 50]}
            onPageSizeChange={(size) => set({ page_size: size, page: 1 })}
            onChange={(p) => set({ page: p })}
          />
        )}
      </Card>
      <DecisionDrawer
        id={decisionId ? Number(decisionId) : null}
        onClose={closeDecision}
      />
    </div>
  );
}
