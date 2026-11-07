/**
 * RiskIntelligencePanel — Team 1, Week 4
 *
 * Displays telemetry details from the Risk Intelligence pipeline
 * (FIELD_RISK_CONFIDENCE_SCORECARD_PB, model risk-confidence-v1.0):
 *  - Ranked top-3 risk drivers (signal score x signal weight)
 *  - Risk range (lower and upper bounds)
 *  - Confidence level
 *  - Provisional assessment notice (when is_provisional === true)
 *  - Conflicting signals notice (when conflicting_signals === true)
 *  - Review-required status (sourced directly from the Decision Engine endpoint)
 *
 * Does not recompute risk scores, levels, or decision rules.
 */

import { useQuery } from "@tanstack/react-query";
import { AlertCircle, HelpCircle } from "lucide-react";
import { fieldsApi } from "@/api/endpoints";
import { qk } from "@/api/queryKeys";
import { SIGNAL_ICON, SIGNAL_LABEL } from "@/components/risk/SignalBreakdown";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { KeyValue } from "@/components/ui/Misc";
import { Spinner } from "@/components/ui/States";
import { usePreferences } from "@/context/PreferencesContext";
import { formatPercent, formatScore } from "@/lib/format";
import type { FieldDetail, RiskDriver } from "@/types/api";

interface RiskIntelligencePanelProps {
  fieldCode: string;
  field?: FieldDetail;
}

export function RiskIntelligencePanel({
  fieldCode,
  field,
}: RiskIntelligencePanelProps) {
  const { scoreFormat } = usePreferences();

  const { data: fieldData, isLoading: isFieldLoading } = useQuery({
    queryKey: qk.field(fieldCode),
    queryFn: () => fieldsApi.get(fieldCode),
    enabled: !field,
  });

  const currentField = field ?? fieldData;
  const snapshot = currentField?.snapshot;
  const risk = currentField?.risk;
  const isLoading = !field && isFieldLoading;

  const drivers: RiskDriver[] =
    snapshot?.top_drivers ?? risk?.top_drivers ?? [];

  const riskRange =
    snapshot?.risk_lower_bound != null && snapshot?.risk_upper_bound != null
      ? `${formatScore(snapshot.risk_lower_bound, scoreFormat)} – ${formatScore(snapshot.risk_upper_bound, scoreFormat)}`
      : null;

  const confidenceLevel = snapshot?.confidence_level ?? null;

  return (
    <Card>
      <CardHeader
        title="Risk Intelligence"
        description="Pipeline telemetry, risk bounds and top drivers"
      />
      <CardBody className="space-y-4">
        {isLoading && (
          <div className="flex items-center justify-center py-6">
            <Spinner />
          </div>
        )}

        {!isLoading && (
          <>
            {/* Notices: Provisional assessment & Conflicting signals */}
            {snapshot?.is_provisional && (
              <div className="flex items-center gap-2 rounded-lg bg-medium-soft px-3 py-2 text-[13px] text-medium-ink">
                <AlertCircle className="size-4 shrink-0 text-medium-ink" />
                <span>Provisional assessment (signal coverage &lt; 100%)</span>
              </div>
            )}

            {snapshot?.conflicting_signals === true && (
              <div className="flex items-center gap-2 text-[13px] text-medium-ink">
                <span className="size-1.5 rounded-full bg-medium" aria-hidden />
                <span>Conflicting signals detected across telemetry</span>
              </div>
            )}

            {/* Risk range & Confidence level */}
            <KeyValue
              items={[
                {
                  label: "Risk range (bounds)",
                  value: (
                    <span className="tabular text-sm font-medium text-ink">
                      {riskRange ?? "—"}
                    </span>
                  ),
                },
                {
                  label: "Confidence level",
                  value: confidenceLevel ? (
                    <Badge
                      tone={
                        confidenceLevel.toUpperCase() === "HIGH"
                          ? "brand"
                          : confidenceLevel.toUpperCase() === "MEDIUM"
                            ? "medium"
                            : "high"
                      }
                      uppercase
                    >
                      {confidenceLevel}
                    </Badge>
                  ) : (
                    <span className="text-sm text-ink-3">—</span>
                  ),
                },
              ]}
            />

            {/* Top 3 Risk Drivers */}
            <div className="space-y-2 border-t border-line pt-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">
                  Top Risk Drivers
                </p>
                <span className="text-xs text-ink-3">
                  Ranked by weighted contribution
                </span>
              </div>

              {drivers.length === 0 ? (
                <p className="text-sm text-ink-3">No drivers identified.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {drivers.slice(0, 3).map((d) => {
                    const Icon = SIGNAL_ICON[d.key] ?? HelpCircle;
                    const label = SIGNAL_LABEL[d.key] ?? d.label;
                    return (
                      <li
                        key={d.key}
                        className="flex items-center justify-between py-2 first:pt-1 last:pb-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded bg-surface-3 text-[11px] font-semibold text-ink-2">
                            #{d.rank}
                          </span>
                          <Icon className="size-4 shrink-0 text-ink-3" />
                          <span className="truncate text-sm font-medium text-ink">
                            {label}
                          </span>
                          <span className="text-xs text-ink-3">
                            ({formatPercent(d.weight)} wt)
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 tabular text-right">
                          <div>
                            <span className="text-xs text-ink-3">Score: </span>
                            <span className="text-xs font-medium text-ink">
                              {formatScore(d.score, scoreFormat)}
                            </span>
                          </div>
                          <div className="w-16">
                            <span className="text-xs text-ink-3">
                              Contrib:{" "}
                            </span>
                            <span className="text-xs font-semibold text-ink">
                              {formatScore(d.weighted_score, scoreFormat)}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}
