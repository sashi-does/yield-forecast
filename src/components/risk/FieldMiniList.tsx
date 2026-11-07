import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { EmptyState } from '@/components/ui/States'
import type { FieldListItem } from '@/types/api'
import { RiskBadge } from './RiskBadges'

/** Compact list of fields used on dashboard cards. */
export function FieldMiniList({
  fields,
  meta,
  empty = 'Nothing to show',
}: {
  fields: FieldListItem[]
  meta: (f: FieldListItem) => ReactNode
  empty?: string
}) {
  const navigate = useNavigate()
  if (!fields.length) return <EmptyState title={empty} className="py-8" />
  return (
    <ul className="-mx-2">
      {fields.map((f) => (
        <li key={f.id}>
          <button
            onClick={() => navigate(`/fields/${f.field_code}?season=${f.season_year}`)}
            className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-2"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">
                {f.field_code} <span className="font-normal text-ink-3">— {f.crop_type}</span>
              </p>
              <div className="mt-0.5 truncate text-xs text-ink-3">{meta(f)}</div>
            </div>
            <RiskBadge level={f.risk?.risk_level} />
          </button>
        </li>
      ))}
    </ul>
  )
}
