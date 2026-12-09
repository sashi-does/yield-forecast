import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";

/**
 * Filter/sort/pagination state stored in the URL so views are shareable and
 * survive navigation. Changing any filter resets `page` to 1.
 */
export function useUrlFilters<K extends string>(
  keys: readonly K[],
  defaults: Partial<Record<K | "page" | "page_size", string>> = {},
) {
  const [params, setParams] = useSearchParams();

  const values = useMemo(() => {
    const out = {} as Record<K | "page" | "page_size", string>;
    for (const k of [...keys, "page", "page_size"] as (
      | K
      | "page"
      | "page_size"
    )[])
      out[k] = params.get(k) ?? defaults[k] ?? "";
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const set = useCallback(
    (
      patch: Partial<
        Record<K | "page" | "page_size", string | number | null | undefined>
      >,
    ) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (
              v === null ||
              v === undefined ||
              v === "" ||
              v === defaults[k as K]
            )
              next.delete(k);
            else next.set(k, String(v));
          }
          if (!("page" in patch)) next.delete("page");
          return next;
        },
        { replace: true },
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setParams],
  );

  const reset = useCallback(
    () => setParams(new URLSearchParams(), { replace: true }),
    [setParams],
  );
  const page = Math.max(1, Number(values.page) || 1);
  const pageSize = Math.max(
    1,
    Number(values.page_size) || Number(defaults.page_size) || 15,
  );
  const activeCount = keys.filter((k) => params.get(k)).length;

  return { values, set, reset, page, pageSize, activeCount };
}
