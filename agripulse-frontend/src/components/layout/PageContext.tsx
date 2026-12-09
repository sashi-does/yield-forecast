import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

const Ctx = createContext<{ context: string | null; setContext: (v: string | null) => void } | null>(null)

export function PageContextProvider({ children }: { children: ReactNode }) {
  const [context, setContext] = useState<string | null>(null)
  return <Ctx.Provider value={{ context, setContext }}>{children}</Ctx.Provider>
}

export function usePageContextValue() {
  return useContext(Ctx)?.context ?? null
}

/** Pages call this to show secondary context next to the section title in the top bar. */
export function usePageContext(value: string | null | undefined) {
  const ctx = useContext(Ctx)
  useEffect(() => {
    ctx?.setContext(value ?? null)
    return () => ctx?.setContext(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
}
