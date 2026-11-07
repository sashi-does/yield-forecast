import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi, beforeEach, beforeAll } from "vitest";
import { fieldsApi } from "@/api/endpoints";
import { RiskIntelligencePanel } from "@/components/risk/RiskIntelligencePanel";
import { AuthProvider } from "@/context/AuthContext";
import { PreferencesProvider } from "@/context/PreferencesContext";
import type { DecisionOutput, FieldDetail, RiskSnapshot } from "@/types/api";

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

const mockDecision: DecisionOutput = {
  field_code: "FLD-001",
  snapshot_id: 10,
  week_index: 5,
  risk_score: 0.65,
  risk_level: "HIGH",
  confidence: 0.8,
  primary_driver: "pest",
  missing_signals: [],
  conflicting_signals: false,
  review_required: true,
  review_reasons: ["High risk"],
  priority: "high",
  recommended_action: "Scout field",
  action_reason: "Pest driver",
  field_status: "monitoring",
  review_status: null,
  last_decision_type: null,
  decision_is_current: false,
};

const mockSnapshot: RiskSnapshot = {
  id: 10,
  field_code: "FLD-001",
  season_year: 2026,
  week_index: 5,
  crop_type: "Corn",
  pest_risk: 0.75,
  gdd_risk: 0.6,
  weather_disease_risk: 0.5,
  ndvi_stress: 0.3,
  historical_deviation_risk: 0.2,
  overall_risk_score: 0.65,
  risk_level: "HIGH",
  confidence_score: 0.8,
  missing_signals: [],
  data_quality_score: 0.9,
  data_quality_flags: {},
  observed_at: "2026-05-20T12:00:00Z",
  ingested_at: "2026-05-20T12:05:00Z",
  assessment_id: "FLD-001_2026_W05",
  risk_lower_bound: 0.55,
  risk_upper_bound: 0.75,
  confidence_level: "HIGH",
  is_provisional: false,
  insufficient_data: false,
  conflicting_signals: false,
  dominant_pest: "Corn Rootworm",
  dominant_disease: null,
  dominant_driver: "pest",
  top_drivers: [
    {
      key: "pest",
      label: "Pest",
      score: 0.75,
      weight: 0.3,
      weighted_score: 0.225,
      rank: 1,
    },
    {
      key: "gdd",
      label: "GDD",
      score: 0.6,
      weight: 0.25,
      weighted_score: 0.15,
      rank: 2,
    },
    {
      key: "weather_disease",
      label: "Weather / Disease",
      score: 0.5,
      weight: 0.2,
      weighted_score: 0.1,
      rank: 3,
    },
  ],
  gdd_direction: "AHEAD",
  model_version: "risk-confidence-v1.0",
  period_start: "2026-05-14",
  period_end: "2026-05-20",
};

const mockFieldDetail: FieldDetail = {
  id: 1,
  field_code: "FLD-001",
  name: "North 40",
  region: "Story County, IA",
  area_hectares: 50.0,
  acreage: 123.5,
  crop_type: "Corn",
  season_year: 2026,
  status: "monitoring",
  season_intelligence: null,
  yield_forecast: null,
  updated_at: "2026-05-20T12:00:00Z",
  recommended_action: "Scout field",
  active_investigation_id: null,
  profile: {
    crop_variety: "Pioneer 1197",
    soil_type: "Clarion loam",
    planting_date: "2026-04-25",
    harvest_date: null,
    winter_severity: null,
    historical_yield_baseline: 185.0,
    seasons: [2026],
  },
  counts: {
    open_alerts: 1,
    open_investigations: 0,
    pending_reviews: 0,
    decisions: 0,
  },
  signals: [],
  history: [],
  observations: [],
  risk: {
    snapshot_id: 10,
    week_index: 5,
    overall_risk_score: 0.65,
    risk_level: "HIGH",
    confidence_score: 0.8,
    risk_delta: 0.05,
    primary_driver: "pest",
    primary_driver_label: "Pest",
    missing_signals: [],
    data_quality_score: 0.9,
    insufficient_data: false,
    is_provisional: false,
    observed_at: "2026-05-20T12:00:00Z",
    top_drivers: [
      {
        key: "pest",
        label: "Pest",
        score: 0.75,
        weight: 0.3,
        weighted_score: 0.225,
        rank: 1,
      },
      {
        key: "gdd",
        label: "GDD",
        score: 0.6,
        weight: 0.25,
        weighted_score: 0.15,
        rank: 2,
      },
      {
        key: "weather_disease",
        label: "Weather / Disease",
        score: 0.5,
        weight: 0.2,
        weighted_score: 0.1,
        rank: 3,
      },
    ],
  },
  snapshot: mockSnapshot,
};

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <PreferencesProvider>{children}</PreferencesProvider>
        </AuthProvider>
      </QueryClientProvider>
    );
  };
}

describe("RiskIntelligencePanel", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(fieldsApi, "decisionOutput").mockResolvedValue(mockDecision);
    vi.spyOn(fieldsApi, "get").mockResolvedValue(mockFieldDetail);
  });

  it("renders top 3 risk drivers with rank and details", async () => {
    render(
      <RiskIntelligencePanel fieldCode="FLD-001" field={mockFieldDetail} />,
      {
        wrapper: createWrapper(),
      },
    );

    expect(await screen.findByText("Top Risk Drivers")).toBeInTheDocument();
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText("#2")).toBeInTheDocument();
    expect(screen.getByText("#3")).toBeInTheDocument();
    expect(screen.getByText("Pest")).toBeInTheDocument();
    expect(screen.getByText("GDD")).toBeInTheDocument();
    expect(screen.getByText("Weather / Disease")).toBeInTheDocument();
  });

  it("renders risk bounds range and confidence level", async () => {
    render(
      <RiskIntelligencePanel fieldCode="FLD-001" field={mockFieldDetail} />,
      {
        wrapper: createWrapper(),
      },
    );

    expect(await screen.findByText("Risk range (bounds)")).toBeInTheDocument();
    expect(screen.getByText("55 – 75")).toBeInTheDocument();
    expect(screen.getByText("Confidence level")).toBeInTheDocument();
    expect(screen.getByText("HIGH")).toBeInTheDocument();
  });

  it("renders provisional assessment notice when is_provisional is true", async () => {
    const provisionalField = {
      ...mockFieldDetail,
      snapshot: { ...mockSnapshot, is_provisional: true },
    };

    render(
      <RiskIntelligencePanel fieldCode="FLD-001" field={provisionalField} />,
      {
        wrapper: createWrapper(),
      },
    );

    expect(
      await screen.findByText(/Provisional assessment/i),
    ).toBeInTheDocument();
  });

  it("does not render provisional assessment notice when is_provisional is false", async () => {
    render(
      <RiskIntelligencePanel fieldCode="FLD-001" field={mockFieldDetail} />,
      {
        wrapper: createWrapper(),
      },
    );

    await screen.findByText("Top Risk Drivers");
    expect(
      screen.queryByText(/Provisional assessment/i),
    ).not.toBeInTheDocument();
  });

  it("renders conflicting signals notice when conflicting_signals is true", async () => {
    const conflictingField = {
      ...mockFieldDetail,
      snapshot: { ...mockSnapshot, conflicting_signals: true },
    };

    render(
      <RiskIntelligencePanel fieldCode="FLD-001" field={conflictingField} />,
      {
        wrapper: createWrapper(),
      },
    );

    expect(
      await screen.findByText(/Conflicting signals detected across telemetry/i),
    ).toBeInTheDocument();
  });
});
