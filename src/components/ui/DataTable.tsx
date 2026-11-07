import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { usePreferences } from '@/context/PreferencesContext'
import { cn } from '@/lib/cn'
import type { SortDir } from '@/types/api'
import { EmptyState, ErrorState, Skeleton } from './States'

export interface Column<T> {
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  sortKey?: string
  align?: 'left' | 'right' | 'center'
  className?: string
  /** Hide below this breakpoint to keep tables readable on small screens. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl'
  /** Cells don't wrap by default; opt in for free-text columns. */
  wrap?: boolean
}

const HIDE = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' }

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  loading,
  error,
  onRetry,
  sort,
  onSort,
  empty,
  skeletonRows = 8,
  rowClassName,
}: {
  columns: Column<T>[]
  rows: T[] | undefined
  rowKey: (row: T) => string | number
  onRowClick?: (row: T) => void
  loading?: boolean
  error?: unknown
  onRetry?: () => void
  sort?: { by: string; dir: SortDir }
  onSort?: (by: string, dir: SortDir) => void
  empty?: ReactNode
  skeletonRows?: number
  rowClassName?: (row: T) => string | undefined
}) {
  const { prefs } = usePreferences()
  const pad = prefs.compact_tables ? 'py-2' : 'py-3'

  if (error) return <ErrorState error={error} onRetry={onRetry} />

  return (
    <div className="scrollbar-thin relative overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line bg-surface-2">
            {columns.map((c) => {
              const active = sort && c.sortKey && sort.by === c.sortKey
              const SortIcon = active ? (sort!.dir === 'asc' ? ArrowUp : ArrowDown) : ChevronsUpDown
              return (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    'px-4 py-2.5 text-xs font-medium whitespace-nowrap text-ink-3 first:pl-5 last:pr-5',
                    c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left',
                    c.hideBelow && HIDE[c.hideBelow],
                    c.className,
                  )}
                  aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  {c.sortKey && onSort ? (
                    <button
                      className={cn('inline-flex items-center gap-1 hover:text-ink', active && 'text-ink')}
                      onClick={() => onSort(c.sortKey!, active && sort!.dir === 'desc' ? 'asc' : 'desc')}
                    >
                      {c.header}
                      <SortIcon className="size-3.5" />
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {loading && !rows
            ? Array.from({ length: skeletonRows }).map((_, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  {columns.map((c) => (
                    <td key={c.key} className={cn('px-4 first:pl-5 last:pr-5', pad, c.hideBelow && HIDE[c.hideBelow])}>
                      <Skeleton className="h-4 w-full max-w-[120px]" />
                    </td>
                  ))}
                </tr>
              ))
            : rows?.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    'border-b border-line transition-colors last:border-0',
                    onRowClick && 'cursor-pointer hover:bg-surface-2',
                    loading && 'opacity-60',
                    rowClassName?.(row),
                  )}
                >
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={cn(
                        'px-4 align-middle first:pl-5 last:pr-5',
                        pad,
                        !c.wrap && 'whitespace-nowrap',
                        c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left',
                        c.hideBelow && HIDE[c.hideBelow],
                        c.className,
                      )}
                    >
                      {c.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
      {!loading && rows && rows.length === 0 && (empty ?? <EmptyState title="No results" description="Try adjusting your filters." />)}
    </div>
  )
}
