import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { Select } from "./Form";

export function Pagination({
  page,
  pages,
  total,
  pageSize,
  pageSizeOptions = [5, 10, 15, 20, 50],
  onPageSizeChange,
  onChange,
}: {
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  pageSizeOptions?: number[];
  onPageSizeChange?: (size: number) => void;
  onChange: (page: number) => void;
}) {
  if (total === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  // Generate page items with unique keys (e.g. 1, 2, 3, 4, 'ellipsis-start', 40)
  const getPageNumbers = () => {
    if (pages <= 7) {
      return Array.from({ length: pages }, (_, i) => ({
        key: `page-${i + 1}`,
        value: i + 1,
        isEllipsis: false,
      }));
    }

    const items: {
      key: string;
      value: number | string;
      isEllipsis: boolean;
    }[] = [];

    if (page <= 4) {
      for (let i = 1; i <= 5; i++)
        items.push({ key: `page-${i}`, value: i, isEllipsis: false });
      items.push({ key: "ellipsis-end", value: "…", isEllipsis: true });
      items.push({ key: `page-${pages}`, value: pages, isEllipsis: false });
    } else if (page >= pages - 3) {
      items.push({ key: "page-1", value: 1, isEllipsis: false });
      items.push({ key: "ellipsis-start", value: "…", isEllipsis: true });
      for (let i = pages - 4; i <= pages; i++)
        items.push({ key: `page-${i}`, value: i, isEllipsis: false });
    } else {
      items.push({ key: "page-1", value: 1, isEllipsis: false });
      items.push({ key: "ellipsis-start", value: "…", isEllipsis: true });
      items.push({
        key: `page-${page - 1}`,
        value: page - 1,
        isEllipsis: false,
      });
      items.push({ key: `page-${page}`, value: page, isEllipsis: false });
      items.push({
        key: `page-${page + 1}`,
        value: page + 1,
        isEllipsis: false,
      });
      items.push({ key: "ellipsis-end", value: "…", isEllipsis: true });
      items.push({ key: `page-${pages}`, value: pages, isEllipsis: false });
    }

    return items;
  };

  const pageItems = getPageNumbers();

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line px-5 py-3 text-[13px] text-ink-3">
      {/* Left Summary: Showing 1–5 of 200 results */}
      <div className="flex items-center gap-1.5 tabular text-ink-2">
        <span>Showing</span>
        <strong className="font-semibold text-ink">
          {from}–{to}
        </strong>
        <span>of</span>
        <strong className="font-semibold text-ink">{total}</strong>
        <span>results</span>
      </div>

      {/* Middle: Page Controls (<< < 1 2 3 ... 40 > >>) */}
      <div className="flex items-center gap-1">
        {/* First Page << */}
        <button
          type="button"
          onClick={() => onChange(1)}
          disabled={page <= 1}
          aria-label="First page"
          title="First page"
          className="flex size-8 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink disabled:opacity-30 disabled:pointer-events-none"
        >
          <ChevronsLeft className="size-4" />
        </button>

        {/* Previous Page < */}
        <button
          type="button"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          title="Previous page"
          className="flex size-8 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink disabled:opacity-30 disabled:pointer-events-none"
        >
          <ChevronLeft className="size-4" />
        </button>

        {/* Page Number Pills */}
        <div className="flex items-center gap-1">
          {pageItems.map((item) => {
            if (item.isEllipsis) {
              return (
                <span
                  key={item.key}
                  className="flex size-8 items-center justify-center text-xs font-semibold text-ink-3"
                >
                  …
                </span>
              );
            }

            const p = Number(item.value);
            const isCurrent = p === page;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onChange(p)}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg text-[13px] font-bold transition-all tabular",
                  isCurrent
                    ? "bg-brand text-white shadow-sm scale-105"
                    : "text-ink-2 hover:bg-surface-3 hover:text-ink font-semibold",
                )}
              >
                {p}
              </button>
            );
          })}
        </div>

        {/* Next Page > */}
        <button
          type="button"
          onClick={() => onChange(page + 1)}
          disabled={page >= pages}
          aria-label="Next page"
          title="Next page"
          className="flex size-8 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink disabled:opacity-30 disabled:pointer-events-none"
        >
          <ChevronRight className="size-4" />
        </button>

        {/* Last Page >> */}
        <button
          type="button"
          onClick={() => onChange(pages)}
          disabled={page >= pages}
          aria-label="Last page"
          title="Last page"
          className="flex size-8 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink disabled:opacity-30 disabled:pointer-events-none"
        >
          <ChevronsRight className="size-4" />
        </button>
      </div>

      {/* Right: Rows per page selector (custom themed select with dropdown popover) */}
      <div className="flex items-center gap-2">
        <span className="text-[12.5px] text-ink-3">Rows per page</span>
        {onPageSizeChange ? (
          <div className="w-[76px]">
            <Select
              value={String(pageSize)}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              options={pageSizeOptions.map((sz) => ({
                value: String(sz),
                label: String(sz),
              }))}
              aria-label="Rows per page"
              placement="top"
              popoverAlign="right"
              menuClassName="min-w-[76px] w-[76px]"
              className="w-full text-xs"
            />
          </div>
        ) : (
          <span className="flex h-9 items-center rounded-lg border border-line bg-surface px-3 text-[13px] font-medium text-ink tabular shadow-card">
            {pageSize}
          </span>
        )}
      </div>
    </div>
  );
}
