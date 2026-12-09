import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/cn'

const DAYS_OF_WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

export interface DatePickerProps {
  value: string // 'YYYY-MM-DD'
  onChange: (value: string) => void
  label?: string
  placeholder?: string
  className?: string
  disabled?: boolean
}

type CalendarViewMode = 'days' | 'months' | 'years'

export function DatePicker({
  value,
  onChange,
  label,
  placeholder = 'Select date…',
  className,
  disabled,
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const [viewMode, setViewMode] = useState<CalendarViewMode>('days')
  const containerRef = useRef<HTMLDivElement>(null)

  // Parse initial view date
  const parsed = value ? new Date(value + 'T00:00:00') : new Date()
  const [viewYear, setViewYear] = useState(parsed.getFullYear())
  const [viewMonth, setViewMonth] = useState(parsed.getMonth())
  const [yearRangeStart, setYearRangeStart] = useState(Math.floor(parsed.getFullYear() / 12) * 12)

  useEffect(() => {
    if (value) {
      const d = new Date(value + 'T00:00:00')
      if (!isNaN(d.getTime())) {
        setViewYear(d.getFullYear())
        setViewMonth(d.getMonth())
        setYearRangeStart(Math.floor(d.getFullYear() / 12) * 12)
      }
    }
  }, [value])

  useEffect(() => {
    if (!open) {
      setViewMode('days')
      return
    }
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (viewMode === 'days') {
      if (viewMonth === 0) {
        setViewMonth(11)
        setViewYear((y) => y - 1)
      } else {
        setViewMonth((m) => m - 1)
      }
    } else if (viewMode === 'years') {
      setYearRangeStart((y) => y - 12)
    } else if (viewMode === 'months') {
      setViewYear((y) => y - 1)
    }
  }

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (viewMode === 'days') {
      if (viewMonth === 11) {
        setViewMonth(0)
        setViewYear((y) => y + 1)
      } else {
        setViewMonth((m) => m + 1)
      }
    } else if (viewMode === 'years') {
      setYearRangeStart((y) => y + 12)
    } else if (viewMode === 'months') {
      setViewYear((y) => y + 1)
    }
  }

  const handleSelectDay = (day: number) => {
    const formattedMonth = String(viewMonth + 1).padStart(2, '0')
    const formattedDay = String(day).padStart(2, '0')
    onChange(`${viewYear}-${formattedMonth}-${formattedDay}`)
    setOpen(false)
  }

  const handleSelectMonth = (monthIndex: number) => {
    setViewMonth(monthIndex)
    setViewMode('days')
  }

  const handleSelectYear = (year: number) => {
    setViewYear(year)
    setViewMode('months')
  }

  const handleToday = (e: React.MouseEvent) => {
    e.stopPropagation()
    const now = new Date()
    const formattedMonth = String(now.getMonth() + 1).padStart(2, '0')
    const formattedDay = String(now.getDate()).padStart(2, '0')
    onChange(`${now.getFullYear()}-${formattedMonth}-${formattedDay}`)
    setOpen(false)
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    onChange('')
    setOpen(false)
  }

  // Calculate calendar days
  const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate()

  const todayStr = new Date().toISOString().split('T')[0]

  // Formatted display text
  let displayText = placeholder
  if (value) {
    const d = new Date(value + 'T00:00:00')
    if (!isNaN(d.getTime())) {
      displayText = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    }
  }

  return (
    <div ref={containerRef} className={cn('relative inline-block text-left', className)}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        aria-label={label ?? displayText}
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-[13px] font-medium shadow-card transition-all duration-150',
          'hover:border-line-strong hover:bg-surface-2',
          'focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none',
          open && 'border-brand ring-2 ring-[var(--ring)] bg-surface-2',
          disabled && 'cursor-not-allowed opacity-50',
        )}
      >
        <div className="flex items-center gap-2 truncate">
          <CalendarIcon className="size-3.5 shrink-0 text-ink-3" />
          <span className={cn('truncate', value ? 'text-ink font-medium' : 'text-ink-3 font-normal')}>
            {displayText}
          </span>
        </div>
        {value && !disabled && (
          <span
            role="button"
            tabIndex={0}
            onClick={handleClear}
            className="rounded p-0.5 text-ink-3 hover:bg-surface-3 hover:text-ink"
            title="Clear date"
          >
            <X className="size-3" />
          </span>
        )}
      </button>

      {/* Floating Themed Calendar Popover */}
      {open && (
        <div className="animate-pop-in absolute top-full left-0 z-50 mt-1.5 w-72 rounded-xl border border-line bg-surface p-3.5 shadow-xl">
          {/* Header Navigation with Clickable Month/Year Selector */}
          <div className="flex items-center justify-between mb-3 border-b border-line pb-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode(viewMode === 'months' ? 'days' : 'months')}
                className={cn(
                  'flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold transition-colors',
                  viewMode === 'months'
                    ? 'bg-brand-soft text-brand-ink'
                    : 'text-ink hover:bg-surface-3',
                )}
              >
                <span>{MONTH_NAMES[viewMonth]}</span>
                <ChevronDown className="size-3 text-ink-3" />
              </button>

              <button
                type="button"
                onClick={() => setViewMode(viewMode === 'years' ? 'days' : 'years')}
                className={cn(
                  'flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold transition-colors',
                  viewMode === 'years'
                    ? 'bg-brand-soft text-brand-ink'
                    : 'text-ink hover:bg-surface-3',
                )}
              >
                <span>{viewMode === 'years' ? `${yearRangeStart} – ${yearRangeStart + 11}` : viewYear}</span>
                <ChevronDown className="size-3 text-ink-3" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrev}
                className="rounded-lg p-1 text-ink-3 hover:bg-surface-3 hover:text-ink transition-colors"
                title="Previous"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="rounded-lg p-1 text-ink-3 hover:bg-surface-3 hover:text-ink transition-colors"
                title="Next"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>

          {/* VIEW 1: MONTH QUICK SELECTOR GRID */}
          {viewMode === 'months' && (
            <div className="grid grid-cols-3 gap-2 py-1">
              {SHORT_MONTHS.map((m, idx) => {
                const isSelected = viewMonth === idx
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSelectMonth(idx)}
                    className={cn(
                      'rounded-lg py-2 text-xs font-medium transition-colors',
                      isSelected
                        ? 'bg-brand text-white font-bold shadow-sm'
                        : 'text-ink hover:bg-surface-3',
                    )}
                  >
                    {m}
                  </button>
                )
              })}
            </div>
          )}

          {/* VIEW 2: YEAR QUICK SELECTOR GRID (12-year window) */}
          {viewMode === 'years' && (
            <div className="grid grid-cols-3 gap-2 py-1">
              {Array.from({ length: 12 }).map((_, idx) => {
                const y = yearRangeStart + idx
                const isSelected = viewYear === y
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => handleSelectYear(y)}
                    className={cn(
                      'rounded-lg py-2 text-xs font-medium transition-colors',
                      isSelected
                        ? 'bg-brand text-white font-bold shadow-sm'
                        : 'text-ink hover:bg-surface-3',
                    )}
                  >
                    {y}
                  </button>
                )
              })}
            </div>
          )}

          {/* VIEW 3: STANDARD DAYS GRID */}
          {viewMode === 'days' && (
            <>
              {/* Days of Week Header */}
              <div className="grid grid-cols-7 text-center mb-1">
                {DAYS_OF_WEEK.map((d) => (
                  <span key={d} className="text-[11px] font-semibold text-ink-3">
                    {d}
                  </span>
                ))}
              </div>

              {/* Calendar Days */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {Array.from({ length: firstDayIndex }).map((_, i) => {
                  const dayNum = daysInPrevMonth - firstDayIndex + i + 1
                  return (
                    <span
                      key={`prev-${i}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-xs text-ink-3/40"
                    >
                      {dayNum}
                    </span>
                  )
                })}

                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const dayNum = i + 1
                  const dayDateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`
                  const isSelected = value === dayDateStr
                  const isToday = todayStr === dayDateStr

                  return (
                    <button
                      key={dayNum}
                      type="button"
                      onClick={() => handleSelectDay(dayNum)}
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-lg text-xs font-medium transition-colors',
                        isSelected
                          ? 'bg-brand text-white font-bold shadow-sm'
                          : isToday
                            ? 'border border-brand text-brand font-semibold hover:bg-brand-soft'
                            : 'text-ink hover:bg-surface-3',
                      )}
                    >
                      {dayNum}
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {/* Bottom Actions */}
          <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-xs">
            <button
              type="button"
              onClick={handleClear}
              className="text-xs font-medium text-ink-3 hover:text-ink transition-colors"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="text-xs font-semibold text-brand hover:text-brand-hover transition-colors"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
