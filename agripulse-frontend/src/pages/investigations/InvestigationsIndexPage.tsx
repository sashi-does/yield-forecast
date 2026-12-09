import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FileSearch, Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { fieldsApi, investigationsApi } from "@/api/endpoints";
import { qk } from "@/api/queryKeys";
import {
  InvestigationStatusBadge,
  PriorityBadge,
  RiskBadge,
  RiskScore,
} from "@/components/risk/RiskBadges";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { FilterBar, SearchInput } from "@/components/ui/Filters";
import { FormField, Select } from "@/components/ui/Form";
import { PageHeader } from "@/components/ui/Misc";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { usePermissions } from "@/lib/permissions";
import { timeAgo } from "@/lib/format";
import type { InvestigationListItem } from "@/types/api";

export function InvestigationsIndexPage() {
  const can = usePermissions();
  const navigate = useNavigate();
  const { values, set, page, pageSize } = useUrlFilters(
    ["tab", "field"] as const,
    { tab: "active", page_size: "15" },
  );
  const [picker, setPicker] = useState(false);
  const tab = values.tab || "active";
  const query = {
    status: ["open", "escalated", "sent_for_review", "closed"].includes(tab)
      ? tab
      : undefined,
    active_only: tab === "active" ? true : undefined,
    field: values.field,
    page,
    page_size: pageSize,
  };
  const list = useQuery({
    queryKey: qk.investigations(query),
    queryFn: () => investigationsApi.list(query),
    placeholderData: keepPreviousData,
  });

  const columns: Column<InvestigationListItem>[] = [
    {
      key: "field",
      header: "Field",
      cell: (i) => (
        <div>
          <p className="font-medium text-ink">{i.field_code}</p>
          <p className="text-xs text-ink-3">{i.crop_type}</p>
        </div>
      ),
    },
    {
      key: "reason",
      wrap: true,
      header: "Reason",
      className: "max-w-[320px]",
      cell: (i) => (
        <div>
          <p className="line-clamp-1 text-ink">{i.reason}</p>
          <p className="text-xs text-ink-3">
            #{i.id} · {i.entry_count} entries
          </p>
        </div>
      ),
    },
    {
      key: "priority",
      header: "Priority",
      cell: (i) => <PriorityBadge priority={i.priority} />,
    },
    {
      key: "risk",
      header: "Risk at opening",
      hideBelow: "md",
      cell: (i) => (
        <div className="flex items-center gap-2">
          <RiskScore
            value={i.risk_score}
            level={i.risk_level}
            showBar={false}
          />
          <RiskBadge level={i.risk_level} />
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (i) => <InvestigationStatusBadge status={i.status} />,
    },
    {
      key: "owner",
      header: "Opened by",
      hideBelow: "lg",
      cell: (i) => <span className="text-ink-2">{i.created_by ?? "—"}</span>,
    },
    {
      key: "updated",
      header: "Last activity",
      hideBelow: "lg",
      cell: (i) => <span className="text-ink-3">{timeAgo(i.updated_at)}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Field Investigation"
        description="Investigate why fields were flagged, record findings and send them for agronomist review."
        actions={
          can.fieldOps && (
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => setPicker(true)}
            >
              New investigation
            </Button>
          )
        }
      />
      <Card className="overflow-hidden">
        <div className="space-y-4 border-b border-line px-4 pt-3 pb-4">
          <Tabs
            items={[
              { value: "active", label: "Active" },
              { value: "escalated", label: "Escalated" },
              { value: "sent_for_review", label: "Sent for review" },
              { value: "closed", label: "Closed" },
              { value: "all", label: "All" },
            ]}
            value={tab}
            onChange={(v) => set({ tab: v })}
          />
          <FilterBar>
            <SearchInput
              value={values.field}
              onChange={(v) => set({ field: v })}
              placeholder="Filter by field ID"
            />
          </FilterBar>
        </div>
        <DataTable
          columns={columns}
          rows={list.data?.items}
          rowKey={(i) => i.id}
          loading={list.isFetching}
          error={list.error}
          onRetry={() => list.refetch()}
          onRowClick={(i) =>
            navigate(
              `/investigations/${i.field_code}${i.status === "closed" ? `?id=${i.id}` : ""}`,
            )
          }
          empty={
            <EmptyState
              icon={FileSearch}
              title="No investigations"
              description="Start one from a flagged field or an alert."
              action={
                can.fieldOps ? (
                  <Button icon={Plus} onClick={() => setPicker(true)}>
                    New investigation
                  </Button>
                ) : undefined
              }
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
      <FieldPicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(code) => navigate(`/investigations/${code}?new=1`)}
      />
    </div>
  );
}

function FieldPicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  const query = { page_size: 100, sort_by: "risk", sort_dir: "desc" };
  const fields = useQuery({
    queryKey: qk.fields(query),
    queryFn: () => fieldsApi.list(query),
    enabled: open,
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="New investigation"
      description="Choose the field to investigate."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!code}
            onClick={() => onPick(code)}
          >
            Continue
          </Button>
        </>
      }
    >
      <FormField label="Field" htmlFor="pick-field">
        <Select
          id="pick-field"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={fields.isLoading ? "Loading…" : "Select a field"}
          options={(fields.data?.items ?? []).map((f) => ({
            value: f.field_code,
            label: `${f.field_code} — ${f.crop_type} (${f.risk ? f.risk.risk_level.toLowerCase() : "unscored"})`,
          }))}
        />
      </FormField>
    </Modal>
  );
}
