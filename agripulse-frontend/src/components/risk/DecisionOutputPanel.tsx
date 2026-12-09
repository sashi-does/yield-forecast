/**
 * DecisionOutputPanel — Team 1, Week 4
 *
 * Fetches and displays the Decision Engine output for a field.
 *
 * Risk Intelligence values (risk_score, risk_level, confidence,
 * primary_driver, missing_signals) are owned by Team 2 and displayed in the
 * Risk Intelligence panel. This panel shows Decision Engine outputs:
 * review status, priority, recommended action, action reason, workflow state,
 * and conflicting signals alerts when flagged by Risk Intelligence.
 *
 * Values are displayed exactly as returned by the API.  No risk values are
 * calculated, transformed, or reformatted in this component.
 */

import { useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { fieldsApi } from "@/api/endpoints";
import { qk } from "@/api/queryKeys";
import { PriorityBadge } from "@/components/risk/RiskBadges";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { KeyValue } from "@/components/ui/Misc";
import { ErrorState, Spinner } from "@/components/ui/States";
import { cn } from "@/lib/cn";

interface DecisionOutputPanelProps {
  fieldCode: string;
  /** Pin to a specific snapshot (used by the Review page to match submission state). */
  snapshotId?: number | null;
  /** Hide the conflicting-signals notice when another panel (e.g. RiskIntelligencePanel) already displays it. Defaults to false. */
  hideConflicts?: boolean;
}

export function DecisionOutputPanel({
  fieldCode,
  snapshotId,
  hideConflicts = false,
}: DecisionOutputPanelProps) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.fieldDecisionOutput(fieldCode, snapshotId),
    queryFn: () => fieldsApi.decisionOutput(fieldCode, snapshotId),
  });

  /** One-line workflow state annotation shown under the review status badge.
   *
   * Priority order:
   *  1. Active review in progress → takes precedence over any past decision.
   *  2. Awaiting agronomist review → same.
   *  3. Decision recorded (current snapshot) → shown after the review cycle completes.
   *  4. Previous decision (older snapshot) → informational only.
   *  5. Nothing → no annotation.
   */
  function workflowLine() {
    if (!data) return null;
    if (data.review_status === "in_review") return "Review in progress";
    if (data.review_status === "pending") return "Awaiting agronomist review";
    if (data.last_decision_type) {
      const label =
        data.last_decision_type === "approved"
          ? "Approved"
          : data.last_decision_type === "modified"
            ? "Modified"
            : data.last_decision_type === "rejected"
              ? "Rejected"
              : "Further investigation requested";
      return data.decision_is_current
        ? `Decision recorded: ${label}`
        : `Previous decision: ${label}`;
    }
    return null;
  }

  const wfLine = workflowLine();

  return (
    <Card>
      <CardHeader
        title="Decision Engine"
        description="Review status and recommended action"
      />
      <CardBody className="space-y-4">
        {isLoading && (
          <div className="flex items-center justify-center py-6">
            <Spinner />
          </div>
        )}

        {error && (
          <ErrorState
            error={error}
            onRetry={() => refetch()}
            title="Could not load decision output"
          />
        )}

        {data && (
          <>
            {/* Review status */}
            <div
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2.5",
                data.review_required ? "bg-high-soft" : "bg-low-soft",
              )}
            >
              {data.review_required ? (
                <AlertCircle className="size-4 shrink-0 text-high-ink" />
              ) : (
                <CheckCircle2 className="size-4 shrink-0 text-low-ink" />
              )}
              <span
                className={cn(
                  "text-sm font-medium",
                  data.review_required ? "text-high-ink" : "text-low-ink",
                )}
              >
                {data.review_required ? "Review required" : "No review needed"}
              </span>
            </div>

            {/* Workflow state annotation — shown only when applicable */}
            {wfLine && <p className="text-[13px] text-ink-3">{wfLine}</p>}

            {/* Review reasons list */}
            {data.review_reasons.length > 0 && (
              <ul className="space-y-1">
                {data.review_reasons.map((reason) => (
                  <li
                    key={reason}
                    className="flex items-start gap-2 text-[13px] text-ink-2"
                  >
                    <span
                      className="mt-1.5 size-1.5 shrink-0 rounded-full bg-ink-3"
                      aria-hidden
                    />
                    {reason}
                  </li>
                ))}
              </ul>
            )}

            {/* Priority + action key-value grid */}
            <KeyValue
              items={[
                {
                  label: "Priority",
                  value: <PriorityBadge priority={data.priority} />,
                },
                {
                  label: "Recommended action",
                  value: (
                    <span
                      className={cn(
                        "text-sm",
                        data.recommended_action
                          ? "text-ink"
                          : "text-ink-3 italic",
                      )}
                    >
                      {data.recommended_action ?? "No action recommended"}
                    </span>
                  ),
                },
              ]}
            />

            {/* Action reason */}
            {data.action_reason && (
              <div className="rounded-lg bg-surface-2 px-3 py-2.5">
                <p className="mb-0.5 text-xs text-ink-3">Action reason</p>
                <p className="text-[13px] text-ink-2">{data.action_reason}</p>
              </div>
            )}

            {/* Conflicting signals — shown only when === true and not suppressed by hideConflicts */}
            {!hideConflicts && data.conflicting_signals === true && (
              <div className="flex items-center gap-2 text-[13px] text-medium-ink">
                <span className="size-1.5 rounded-full bg-medium" aria-hidden />
                Conflicting signals detected
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
