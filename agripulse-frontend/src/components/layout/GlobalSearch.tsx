import { useQuery } from '@tanstack/react-query'
import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { fieldsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { RiskBadge } from '@/components/risk/RiskBadges'
import { Spinner } from '@/components/ui/States'
import { useDebounce } from '@/hooks/useDebounce'
import { cn } from '@/lib/cn'

/** Field search across code / name / region with V1.0.3 dark + emerald ring styling. */
export function GlobalSearch() {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const q = useDebounce(text.trim(), 200)
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)

  const query = { search: q, page_size: 6, sort_by: 'risk' as const }
  const results = useQuery({
    queryKey: qk.fields(query),
    queryFn: () => fieldsApi.list(query),
    enabled: q.length >= 1,
    staleTime: 30_000,
  })
  const items = results.data?.items ?? []

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]')
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        input.current?.focus()
        setOpen(true)
      }
    }
    const onDown = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [])

  useEffect(() => {
    setActive(0)
  }, [q])

  const go = (code: string) => {
    setOpen(false)
    setText('')
    input.current?.blur()
    navigate(`/fields/${code}`)
  }

  return (
    <div ref={box} className="relative w-full max-w-sm sm:max-w-md">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
      <input
        ref={input}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, items.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter' && items[active]) {
            go(items[active]!.field_code)
          } else if (e.key === 'Escape') {
            setOpen(false)
            input.current?.blur()
          }
        }}
        placeholder="Search fields, crops, regions..."
        aria-label="Search fields"
        role="combobox"
        aria-expanded={open && q.length > 0}
        className="h-8.5 w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100/90 dark:bg-black/40 pr-14 pl-8.5 text-xs text-slate-800 dark:text-white placeholder:text-slate-400 transition-all focus:border-emerald-500 focus:bg-white dark:focus:bg-black/60 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
      />
      {text ? (
        <button
          onClick={() => {
            setText('')
            input.current?.focus()
          }}
          className="absolute top-1/2 right-2.5 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
        >
          <X className="size-3.5" />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-slate-200 dark:border-white/15 bg-white/90 dark:bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 sm:block">
          ⌘K
        </kbd>
      )}

      {open && q.length > 0 && (
        <div
          className="animate-pop-in absolute top-full right-0 left-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-white/15 bg-[#0a1e17] text-white shadow-2xl"
          role="listbox"
        >
          {results.isLoading ? (
            <div className="flex justify-center p-4">
              <Spinner className="size-4" />
            </div>
          ) : items.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-400">No parcels match “{q}”</p>
          ) : (
            <ul className="p-1.5 space-y-0.5">
              {items.map((f, i) => (
                <li key={f.id}>
                  <button
                    role="option"
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(f.field_code)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                      i === active ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white">
                        {f.field_code} <span className="font-normal text-emerald-400">— {f.crop_type}</span>
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {f.name ?? f.region} · {f.season_year} Season
                      </p>
                    </div>
                    <RiskBadge level={f.risk?.risk_level} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
