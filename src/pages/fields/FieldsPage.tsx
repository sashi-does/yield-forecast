import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Eye, FileSearch, MoreHorizontal } from "lucide-react";
import { useNavigate } from "react-router";
import { fieldsApi } from "@/api/endpoints";
import { qk } from "@/api/queryKeys";
import {
  ConfidenceValue,
  FieldStatusBadge,
  RiskBadge,
  RiskDelta,
  RiskScore,
} from "@/components/risk/RiskBadges";
import { FieldIntelligenceCell } from "@/components/risk/FieldIntelligenceCell";
import { Card } from "@/components/ui/Card";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FilterBar, FilterSelect, SearchInput } from "@/components/ui/Filters";
import { MenuItem, Popover } from "@/components/ui/Menu";
import { PageHeader } from "@/components/ui/Misc";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/States";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { timeAgo } from "@/lib/format";
import { usePermissions } from "@/lib/permissions";
import { FIELD_STATUS_LABEL, options, RISK_LABEL } from "@/lib/labels";
import type { FieldListItem, SortDir } from "@/types/api";

const FILTER_KEYS = [
  "search",
  "crop",
  "season",
  "region",
  "risk_level",
  "confidence",
  "status",
  "sort_by",
  "sort_dir",
] as const;

export function FieldsPage() {
  const can = usePermissions();
  const navigate = useNavigate();
  const { values, set, reset, page, pageSize, activeCount } = useUrlFilters(
    FILTER_KEYS,
    { page_size: "15" },
  );
  const sortBy = values.sort_by || "risk";
  const sortDir = (values.sort_dir || "desc") as SortDir;
  const query = {
    search: values.search,
    crop: values.crop,
    season: values.season,
    region: values.region,
    risk_level: values.risk_level,
    confidence: values.confidence,
    status: values.status,
    sort_by: sortBy,
    sort_dir: sortDir,
    page,
    page_size: pageSize,
  };
  const list = useQuery({
    queryKey: qk.fields(query),
    queryFn: () => fieldsApi.list(query),
    placeholderData: keepPreviousData,
  });
  const filters = useQuery({
    queryKey: qk.fieldFilters,
    queryFn: fieldsApi.filters,
    staleTime: 5 * 60_000,
  });
  const filterCount =
    activeCount - (values.sort_by ? 1 : 0) - (values.sort_dir ? 1 : 0);

  const columns: Column<FieldListItem>[] = [
    {
      key: "code",
      header: "Field ID",
      sortKey: "field_code",
      cell: (f) => (
        <div>
          <p className="font-medium text-ink">{f.field_code}</p>
          <p className="max-w-[160px] truncate text-xs text-ink-3">
            {f.name ?? "—"}
          </p>
        </div>
      ),
    },
    {
      key: "crop",
      header: "Crop",
      sortKey: "crop_type",
      cell: (f) => <span className="text-ink-2">{f.crop_type}</span>,
    },
    {
      key: "region",
      header: "Location",
      sortKey: "region",
      hideBelow: "lg",
      cell: (f) => (
        <div>
          <p className="max-w-[170px] truncate text-ink-2">{f.region ?? "—"}</p>
          {f.acreage != null && (
            <p className="tabular text-xs text-ink-3">{f.acreage} ac</p>
          )}
        </div>
      ),
    },
    {
      key: "season",
      header: "Season",
      sortKey: "season_year",
      cell: (f) => <span className="tabular text-ink-2">{f.season_year}</span>,
      hideBelow: "md",
    },
    {
      key: "risk",
      header: "Current risk",
      sortKey: "risk",
      cell: (f) => (
        <div className="flex items-center gap-2">
          <RiskScore
            value={f.risk?.overall_risk_score}
            level={f.risk?.risk_level}
          />
          <RiskDelta delta={f.risk?.risk_delta} />
        </div>
      ),
    },
    {
      key: "level",
      header: "Risk level",
      cell: (f) => (
        <div className="flex flex-col items-start gap-1">
          <RiskBadge level={f.risk?.risk_level} />
          {f.risk?.insufficient_data && (
            <span className="text-[11px] text-ink-3">Insufficient data</span>
          )}
        </div>
      ),
    },
    {
      key: "conf",
      header: "Confidence",
      sortKey: "confidence",
      cell: (f) => <ConfidenceValue value={f.risk?.confidence_score} />,
    },
    {
      key: "intelligence",
      header: "Season & yield",
      hideBelow: "lg",
      cell: (f) => <FieldIntelligenceCell field={f} />,
    },
    {
      key: "driver",
      header: "Primary driver",
      hideBelow: "lg",
      cell: (f) => (
        <div>
          <p className="text-ink-2">{f.risk?.primary_driver_label ?? "—"}</p>
          {!!f.risk?.missing_signals.length && (
            <p className="text-xs text-medium-ink">
              {f.risk.missing_signals.length} missing signal
              {f.risk.missing_signals.length > 1 ? "s" : ""}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "updated",
      header: "Last updated",
      sortKey: "updated",
      hideBelow: "xl",
      cell: (f) => <span className="text-ink-3">{timeAgo(f.updated_at)}</span>,
    },
    {
      key: "status",
      header: "Status",
      sortKey: "status",
      hideBelow: "md",
      cell: (f) => <FieldStatusBadge status={f.status} />,
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (f) => (
        <div onClick={(e) => e.stopPropagation()} className="inline-block">
          <Popover
            className="w-48 p-1.5"
            trigger={({ toggle }) => (
              <button
                onClick={toggle}
                className="rounded-md p-1.5 text-ink-3 hover:bg-surface-3 hover:text-ink"
                aria-label={`Actions for ${f.field_code}`}
              >
                <MoreHorizontal className="size-4" />
              </button>
            )}
          >
            {(close) => (
              <>
                <MenuItem
                  icon={Eye}
                  onClick={() => {
                    close();
                    navigate(
                      `/fields/${f.field_code}${values.season ? `?season=${values.season}` : ""}`,
                    );
                  }}
                >
                  View field
                </MenuItem>
                {can.fieldOps && (
                  <MenuItem
                    icon={FileSearch}
                    onClick={() => {
                      close();
                      navigate(`/investigations/${f.field_code}`);
                    }}
                  >
                    Investigate
                  </MenuItem>
                )}
              </>
            )}
          </Popover>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Fields"
        description="Every monitored field with its latest weekly risk assessment from the Snowflake pipeline."
      />
      <Card className="overflow-hidden">
        <div className="border-b border-line p-4">
          <FilterBar activeCount={filterCount} onReset={reset}>
            <SearchInput
              value={values.search}
              onChange={(v) => set({ search: v })}
              placeholder="Search ID, farm, county or variety"
            />
            <FilterSelect
              value={values.crop}
              onChange={(v) => set({ crop: v })}
              placeholder="All crops"
              options={(filters.data?.crops ?? []).map((c) => ({
                value: c,
                label: c,
              }))}
            />
            <FilterSelect
              value={values.season}
              onChange={(v) => set({ season: v })}
              placeholder="All seasons"
              options={(filters.data?.seasons ?? []).map((y) => ({
                value: String(y),
                label: String(y),
              }))}
            />
            <FilterSelect
              value={values.region}
              onChange={(v) => set({ region: v })}
              placeholder="All locations"
              options={(filters.data?.regions ?? []).map((r) => ({
                value: r,
                label: r,
              }))}
            />
            <FilterSelect
              value={values.risk_level}
              onChange={(v) => set({ risk_level: v })}
              placeholder="All risk levels"
              options={options(RISK_LABEL)}
            />
            <FilterSelect
              value={values.confidence}
              onChange={(v) => set({ confidence: v })}
              placeholder="Any confidence"
              options={[
                { value: "high", label: "High (≥ 75%)" },
                { value: "medium", label: "Moderate (50–75%)" },
                { value: "low", label: "Low (< 50%)" },
              ]}
            />
            <FilterSelect
              value={values.status}
              onChange={(v) => set({ status: v })}
              placeholder="Any status"
              options={options(FIELD_STATUS_LABEL)}
            />
          </FilterBar>
        </div>
        <DataTable
          columns={columns}
          rows={list.data?.items}
          rowKey={(f) => f.id}
          loading={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          onRowClick={(f) =>
            navigate(
              `/fields/${f.field_code}${values.season ? `?season=${values.season}` : ""}`,
            )
          }
          sort={{ by: sortBy, dir: sortDir }}
          onSort={(by, dir) => set({ sort_by: by, sort_dir: dir })}
          empty={
            <EmptyState
              title="No fields match these filters"
              description="Clear filters to see all fields."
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
    </div>
  );
}
