import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCheck, Clock, Hourglass } from "lucide-react";
import { useNavigate } from "react-router";
import { reviewsApi } from "@/api/endpoints";
import { qk } from "@/api/queryKeys";
import {
  ConfidenceValue,
  InvestigationStatusBadge,
  PriorityBadge,
  ReviewStatusBadge,
  RiskBadge,
  RiskScore,
} from "@/components/risk/RiskBadges";
import { Card } from "@/components/ui/Card";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FilterBar, SearchInput } from "@/components/ui/Filters";
import { PageHeader, StatCard } from "@/components/ui/Misc";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import { useAuth } from "@/context/AuthContext";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { formatDateTime, timeAgo } from "@/lib/format";
import type { ReviewListItem, ReviewStatus } from "@/types/api";

export function ReviewsPage() {
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const { values, set, page, pageSize } = useUrlFilters(
    ["status", "search"] as const,
    { status: "pending", page_size: "15" },
  );
  const status = (values.status || "pending") as ReviewStatus;
  const query = { status, search: values.search, page, page_size: pageSize };
  const list = useQuery({
    queryKey: qk.reviews(query),
    queryFn: () => reviewsApi.list(query),
    placeholderData: keepPreviousData,
  });
  const counts = useQuery({
    queryKey: qk.reviewCounts,
    queryFn: reviewsApi.counts,
  });
  const c = counts.data;

  const columns: Column<ReviewListItem>[] = [
    {
      key: "field",
      header: "Field",
      cell: (r) => (
        <div>
          <p className="font-medium text-ink">{r.field_code}</p>
          <p className="text-xs text-ink-3">{r.crop_type}</p>
        </div>
      ),
    },
    {
      key: "level",
      header: "Risk level",
      cell: (r) => <RiskBadge level={r.risk_level} />,
    },
    {
      key: "score",
      header: "Risk score",
      cell: (r) => <RiskScore value={r.risk_score} level={r.risk_level} />,
    },
    {
      key: "conf",
      header: "Confidence",
      hideBelow: "md",
      cell: (r) => <ConfidenceValue value={r.confidence_score} />,
    },
    {
      key: "driver",
      header: "Main risk driver",
      hideBelow: "lg",
      cell: (r) => (
        <span className="text-ink-2">{r.primary_driver_label ?? "—"}</span>
      ),
    },
    {
      key: "priority",
      header: "Priority",
      hideBelow: "lg",
      cell: (r) => <PriorityBadge priority={r.priority} />,
    },
    {
      key: "inv",
      header: "Investigation",
      hideBelow: "xl",
      cell: (r) => <InvestigationStatusBadge status={r.investigation_status} />,
    },
    {
      key: "submitted",
      header: status === "completed" ? "Completed" : "Submitted",
      cell: (r) => {
        const at = status === "completed" ? r.completed_at : r.submitted_at;
        return (
          <div title={formatDateTime(at)}>
            <p className="text-ink-2">{timeAgo(at)}</p>
            <p className="text-xs text-ink-3">
              {status === "completed" ? r.reviewer : r.submitted_by}
            </p>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <ReviewStatusBadge status={r.status} />,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Agronomist Review"
        description={
          hasRole("agronomist", "admin")
            ? "Review investigation findings and record decisions on recommended actions."
            : "Track investigations awaiting agronomist decisions."
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={Hourglass}
          tone="medium"
          label="Pending"
          value={c?.pending ?? "—"}
          loading={counts.isLoading}
          onClick={() => set({ status: "pending" })}
        />
        <StatCard
          icon={Clock}
          tone="violet"
          label="In review"
          value={c?.in_review ?? "—"}
          loading={counts.isLoading}
          onClick={() => set({ status: "in_review" })}
        />
        <StatCard
          icon={CheckCircle2}
          tone="low"
          label="Completed"
          value={c?.completed ?? "—"}
          loading={counts.isLoading}
          onClick={() => set({ status: "completed" })}
        />
      </div>
      <Card className="overflow-hidden">
        <div className="space-y-4 border-b border-line px-4 pt-3 pb-4">
          <Tabs
            items={[
              { value: "pending", label: "Pending", count: c?.pending },
              { value: "in_review", label: "In review", count: c?.in_review },
              { value: "completed", label: "Completed", count: c?.completed },
            ]}
            value={status}
            onChange={(v) => set({ status: v })}
          />
          <FilterBar>
            <SearchInput
              value={values.search}
              onChange={(v) => set({ search: v })}
              placeholder="Search field or crop"
            />
          </FilterBar>
        </div>
        <DataTable
          columns={columns}
          rows={list.data?.items}
          rowKey={(r) => r.id}
          loading={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          onRowClick={(r) => navigate(`/reviews/${r.id}`)}
          empty={
            <EmptyState
              icon={ClipboardCheck}
              title="Nothing in this queue"
              description="Reviews appear here when investigations are sent for agronomist review."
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
