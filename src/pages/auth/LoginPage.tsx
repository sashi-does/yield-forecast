import {
  AlertCircle,
  ClipboardCheck,
  Lock,
  Mail,
  ShieldCheck,
  Tractor,
  type LucideIcon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/Button";
import { FormField, Input, PasswordInput } from "@/components/ui/Form";
import { useAuth } from "@/context/AuthContext";
import { ApiError, errorMessage } from "@/lib/api-client";
import { ROLE_LABEL } from "@/lib/labels";
import { EMAIL_RE, hasErrors, type Errors } from "@/lib/validation";
import type { UserRole } from "@/types/api";
import { AuthLayout } from "./AuthLayout";

/** Demo accounts shown on every login page (backend creates them on first use). */
const DEMO_PASSWORD = "Demo@2026";
const DEMO_ACCOUNTS: {
  role: UserRole;
  email: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    role: "admin",
    email: "demo.admin@agripulse.dev",
    description: "Users, Snowflake sync, everything",
    icon: ShieldCheck,
  },
  {
    role: "agronomist",
    email: "demo.agronomist@agripulse.dev",
    description: "Review and decide on investigations",
    icon: ClipboardCheck,
  },
  {
    role: "field_manager",
    email: "demo.manager@agripulse.dev",
    description: "Monitor fields, alerts, investigate",
    icon: Tractor,
  },
];

export function LoginPage() {
  const { login, demoLogin, endReason } = useAuth();
  const [demoRole, setDemoRole] = useState<UserRole | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors<"email" | "password">>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const goNext = () => {
    const from = (location.state as { from?: string } | null)?.from;
    navigate(from && from !== "/login" ? from : "/", { replace: true });
  };

  const signInAsDemo = async (role: UserRole) => {
    setFormError(null);
    setDemoRole(role);
    try {
      await demoLogin(role);
      goNext();
    } catch (err) {
      setFormError(errorMessage(err, "Unable to sign in"));
    } finally {
      setDemoRole(null);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Errors<"email" | "password"> = {
      email: !email.trim()
        ? "Email is required"
        : !EMAIL_RE.test(email.trim())
          ? "Enter a valid email address"
          : undefined,
      password: !password ? "Password is required" : undefined,
    };
    setErrors(next);
    setFormError(null);
    if (hasErrors(next)) return;
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      goNext();
    } catch (err) {
      // Point at the field that is actually wrong instead of a generic banner.
      if (err instanceof ApiError && err.code === "account_not_found")
        setErrors({ email: err.message });
      else if (err instanceof ApiError && err.code === "wrong_password")
        setErrors({ password: err.message });
      else setFormError(errorMessage(err, "Unable to sign in"));
    } finally {
      setSubmitting(false);
    }
  };

  const banner = formError ?? endReason;

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to monitor field risk across your season."
      footer={
        <>
          Don't have an account?{" "}
          <Link
            to="/register"
            className="font-medium text-brand-ink hover:underline"
          >
            Create one
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {banner && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-high/30 bg-high-soft px-3 py-2.5 text-sm text-high-ink"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {banner}
          </div>
        )}
        <FormField label="Email" htmlFor="email" error={errors.email}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            leading={<Mail className="size-4" />}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((x) => ({ ...x, email: undefined }));
            }}
            invalid={!!errors.email}
            placeholder="you@farm.com"
          />
        </FormField>
        <FormField label="Password" htmlFor="password" error={errors.password}>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            leading={<Lock className="size-4" />}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password)
                setErrors((x) => ({ ...x, password: undefined }));
            }}
            invalid={!!errors.password}
            placeholder="••••••••"
          />
        </FormField>
        <Button
          type="submit"
          variant="primary"
          className="w-full justify-center"
          loading={submitting}
        >
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <div className="mt-6">
        <div className="flex items-center gap-3 text-xs text-ink-3">
          <span className="h-px flex-1 bg-line" />
          Or try a demo account
          <span className="h-px flex-1 bg-line" />
        </div>
        <div className="mt-3 grid gap-2">
          {DEMO_ACCOUNTS.map((a) => {
            const Icon = a.icon;
            const busy = demoRole === a.role;
            return (
              <button
                key={a.role}
                type="button"
                disabled={demoRole !== null || submitting}
                onClick={() => signInAsDemo(a.role)}
                className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-left transition-colors hover:border-brand hover:bg-brand-soft disabled:opacity-60"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink">
                    {busy ? "Signing in…" : ROLE_LABEL[a.role]}
                  </span>
                  <span className="block truncate text-xs text-ink-3">
                    {a.description}
                  </span>
                  <span className="mt-0.5 block truncate font-mono text-[11px] text-ink-3">
                    {a.email}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-center text-xs text-ink-3">
          Demo password:{" "}
          <span className="font-mono text-ink-2">{DEMO_PASSWORD}</span>
        </p>
      </div>
    </AuthLayout>
  );
}
