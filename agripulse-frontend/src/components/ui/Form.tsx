import { ChevronDown, Eye, EyeOff } from "lucide-react";
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/cn";

const control =
  "w-full rounded-lg border border-line bg-surface text-sm text-ink placeholder:text-ink-3 transition-colors hover:border-line-strong focus:border-brand focus:ring-2 focus:ring-[var(--ring)] focus:outline-none disabled:opacity-60";

export function FormField({
  label,
  error,
  hint,
  children,
  htmlFor,
  required,
  className,
}: {
  label?: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
  htmlFor?: string;
  required?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-[13px] font-medium text-ink-2"
        >
          {label}
          {required && <span className="ml-0.5 text-high">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-xs text-high-ink" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-ink-3">{hint}</p>
      )}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean;
  leading?: ReactNode;
};

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, leading, ...rest },
  ref,
) {
  if (leading) {
    return (
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3">
          {leading}
        </span>
        <input
          ref={ref}
          className={cn(
            control,
            "h-9 pr-3 pl-9",
            invalid && "border-high",
            className,
          )}
          aria-invalid={invalid || undefined}
          {...rest}
        />
      </div>
    );
  }
  return (
    <input
      ref={ref}
      className={cn(control, "h-9 px-3", invalid && "border-high", className)}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
});

/** Password field with a show/hide toggle, so autofilled values can be checked before submitting. */
export function PasswordInput({
  className,
  invalid,
  leading,
  ...rest
}: Omit<InputProps, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      {leading && (
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3">
          {leading}
        </span>
      )}
      <input
        type={visible ? "text" : "password"}
        className={cn(
          control,
          "h-9 pr-10",
          leading ? "pl-9" : "pl-3",
          invalid && "border-high",
          className,
        )}
        aria-invalid={invalid || undefined}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1.5 text-ink-3 hover:bg-surface-3 hover:text-ink"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(function Textarea({ className, invalid, rows = 3, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(
        control,
        "resize-y px-3 py-2 leading-relaxed",
        invalid && "border-high",
        className,
      )}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
});

export interface SelectOption {
  value: string;
  label: string;
}

type SelectProps = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  "children" | "onChange"
> & {
  options: SelectOption[];
  placeholder?: string;
  invalid?: boolean;
  value?: string;
  onChange?: (e: { target: { value: string } }) => void;
  popoverAlign?: "left" | "right";
  placement?: "top" | "bottom";
  menuClassName?: string;
};

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    {
      options,
      placeholder,
      className,
      invalid,
      value = "",
      onChange,
      disabled,
      id,
      "aria-label": ariaLabel,
      popoverAlign = "left",
      placement = "bottom",
      menuClassName,
      ...rest
    },
    ref,
  ) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
      if (!open) return;
      const handleClickOutside = (e: MouseEvent) => {
        if (
          containerRef.current &&
          !containerRef.current.contains(e.target as Node)
        ) {
          setOpen(false);
        }
      };
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") setOpen(false);
      };
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
      return () => {
        document.removeEventListener("mousedown", handleClickOutside);
        document.removeEventListener("keydown", handleKeyDown);
      };
    }, [open]);

    const selectedOption = options.find((o) => o.value === value);
    const displayText = selectedOption
      ? selectedOption.label
      : (placeholder ?? "Select an option");
    const isPlaceholder = !selectedOption && placeholder !== undefined;

    const handleSelect = (val: string) => {
      if (onChange) {
        onChange({ target: { value: val } });
      }
      setOpen(false);
    };

    return (
      <div
        ref={containerRef}
        className={cn("relative inline-block text-left", className)}
      >
        {/* Hidden native select for form accessibility and tests */}
        <select
          ref={ref}
          id={id}
          value={value}
          onChange={(e) => onChange && onChange(e)}
          disabled={disabled}
          aria-label={ariaLabel}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          {...rest}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>

        {/* Custom Styled Trigger Button */}
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel ?? displayText}
          onClick={() => !disabled && setOpen((prev) => !prev)}
          className={cn(
            "flex h-9 w-full items-center justify-between rounded-lg border border-line bg-surface px-3 py-1.5 text-[13px] font-medium shadow-card transition-all duration-150",
            "hover:border-line-strong hover:bg-surface-2",
            "focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none",
            open && "border-brand ring-2 ring-[var(--ring)] bg-surface-2",
            invalid && "border-high",
            disabled && "cursor-not-allowed opacity-50",
          )}
        >
          <span
            className={cn(
              "truncate text-left",
              isPlaceholder ? "text-ink-3 font-normal" : "text-ink font-medium",
            )}
          >
            {displayText}
          </span>
          <ChevronDown
            className={cn(
              "ml-2 size-4 shrink-0 text-ink-3 transition-transform duration-200",
              open && "rotate-180 text-brand",
            )}
          />
        </button>

        {/* Custom Dropdown Menu with Popover Animation */}
        {open && (
          <div
            role="listbox"
            className={cn(
              "animate-pop-in absolute z-50 w-full max-h-64 overflow-auto rounded-xl border border-line bg-surface p-1 shadow-xl scrollbar-thin focus:outline-none",
              menuClassName?.includes("min-w-") ? "" : "min-w-[180px]",
              placement === "top"
                ? "bottom-full mb-1.5 top-auto"
                : "top-full mt-1.5",
              popoverAlign === "right" ? "right-0 left-auto" : "left-0",
              menuClassName,
            )}
          >
            {placeholder !== undefined && (
              <button
                type="button"
                role="option"
                aria-selected={value === ""}
                onClick={() => handleSelect("")}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors",
                  value === ""
                    ? "bg-brand-soft text-brand-ink font-semibold"
                    : "text-ink-3 hover:bg-surface-3 hover:text-ink",
                )}
              >
                <span>{placeholder}</span>
                {value === "" && (
                  <span className="size-1.5 rounded-full bg-brand" />
                )}
              </button>
            )}

            {options.map((o) => {
              const isSelected = o.value === value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(o.value)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors",
                    isSelected
                      ? "bg-brand-soft text-brand-ink font-semibold"
                      : "text-ink-2 hover:bg-surface-3 hover:text-ink",
                  )}
                >
                  <span className="truncate">{o.label}</span>
                  {isSelected && (
                    <span className="size-1.5 rounded-full bg-brand" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  },
);

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
        </label>
        {description && (
          <p className="mt-0.5 text-[13px] text-ink-3">{description}</p>
        )}
      </div>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
          checked ? "bg-brand" : "bg-line-strong",
        )}
      >
        <span
          className={cn(
            "inline-block size-4 rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-4.5" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: {
    value: T;
    label: string;
    icon?: React.ComponentType<{ className?: string }>;
  }[];
}) {
  return (
    <div
      className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5"
      role="radiogroup"
    >
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
            value === o.value
              ? "bg-surface text-ink shadow-card"
              : "text-ink-3 hover:text-ink",
          )}
        >
          {o.icon && <o.icon className="size-3.5" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
