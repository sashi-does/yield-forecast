import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { FormField, Input, Select, Textarea } from '@/components/ui/Form'
import { Modal } from '@/components/ui/Modal'
import { options, PRIORITY_LABEL } from '@/lib/labels'
import type { Investigation, InvestigationCreatePayload, Priority } from '@/types/api'

export interface InvestigationFormValues {
  reason: string
  observation: string
  findings: string
  recommended_action: string
  priority: Priority
  notes: string
}

/** Create/edit form. `initial` switches it into edit mode. */
export function InvestigationForm({
  open,
  onClose,
  onSubmit,
  submitting,
  fieldCode,
  initial,
  defaults,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (values: InvestigationFormValues) => void
  submitting?: boolean
  fieldCode: string
  initial?: Investigation
  defaults?: Partial<InvestigationCreatePayload>
}) {
  const blank: InvestigationFormValues = {
    reason: defaults?.reason ?? '',
    observation: '',
    findings: '',
    recommended_action: defaults?.recommended_action ?? '',
    priority: defaults?.priority ?? 'medium',
    notes: '',
  }
  const [v, setV] = useState<InvestigationFormValues>(blank)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setV(
      initial
        ? {
            reason: initial.reason,
            observation: '',
            findings: initial.findings ?? '',
            recommended_action: initial.recommended_action ?? '',
            priority: initial.priority,
            notes: initial.notes ?? '',
          }
        : blank,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial])

  const set = <K extends keyof InvestigationFormValues>(k: K, val: InvestigationFormValues[K]) => setV((p) => ({ ...p, [k]: val }))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (v.reason.trim().length < 3) return setError('Describe why this field is being investigated')
    onSubmit(v)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={initial ? `Edit investigation #${initial.id}` : 'Create investigation'}
      description={`Field ${fieldCode}`}
      footer={
        <>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="investigation-form" loading={submitting}>
            {initial ? 'Save changes' : 'Create investigation'}
          </Button>
        </>
      }
    >
      <form id="investigation-form" onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <FormField label="Investigation reason" htmlFor="inv-reason" required error={error}>
            <Input id="inv-reason" value={v.reason} onChange={(e) => set('reason', e.target.value)} invalid={!!error} maxLength={500} />
          </FormField>
          <FormField label="Priority" htmlFor="inv-priority">
            <Select id="inv-priority" value={v.priority} onChange={(e) => set('priority', e.target.value as Priority)} options={options(PRIORITY_LABEL)} />
          </FormField>
        </div>
        {!initial && (
          <FormField label="Initial observation" htmlFor="inv-obs" hint="What was seen in the field or in the data.">
            <Textarea id="inv-obs" value={v.observation} onChange={(e) => set('observation', e.target.value)} />
          </FormField>
        )}
        <FormField label="Findings" htmlFor="inv-findings">
          <Textarea id="inv-findings" value={v.findings} onChange={(e) => set('findings', e.target.value)} />
        </FormField>
        <FormField label="Recommended action" htmlFor="inv-action" hint="Required before sending to agronomist review.">
          <Textarea id="inv-action" rows={2} value={v.recommended_action} onChange={(e) => set('recommended_action', e.target.value)} />
        </FormField>
        <FormField label="Notes" htmlFor="inv-notes">
          <Textarea id="inv-notes" rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} />
        </FormField>
      </form>
    </Modal>
  )
}

export function TextPromptModal({
  open,
  onClose,
  onSubmit,
  title,
  description,
  label,
  placeholder,
  submitLabel,
  submitting,
  required = true,
  tone = 'primary',
}: {
  open: boolean
  onClose: () => void
  onSubmit: (text: string) => void
  title: string
  description?: string
  label: string
  placeholder?: string
  submitLabel: string
  submitting?: boolean
  required?: boolean
  tone?: 'primary' | 'danger'
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open) {
      setText('')
      setError(null)
    }
  }, [open])
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant={tone}
            loading={submitting}
            onClick={() => {
              if (required && text.trim().length < 2) return setError('This field is required')
              onSubmit(text.trim())
            }}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      <FormField label={label} error={error} required={required} htmlFor="prompt-text">
        <Textarea id="prompt-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} invalid={!!error} />
      </FormField>
    </Modal>
  )
}
