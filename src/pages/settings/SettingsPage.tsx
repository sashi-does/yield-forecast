import { useQuery } from '@tanstack/react-query'
import { Bell, Gauge, KeyRound, LayoutDashboard, Monitor, Moon, Palette, Sun, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { authApi, fieldsApi, usersApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { FormField, Input, SegmentedControl, Select, Toggle } from '@/components/ui/Form'
import { IconTile, KeyValue, PageHeader } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'
import { usePreferences } from '@/context/PreferencesContext'
import { useToast } from '@/context/ToastContext'
import { ApiError, errorMessage } from '@/lib/api-client'
import { formatDateTime, formatScore } from '@/lib/format'
import { ROLE_LABEL } from '@/lib/labels'
import { EMAIL_RE, passwordProblem } from '@/lib/validation'
import type { UserPreferences } from '@/types/api'

function Section({ icon, title, description, children }: { icon: React.ComponentType<{ className?: string }>; title: string; description: string; children: ReactNode }) {
  return (
    <Card className="grid gap-6 p-5 md:grid-cols-[260px_1fr] md:p-6">
      <div className="flex gap-3">
        <IconTile icon={icon} tone="neutral" className="size-9" />
        <div>
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 text-[13px] text-ink-3">{description}</p>
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </Card>
  )
}

export function SettingsPage() {
  return (
    <div className="space-y-5">
      <PageHeader title="Settings" description="Manage your profile, security and display preferences." />
      <ProfileSection />
      <SecuritySection />
      <AppearanceSection />
      <NotificationSection />
      <RiskDisplaySection />
    </div>
  )
}

function ProfileSection() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(user?.full_name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({})
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    setName(user?.full_name ?? '')
    setEmail(user?.email ?? '')
  }, [user])
  if (!user) return null
  const dirty = name.trim() !== user.full_name || email.trim().toLowerCase() !== user.email

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const next = {
      name: name.trim().length < 2 ? 'Enter your full name' : undefined,
      email: !EMAIL_RE.test(email.trim()) ? 'Enter a valid email address' : undefined,
    }
    setErrors(next)
    if (next.name || next.email) return
    setSaving(true)
    try {
      setUser(await usersApi.updateMe({ full_name: name.trim(), email: email.trim() }))
      toast.success('Profile updated')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'email_taken') setErrors({ email: err.message })
      else toast.error('Could not update profile', errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section icon={UserRound} title="Profile" description="Your name and contact email.">
      <form onSubmit={save} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Full name" htmlFor="p-name" error={errors.name}>
            <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} invalid={!!errors.name} />
          </FormField>
          <FormField label="Email" htmlFor="p-email" error={errors.email}>
            <Input id="p-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!errors.email} />
          </FormField>
        </div>
        <FormField label="Role" hint="Roles are managed by an administrator.">
          <div>
            <Badge tone="brand">{ROLE_LABEL[user.role]}</Badge>
          </div>
        </FormField>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={!dirty} loading={saving}>
            Save profile
          </Button>
        </div>
      </form>
    </Section>
  )
}

function SecuritySection() {
  const { user, session, applyToken } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm_password: '' })
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({})
  const [saving, setSaving] = useState(false)
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next = {
      current_password: !form.current_password ? 'Enter your current password' : undefined,
      new_password: passwordProblem(form.new_password) ?? undefined,
      confirm_password: form.confirm_password !== form.new_password ? 'Passwords do not match' : undefined,
    }
    setErrors(next)
    if (Object.values(next).some(Boolean)) return
    setSaving(true)
    try {
      applyToken(await authApi.changePassword(form))
      setForm({ current_password: '', new_password: '', confirm_password: '' })
      toast.success('Password changed', 'Other sessions have been signed out.')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'invalid_password') setErrors({ current_password: err.message })
      else toast.error('Could not change password', errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section icon={KeyRound} title="Security" description="Change your password and review your current session.">
      <div className="space-y-6">
        <KeyValue
          columns={3}
          items={[
            { label: 'Session started', value: formatDateTime(session?.issued_at) },
            { label: 'Session expires', value: formatDateTime(session?.expires_at) },
            { label: 'Last sign-in', value: formatDateTime(user?.last_login_at) },
          ]}
        />
        <form onSubmit={submit} className="space-y-4 border-t border-line pt-5" noValidate>
          <p className="text-sm font-medium text-ink">Change password</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Current password" htmlFor="cur-pw" error={errors.current_password}>
              <Input id="cur-pw" type="password" autoComplete="current-password" value={form.current_password} onChange={(e) => set('current_password', e.target.value)} invalid={!!errors.current_password} />
            </FormField>
            <FormField label="New password" htmlFor="new-pw" error={errors.new_password}>
              <Input id="new-pw" type="password" autoComplete="new-password" value={form.new_password} onChange={(e) => set('new_password', e.target.value)} invalid={!!errors.new_password} />
            </FormField>
            <FormField label="Confirm new password" htmlFor="conf-pw" error={errors.confirm_password}>
              <Input id="conf-pw" type="password" autoComplete="new-password" value={form.confirm_password} onChange={(e) => set('confirm_password', e.target.value)} invalid={!!errors.confirm_password} />
            </FormField>
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              Update password
            </Button>
          </div>
        </form>
      </div>
    </Section>
  )
}

/** Persists a single preference immediately with toast feedback. */
function usePreferenceSetter() {
  const { update } = usePreferences()
  const toast = useToast()
  return (patch: Partial<UserPreferences>) =>
    update(patch).then(
      () => toast.success('Preference saved'),
      (err) => toast.error('Could not save preference', errorMessage(err)),
    )
}

function AppearanceSection() {
  const { prefs } = usePreferences()
  const save = usePreferenceSetter()
  return (
    <Section icon={Palette} title="Appearance" description="Choose how AgriPulse looks on this account.">
      <SegmentedControl
        value={prefs.theme}
        onChange={(theme) => save({ theme })}
        options={[
          { value: 'light', label: 'Light', icon: Sun },
          { value: 'dark', label: 'Dark', icon: Moon },
          { value: 'system', label: 'System', icon: Monitor },
        ]}
      />
    </Section>
  )
}

function NotificationSection() {
  const { prefs } = usePreferences()
  const save = usePreferenceSetter()
  return (
    <Section icon={Bell} title="Notifications" description="Choose which events notify you.">
      <div className="divide-y divide-line">
        <Toggle label="High & increasing risk alerts" description="Show risk alerts in the notification menu." checked={prefs.notify_high_risk} onChange={(v) => save({ notify_high_risk: v })} />
        <Toggle label="Review requests" description="When an investigation is sent for agronomist review." checked={prefs.notify_review_requests} onChange={(v) => save({ notify_review_requests: v })} />
        <Toggle label="Decisions" description="When a decision is recorded on a field you investigated." checked={prefs.notify_decisions} onChange={(v) => save({ notify_decisions: v })} />
        <Toggle label="Daily email digest" description="A morning summary of new alerts and pending reviews." checked={prefs.notify_email_digest} onChange={(v) => save({ notify_email_digest: v })} />
      </div>
    </Section>
  )
}

function RiskDisplaySection() {
  const { prefs } = usePreferences()
  const save = usePreferenceSetter()
  const filters = useQuery({ queryKey: qk.fieldFilters, queryFn: fieldsApi.filters, staleTime: 5 * 60_000 })
  return (
    <>
      <Section icon={Gauge} title="Risk display" description="How pipeline risk values are presented. Values themselves are never recalculated.">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-ink">Score format</p>
              <p className="text-[13px] text-ink-3">
                A score of 0.78 displays as <span className="tabular font-medium text-ink-2">{formatScore(0.78, prefs.risk_score_format)}</span>
              </p>
            </div>
            <SegmentedControl
              value={prefs.risk_score_format}
              onChange={(risk_score_format) => save({ risk_score_format })}
              options={[
                { value: 'percent', label: '0–100' },
                { value: 'decimal', label: '0.00–1.00' },
              ]}
            />
          </div>
          <div className="divide-y divide-line border-t border-line">
            <Toggle label="Colour-code risk levels" description="Use red / amber / green for High / Medium / Low." checked={prefs.show_risk_colors} onChange={(v) => save({ show_risk_colors: v })} />
            <Toggle label="Compact tables" description="Reduce row height in data tables." checked={prefs.compact_tables} onChange={(v) => save({ compact_tables: v })} />
          </div>
        </div>
      </Section>
      <Section icon={LayoutDashboard} title="Dashboard" description="Defaults for your dashboard.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Default season" htmlFor="d-season">
            <Select
              id="d-season"
              value={prefs.dashboard_default_season ? String(prefs.dashboard_default_season) : ''}
              onChange={(e) => save({ dashboard_default_season: e.target.value ? Number(e.target.value) : null })}
              placeholder="Latest season"
              options={(filters.data?.seasons ?? []).map((y) => ({ value: String(y), label: String(y) }))}
            />
          </FormField>
          <FormField label="Priority fields shown" htmlFor="d-count">
            <Select
              id="d-count"
              value={String(prefs.dashboard_priority_count)}
              onChange={(e) => save({ dashboard_priority_count: Number(e.target.value) })}
              options={[5, 6, 8, 10, 15].map((n) => ({ value: String(n), label: `${n} fields` }))}
            />
          </FormField>
        </div>
      </Section>
    </>
  )
}
