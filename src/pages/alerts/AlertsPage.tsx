import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileSearch,
  MoreHorizontal,
  Siren,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { alertsApi } from "@/api/endpoints";
import { qk } from "@/api/queryKeys";
import {
  AlertStatusBadge,
  ConfidenceValue,
  PriorityBadge,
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
import { MenuItem, Popover } from "@/components/ui/Menu";
import { ConfirmDialog } from "@/components/ui/Modal";
import { PageHeader, StatCard } from "@/components/ui/Misc";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { usePermissions } from "@/lib/permissions";
import { useWorkflowMutation } from "@/hooks/useWorkflowMutation";
import { dayBoundary, formatDateTime, timeAgo } from "@/lib/format";
import { ALERT_TYPE_LABEL, options, PRIORITY_LABEL } from "@/lib/labels";
import type { Alert, AlertStatus, SortDir } from "@/types/api";

const KEYS = [
  "status",
  "priority",
  "alert_type",
  "field",
  "date_from",
  "date_to",
  "sort_by",
  "sort_dir",
] as const;
type Pending = { kind: "resolve" | "review"; alert: Alert } | null;

export function AlertsPage() {
  const can = usePermissions();
  const navigate = useNavigate();
  const { values, set, page, pageSize, activeCount } = useUrlFilters(KEYS, {
    status: "open",
    page_size: "15",
  });
  const [pending, setPending] = useState<Pending>(null);
  const sortBy = values.sort_by || "priority";
  const sortDir = (values.sort_dir ||
    (sortBy === "priority" ? "asc" : "desc")) as SortDir;
  const tab = values.status || "open";

  const query = {
    status: tab === "open" || tab === "all" ? undefined : tab,
    open_only: tab === "open" ? true : undefined,
    priority: values.priority,
    alert_type: values.alert_type,
    field: values.field,
    date_from: dayBoundary(values.date_from),
    date_to: dayBoundary(values.date_to, true),
    sort_by: sortBy,
    sort_dir: sortDir,
    page,
    page_size: pageSize,
  };
  const list = useQuery({
    queryKey: qk.alerts(query),
    queryFn: () => alertsApi.list(query),
    placeholderData: keepPreviousData,
  });
  const summary = useQuery({
    queryKey: qk.alertSummary,
    queryFn: alertsApi.summary,
  });
  const sm = summary.data;

  const setStatus = useWorkflowMutation(
    ({ id, status }: { id: number; status: "acknowledged" | "resolved" }) =>
      alertsApi.setStatus(id, status),
    {
      success: (a) =>
        `Alert ${a.status === "resolved" ? "resolved" : "acknowledged"}`,
      onSuccess: () => setPending(null),
    },
  );
  const startInvestigation = useWorkflowMutation(
    (a: Alert) => alertsApi.startInvestigation(a.id),
    {
      success: "Investigation ready",
      onSuccess: (inv) => navigate(`/investigations/${inv.field_code}`),
    },
  );
  const sendForReview = useWorkflowMutation(
    (a: Alert) => alertsApi.sendForReview(a.id),
    {
      success: (inv) => `${inv.field_code} sent to agronomist review`,
      onSuccess: () => setPending(null),
    },
  );

  const filterCount =
    activeCount -
    (values.status ? 1 : 0) -
    (values.sort_by ? 1 : 0) -
    (values.sort_dir ? 1 : 0);

  const columns: Column<Alert>[] = [
    {
      key: "priority",
      header: "Priority",
      sortKey: "priority",
      cell: (a) => <PriorityBadge priority={a.priority} />,
    },
    {
      key: "field",
      header: "Field",
      cell: (a) => (
        <div>
          <p className="font-medium text-ink">{a.field_code}</p>
          <p className="text-xs text-ink-3">{a.crop_type}</p>
        </div>
      ),
    },
    {
      key: "reason",
      wrap: true,
      header: "Alert",
      className: "min-w-[220px] max-w-[360px]",
      cell: (a) => (
        <div>
          <p className="font-medium text-ink">
            {ALERT_TYPE_LABEL[a.alert_type]}
          </p>
          <p className="line-clamp-1 text-xs text-ink-3" title={a.reason}>
            {a.reason}
          </p>
        </div>
      ),
    },
    {
      key: "risk",
      header: "Risk",
      sortKey: "risk",
      cell: (a) => <RiskScore value={a.risk_score} level={a.risk_level} />,
    },
    {
      key: "conf",
      header: "Confidence",
      sortKey: "confidence",
      hideBelow: "md",
      cell: (a) => <ConfidenceValue value={a.confidence_score} />,
    },
    {
      key: "created",
      header: "Created",
      sortKey: "created",
      hideBelow: "lg",
      cell: (a) => (
        <span className="text-ink-3" title={formatDateTime(a.created_at)}>
          {timeAgo(a.created_at)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (a) => <AlertStatusBadge status={a.status} />,
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (a) => (
        <div onClick={(e) => e.stopPropagation()} className="inline-block">
          <Popover
            className="w-56 p-1.5"
            trigger={({ toggle }) => (
              <button
                onClick={toggle}
                className="rounded-md p-1.5 text-ink-3 hover:bg-surface-3 hover:text-ink"
                aria-label={`Actions for alert ${a.id}`}
              >
                <MoreHorizontal className="size-4" />
              </button>
            )}
          >
            {(close) => {
              const run = (fn: () => void) => () => {
                close();
                fn();
              };
              const open = a.status !== "resolved" && can.fieldOps;
              return (
                <>
                  <MenuItem
                    icon={Eye}
                    onClick={run(() => navigate(`/fields/${a.field_code}`))}
                  >
                    View field
                  </MenuItem>
                  {open && (
                    <MenuItem
                      icon={FileSearch}
                      onClick={run(() => startInvestigation.mutate(a))}
                    >
                      {a.investigation_id
                        ? "Open investigation"
                        : "Start investigation"}
                    </MenuItem>
                  )}
                  {open && a.status !== "in_review" && (
                    <MenuItem
                      icon={ClipboardCheck}
                      onClick={run(() =>
                        setPending({ kind: "review", alert: a }),
                      )}
                    >
                      Send for review
                    </MenuItem>
                  )}
                  {a.status === "new" && can.fieldOps && (
                    <MenuItem
                      icon={CheckCheck}
                      onClick={run(() =>
                        setStatus.mutate({ id: a.id, status: "acknowledged" }),
                      )}
                    >
                      Mark acknowledged
                    </MenuItem>
                  )}
                  {open && (
                    <MenuItem
                      icon={CheckCircle2}
                      onClick={run(() =>
                        setPending({ kind: "resolve", alert: a }),
                      )}
                    >
                      Resolve
                    </MenuItem>
                  )}
                </>
              );
            }}
          </Popover>
        </div>
      ),
    },
  ];

  const tabs: { value: string; label: string; count?: number }[] = [
    {
      value: "open",
      label: "Open",
      count: sm ? sm.new + sm.acknowledged + sm.in_review : undefined,
    },
    { value: "new", label: "New", count: sm?.new },
    { value: "acknowledged", label: "Acknowledged", count: sm?.acknowledged },
    { value: "in_review", label: "In review", count: sm?.in_review },
    { value: "resolved", label: "Resolved", count: sm?.resolved },
    { value: "all", label: "All" },
  ];

  return (
    <div>
      <PageHeader
        title="Alerts & Priorities"
        description="Alerts raised from pipeline risk outputs and workflow escalations."
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={Siren}
          tone="high"
          label="Critical (open)"
          value={sm?.critical_open ?? "—"}
          loading={summary.isLoading}
          onClick={() => set({ priority: "critical", status: "open" })}
        />
        <StatCard
          icon={TriangleAlert}
          tone="medium"
          label="High priority (open)"
          value={sm?.high_open ?? "—"}
          loading={summary.isLoading}
          onClick={() => set({ priority: "high", status: "open" })}
        />
        <StatCard
          icon={TriangleAlert}
          tone="info"
          label="New"
          value={sm?.new ?? "—"}
          loading={summary.isLoading}
          onClick={() => set({ status: "new", priority: "" })}
        />
        <StatCard
          icon={ClipboardCheck}
          tone="violet"
          label="In review"
          value={sm?.in_review ?? "—"}
          loading={summary.isLoading}
          onClick={() => set({ status: "in_review", priority: "" })}
        />
      </div>

      <Card className="overflow-hidden">
        <div className="space-y-4 border-b border-line px-4 pt-3 pb-4">
          <Tabs
            items={tabs}
            value={tab}
            onChange={(v) => set({ status: v as AlertStatus | "open" | "all" })}
          />
          <FilterBar
            activeCount={filterCount}
            onReset={() =>
              set({
                priority: "",
                alert_type: "",
                field: "",
                date_from: "",
                date_to: "",
              })
            }
          >
            <SearchInput
              value={values.field}
              onChange={(v) => set({ field: v })}
              placeholder="Filter by field ID"
              className="sm:w-52"
            />
            <FilterSelect
              value={values.priority}
              onChange={(v) => set({ priority: v })}
              placeholder="All priorities"
              options={options(PRIORITY_LABEL)}
            />
            <FilterSelect
              value={values.alert_type}
              onChange={(v) => set({ alert_type: v })}
              placeholder="All alert types"
              options={options(ALERT_TYPE_LABEL)}
            />
            <DateInput
              label="Created from"
              value={values.date_from}
              onChange={(v) => set({ date_from: v })}
            />
            <DateInput
              label="Created to"
              value={values.date_to}
              onChange={(v) => set({ date_to: v })}
            />
          </FilterBar>
        </div>
        <DataTable
          columns={columns}
          rows={list.data?.items}
          rowKey={(a) => a.id}
          loading={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          onRowClick={(a) => navigate(`/fields/${a.field_code}`)}
          sort={{ by: sortBy, dir: sortDir }}
          onSort={(by, dir) => set({ sort_by: by, sort_dir: dir })}
          rowClassName={(a) =>
            a.status === "new" ? "bg-info-soft/40" : undefined
          }
          empty={
            <EmptyState
              icon={CheckCircle2}
              title="No alerts here"
              description="Nothing matches the current view."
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

      <ConfirmDialog
        open={pending?.kind === "resolve"}
        onClose={() => setPending(null)}
        title="Resolve alert?"
        description={
          pending
            ? `${ALERT_TYPE_LABEL[pending.alert.alert_type]} on ${pending.alert.field_code} will be marked resolved.`
            : ""
        }
        confirmLabel="Resolve"
        loading={setStatus.isPending}
        onConfirm={() =>
          pending &&
          setStatus.mutate({ id: pending.alert.id, status: "resolved" })
        }
      />
      <ConfirmDialog
        open={pending?.kind === "review"}
        onClose={() => setPending(null)}
        title="Send to agronomist review?"
        description={
          pending
            ? `An investigation for ${pending.alert.field_code} will be opened (or reused) and submitted for agronomist review. Open alerts on this field move to “In review”.`
            : ""
        }
        confirmLabel="Send for review"
        loading={sendForReview.isPending}
        onConfirm={() => pending && sendForReview.mutate(pending.alert)}
      />
    </div>
  );
}
