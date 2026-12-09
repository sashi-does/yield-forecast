import {
  ArrowRight,
  BellRing,
  Bug,
  ClipboardCheck,
  CloudRain,
  Database,
  FileSearch,
  Gauge,
  History,
  Leaf,
  Menu,
  Radar,
  ShieldCheck,
  Thermometer,
  Users,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import logo from "@/assets/logo.png";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { ProductPreview } from "./ProductPreview";

const NAV = [
  { href: "#features", label: "Features" },
  { href: "#workflow", label: "How it works" },
  { href: "#signals", label: "Signals" },
  { href: "#integration", label: "Integration" },
];

const SIGNALS = [
  {
    icon: Bug,
    label: "Pest pressure",
    body: "Scouting and trap data translated into field-level pest risk.",
  },
  {
    icon: Thermometer,
    label: "GDD",
    body: "Growing-degree-day accumulation versus expected crop stage.",
  },
  {
    icon: CloudRain,
    label: "Weather & disease",
    body: "Leaf wetness, humidity and rainfall that favour disease.",
  },
  {
    icon: Leaf,
    label: "NDVI stress",
    body: "Canopy vigour from satellite imagery, flagged when it drops.",
  },
  {
    icon: History,
    label: "Historical deviation",
    body: "How far this season departs from the field's own history.",
  },
];

const FEATURES = [
  {
    icon: Gauge,
    title: "Field risk at a glance",
    body: "Overall risk, risk level and the primary driver for every field, updated with each pipeline run.",
  },
  {
    icon: ShieldCheck,
    title: "Confidence you can trust",
    body: "Confidence and data-quality scores sit next to every number, with missing signals called out explicitly.",
  },
  {
    icon: BellRing,
    title: "Alerts & priorities",
    body: "High, rising, low-confidence and deviating fields raise prioritised alerts that teams can acknowledge and resolve.",
  },
  {
    icon: FileSearch,
    title: "Field investigations",
    body: "Record observations, findings, actions and a recommended next step — with the full signal breakdown alongside.",
  },
  {
    icon: ClipboardCheck,
    title: "Agronomist review",
    body: "Agronomists approve, modify or reject recommendations, or send the field back for further investigation.",
  },
  {
    icon: History,
    title: "Decision history",
    body: "Every decision is stored with the exact risk state it was made against, so outcomes can be audited later.",
  },
];

const STEPS = [
  {
    n: "01",
    title: "Detect",
    body: "The pipeline scores every field weekly. High or rising risk surfaces on the dashboard and as alerts.",
  },
  {
    n: "02",
    title: "Investigate",
    body: "Field managers open an investigation, walk the field and record what they find.",
  },
  {
    n: "03",
    title: "Review",
    body: "The investigation and recommendation go to an agronomist, with all signals and prior decisions in view.",
  },
  {
    n: "04",
    title: "Decide",
    body: "The agronomist records a decision. It lands in Decision History, linked to the field and its risk at the time.",
  },
];

const ROLES = [
  {
    title: "Field Managers",
    body: "Triage alerts, investigate flagged fields and send recommendations for review.",
  },
  {
    title: "Agronomists",
    body: "Review evidence, decide on recommended actions and leave guidance for the team.",
  },
  {
    title: "Admins",
    body: "Manage users and roles, and connect the risk pipeline that feeds the platform.",
  },
];

function Section({
  id,
  eyebrow,
  title,
  description,
  children,
  className,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={cn("scroll-mt-20 px-4 py-20 sm:px-6 lg:py-24", className)}
    >
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-wider text-brand-ink uppercase">
            {eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {title}
          </h2>
          {description && (
            <p className="mt-4 text-base text-ink-3">{description}</p>
          )}
        </div>
        <div className="mt-14">{children}</div>
      </div>
    </section>
  );
}

function CtaLink({
  to,
  children,
  variant = "primary",
  className,
}: {
  to: string;
  children: ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium transition-colors",
        variant === "primary"
          ? "bg-brand text-white shadow-card hover:bg-brand-hover dark:text-[#07130c]"
          : "border border-line bg-surface text-ink shadow-card hover:bg-surface-3",
        className,
      )}
    >
      {children}
    </Link>
  );
}

function LandingLogo() {
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <div className="flex size-9 shrink-0 items-center justify-center bg-transparent">
        <img
          src={logo}
          alt="AgriPulse Logo"
          className="size-8 object-contain"
        />
      </div>
      <div className="flex flex-col">
        <div className="flex items-center text-[17px] font-bold tracking-tight leading-tight">
          <span className="font-bold text-slate-900 dark:text-white">Agri</span>
          <span className="bg-gradient-to-r from-emerald-600 via-green-500 to-lime-500 bg-clip-text text-transparent font-extrabold dark:from-emerald-400 dark:via-green-400 dark:to-lime-300">
            Pulse
          </span>
        </div>
        <p className="truncate text-[10px] font-medium tracking-tight text-slate-500 dark:text-slate-400 leading-tight">
          Smarter Fields. Brighter Yields.
        </p>
      </div>
    </div>
  );
}

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-canvas text-ink">
      <header className="sticky top-0 shrink-0 z-40 border-b border-line/70 bg-surface/80 backdrop-blur-xl shadow-xs transition-colors">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            aria-label="AgriPulse home"
            className="shrink-0 transition-opacity hover:opacity-90"
          >
            <LandingLogo />
          </Link>

          <nav
            className="hidden items-center gap-6 lg:gap-8 md:flex shrink-0"
            aria-label="Landing"
          >
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                className="text-sm font-medium text-ink-2 hover:text-brand transition-colors whitespace-nowrap"
              >
                {n.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex shrink-0">
            <Link
              to="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-ink-2 hover:bg-surface-3 hover:text-ink transition-colors whitespace-nowrap"
            >
              Sign in
            </Link>
            <CtaLink to="/register" className="h-9.5 px-4 shadow-sm">
              Get started
            </CtaLink>
          </div>

          <button
            className="rounded-lg p-2 text-ink-2 hover:bg-surface-3 md:hidden transition-colors"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        {menuOpen && (
          <div className="border-t border-line bg-surface px-4 pt-2 pb-4 md:hidden">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setMenuOpen(false)}
                className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink-2 hover:bg-surface-3"
              >
                {n.label}
              </a>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-2 pt-2 border-t border-line">
              <CtaLink to="/login" variant="secondary" className="h-10">
                Sign in
              </CtaLink>
              <CtaLink to="/register" className="h-10">
                Get started
              </CtaLink>
            </div>
          </div>
        )}
      </header>

      <div className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin">
        <main>
          {/* Hero */}
          <section className="relative overflow-hidden px-4 pt-16 pb-20 sm:px-6 lg:pt-24">
            <div
              className="pointer-events-none absolute inset-0"
              aria-hidden
              style={{
                backgroundImage:
                  "radial-gradient(ellipse 60% 50% at 15% 0%, var(--brand-soft), transparent 70%), radial-gradient(ellipse 50% 40% at 95% 30%, var(--accent-soft), transparent 70%)",
              }}
            />
            <div className="relative mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1fr_1.15fr]">
              <div>
                <Badge tone="brand" className="px-3 py-1">
                  <Radar className="size-3.5" /> Risk & yield intelligence for
                  every field
                </Badge>
                <h1 className="mt-6 text-4xl leading-[1.08] font-semibold tracking-tight text-ink sm:text-5xl lg:text-[56px]">
                  Know which fields need attention —{" "}
                  <span className="text-brand-ink">and why.</span>
                </h1>
                <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-2">
                  AgriPulse turns weekly pest, weather, GDD, NDVI and historical
                  signals into field-level risk and confidence, then carries
                  your team from alert to investigation to an agronomist's
                  decision.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <CtaLink to="/register">
                    Get started <ArrowRight className="size-4" />
                  </CtaLink>
                  <CtaLink to="/login" variant="secondary">
                    Sign in to your workspace
                  </CtaLink>
                </div>
                <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-3">
                  {[
                    "Five risk signals per field",
                    "Confidence on every score",
                    "Full decision audit trail",
                  ].map((t) => (
                    <li key={t} className="inline-flex items-center gap-2">
                      <span className="size-1.5 rounded-full bg-brand" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <ProductPreview />
            </div>
          </section>

          {/* Signals */}
          <section
            id="signals"
            className="scroll-mt-20 border-y border-line bg-surface px-4 py-14 sm:px-6"
          >
            <div className="mx-auto max-w-6xl">
              <p className="text-center text-sm text-ink-3">
                Every field is scored on five signals from your risk pipeline
              </p>
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
                {SIGNALS.map((s) => (
                  <div key={s.label} className="text-center lg:text-left">
                    <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-brand-soft text-brand lg:mx-0">
                      <s.icon className="size-5" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-ink">
                      {s.label}
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink-3">
                      {s.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Features */}
          <Section
            id="features"
            eyebrow="Features"
            title="Everything between a risk score and a decision"
            description="One workspace for monitoring, investigating and deciding — built around the outputs your pipeline already produces."
          >
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="rounded-2xl border border-line bg-surface p-6 shadow-card transition-colors hover:border-line-strong"
                >
                  <div className="flex size-10 items-center justify-center rounded-xl bg-surface-3 text-ink-2">
                    <f.icon className="size-5" />
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-ink">
                    {f.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-3">
                    {f.body}
                  </p>
                </div>
              ))}
            </div>
          </Section>

          {/* Workflow */}
          <Section
            id="workflow"
            eyebrow="How it works"
            title="From alert to agronomist decision"
            description="A clear, auditable path for every flagged field."
            className="bg-surface-2"
          >
            <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li
                  key={s.n}
                  className="relative rounded-2xl border border-line bg-surface p-6 shadow-card"
                >
                  <span className="tabular text-sm font-semibold text-brand-ink">
                    {s.n}
                  </span>
                  <h3 className="mt-3 text-lg font-semibold text-ink">
                    {s.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-3">
                    {s.body}
                  </p>
                  {i < STEPS.length - 1 && (
                    <ArrowRight className="absolute top-1/2 -right-4 z-10 hidden size-5 -translate-y-1/2 rounded-full bg-canvas p-0.5 text-ink-3 lg:block" />
                  )}
                </li>
              ))}
            </ol>
          </Section>

          {/* Roles */}
          <Section
            id="roles"
            eyebrow="Built for the whole team"
            title="The right view for every role"
          >
            <div className="grid gap-5 md:grid-cols-3">
              {ROLES.map((r) => (
                <div
                  key={r.title}
                  className="rounded-2xl border border-line bg-surface p-6 shadow-card"
                >
                  <Users className="size-5 text-brand" />
                  <h3 className="mt-4 text-base font-semibold text-ink">
                    {r.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-3">
                    {r.body}
                  </p>
                </div>
              ))}
            </div>
          </Section>

          {/* Integration */}
          <section
            id="integration"
            className="scroll-mt-20 border-t border-line bg-surface px-4 py-20 sm:px-6 lg:py-24"
          >
            <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
              <div>
                <p className="text-xs font-semibold tracking-wider text-brand-ink uppercase">
                  Integration
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                  Runs on your Snowflake pipeline data
                </h2>
                <p className="mt-4 text-base leading-relaxed text-ink-3">
                  AgriPulse displays the scores your pipeline produces — it
                  never recalculates them. It reads the pipeline’s Snowflake
                  tables, updates each field and raises alerts.
                </p>
                <ul className="mt-6 space-y-3 text-sm text-ink-2">
                  {[
                    "Reads the pipeline’s Snowflake tables directly — no manual uploads",
                    "Missing signals and data-quality flags are preserved and shown",
                    "Secure REST API with role-based access",
                  ].map((t) => (
                    <li key={t} className="flex gap-2.5">
                      <Database className="mt-0.5 size-4 shrink-0 text-brand" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="overflow-hidden rounded-2xl border border-line bg-[#0f1412] shadow-xl">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                  <span className="font-mono text-xs text-white/60">
                    YIELD_FORECAST_DB.POD_VERTEX
                  </span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/70">
                    Snowflake
                  </span>
                </div>
                <ul className="divide-y divide-white/10 p-2 font-mono text-[12.5px] text-[#cfe9d8]">
                  {[
                    [
                      "FIELD_RISK_CONFIDENCE_SCORECARD_PB",
                      "weekly risk & confidence",
                    ],
                    ["FIELD_SEASON_CONTEXT", "farm, county, acreage, planting"],
                    ["CLEANED_PEST_SCOUTING_OBSERVATIONS", "scouting evidence"],
                    ["CLEANED_SATELLITE_NDVI_READINGS", "canopy health"],
                    ["CLEANED_WEEKLY_WEATHER", "weather by week"],
                    ["DISEASE_RISK_SCORES", "disease assessments"],
                    ["YIELD_FORECAST_RESULT", "yield outlook"],
                    ["CLEANED_INTERVENTION_ACTIONS", "decision history"],
                  ].map(([table, use]) => (
                    <li
                      key={table}
                      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3 py-2"
                    >
                      <span className="break-all">{table}</span>
                      <span className="font-sans text-[11px] text-white/55">
                        {use}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* CTA */}
          <section className="px-4 py-20 sm:px-6">
            <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-brand px-6 py-14 text-center sm:px-12">
              <div
                className="pointer-events-none absolute inset-0 opacity-30"
                aria-hidden
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 20% 0%, rgb(255 255 255 / 0.35), transparent 45%)",
                }}
              />
              <h2 className="relative text-3xl font-semibold tracking-tight text-white sm:text-4xl dark:text-[#07130c]">
                Bring clarity to your season
              </h2>
              <p className="relative mx-auto mt-4 max-w-xl text-base text-white/80 dark:text-[#07130c]/75">
                Create an account for your team and start working through your
                highest-risk fields today.
              </p>
              <div className="relative mt-8 flex flex-wrap justify-center gap-3">
                <Link
                  to="/register"
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-white px-5 text-sm font-medium text-brand-ink shadow-card hover:bg-white/90"
                >
                  Create account <ArrowRight className="size-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex h-11 items-center rounded-lg border border-white/40 px-5 text-sm font-medium text-white hover:bg-white/10 dark:border-[#07130c]/30 dark:text-[#07130c]"
                >
                  Sign in
                </Link>
              </div>
            </div>
          </section>
        </main>

        <footer className="border-t border-line bg-surface px-4 py-10 sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <LandingLogo />
            <nav
              className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-3"
              aria-label="Footer"
            >
              {NAV.map((n) => (
                <a key={n.href} href={n.href} className="hover:text-ink">
                  {n.label}
                </a>
              ))}
              <Link to="/login" className="hover:text-ink">
                Sign in
              </Link>
            </nav>
            <p className="text-xs text-ink-3">
              © {new Date().getFullYear()} AgriPulse
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
