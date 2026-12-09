import { Search, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useDebounce } from '@/hooks/useDebounce'
import { cn } from '@/lib/cn'
import { Button } from './Button'
import { Input, Select, type SelectOption } from './Form'


export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}) {
  const [text, setText] = useState(value)
  const debounced = useDebounce(text, 300)
  useEffect(() => {
    setText(value)
  }, [value])
  useEffect(() => {
    if (debounced !== value) onChange(debounced)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])
  return (
    <div className={cn('w-full sm:w-52 lg:w-56', className)}>
      <Input
        leading={<Search className="size-3.5" />}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="text-xs"
      />
    </div>
  )
}

export function FilterSelect({
  value,
  onChange,
  options,
  placeholder,
  className,
  label,
}: {
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  placeholder: string
  className?: string
  label?: string
}) {
  return (
    <Select
      aria-label={label ?? placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      options={options}
      placeholder={placeholder}
      className={cn('w-full sm:w-auto sm:min-w-[115px]', className)}
    />
  )
}


export function FilterBar({ children, activeCount, onReset }: { children: ReactNode; activeCount?: number; onReset?: () => void }) {
  return (
    <div className="flex flex-col flex-wrap gap-2 sm:flex-row sm:items-center">
      {children}
      {!!activeCount && onReset && (
        <Button variant="ghost" size="sm" icon={X} onClick={onReset}>
          Clear {activeCount > 1 ? `(${activeCount})` : ''}
        </Button>
      )}
    </div>
  )
}

import { DatePicker } from './DatePicker'

export function DateInput({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  label: string
  placeholder?: string
}) {
  return (
    <DatePicker
      value={value}
      onChange={onChange}
      label={label}
      placeholder={placeholder ?? label}
      className="w-full sm:w-[160px]"
    />
  )
}


