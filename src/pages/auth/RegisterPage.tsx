import { AlertCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { FormField, Input, PasswordInput, Select } from '@/components/ui/Form'
import { useAuth } from '@/context/AuthContext'
import { ApiError, errorMessage } from '@/lib/api-client'
import { options, ROLE_LABEL } from '@/lib/labels'
import { EMAIL_RE, hasErrors, passwordProblem, type Errors } from '@/lib/validation'
import type { RegisterPayload, UserRole } from '@/types/api'
import { AuthLayout } from './AuthLayout'

type Key = keyof RegisterPayload

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState<RegisterPayload>({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
    role: 'field_manager',
  })
  const [errors, setErrors] = useState<Errors<Key>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const set = <K extends Key>(key: K, value: RegisterPayload[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const next: Errors<Key> = {
      full_name: form.full_name.trim().length < 2 ? 'Enter your full name' : undefined,
      email: !EMAIL_RE.test(form.email.trim()) ? 'Enter a valid email address' : undefined,
      password: passwordProblem(form.password) ?? undefined,
      confirm_password: form.confirm_password !== form.password ? 'Passwords do not match' : undefined,
      role: !form.role ? 'Select a role' : undefined,
    }
    setErrors(next)
    setFormError(null)
    if (hasErrors(next)) return
    setSubmitting(true)
    try {
      await register({ ...form, full_name: form.full_name.trim(), email: form.email.trim() })
      navigate('/', { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length) {
        const fe: Errors<Key> = {}
        for (const f of err.fieldErrors) if (f.field in form) fe[f.field as Key] = f.message
        setErrors(fe)
      }
      setFormError(errorMessage(err, 'Unable to create account'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join your team's field intelligence workspace."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-brand-ink hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-high/30 bg-high-soft px-3 py-2.5 text-sm text-high-ink">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {formError}
          </div>
        )}
        <FormField label="Full name" htmlFor="full_name" error={errors.full_name}>
          <Input id="full_name" autoComplete="name" autoFocus value={form.full_name} onChange={(e) => set('full_name', e.target.value)} invalid={!!errors.full_name} />
        </FormField>
        <FormField label="Email" htmlFor="reg-email" error={errors.email}>
          <Input id="reg-email" type="email" autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} invalid={!!errors.email} />
        </FormField>
        <FormField label="Role" htmlFor="role" error={errors.role} hint="Admin access is granted by an existing administrator.">
          <Select id="role" value={form.role} onChange={(e) => set('role', e.target.value as UserRole)} options={options(ROLE_LABEL)} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Password" htmlFor="reg-password" error={errors.password}>
            <PasswordInput id="reg-password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} invalid={!!errors.password} />
          </FormField>
          <FormField label="Confirm password" htmlFor="confirm" error={errors.confirm_password}>
            <PasswordInput id="confirm" autoComplete="new-password" value={form.confirm_password} onChange={(e) => set('confirm_password', e.target.value)} invalid={!!errors.confirm_password} />
          </FormField>
        </div>
        <p className="text-xs text-ink-3">At least 8 characters with letters and numbers.</p>
        <Button type="submit" variant="primary" className="w-full justify-center" loading={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  )
}
