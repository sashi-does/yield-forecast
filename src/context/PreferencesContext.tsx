import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { settingsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { useAuth } from '@/context/AuthContext'
import type { ScoreFormat, ThemePreference, UserPreferences } from '@/types/api'

const THEME_KEY = 'agripulse.theme'

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'light',
  notify_high_risk: true,
  notify_review_requests: true,
  notify_decisions: true,
  notify_email_digest: false,
  risk_score_format: 'percent',
  show_risk_colors: true,
  dashboard_default_season: null,
  dashboard_priority_count: 6,
  compact_tables: false,
}

interface PreferencesValue {
  prefs: UserPreferences
  isLoaded: boolean
  scoreFormat: ScoreFormat
  update: (patch: Partial<UserPreferences>) => Promise<UserPreferences>
  isSaving: boolean
}

const PreferencesContext = createContext<PreferencesValue | null>(null)

function getSavedTheme(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_KEY) as ThemePreference | null
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved
  } catch {
    /* ignore */
  }
  return 'light'
}

function applyTheme(theme: ThemePreference) {
  const dark =
    theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  document.body.setAttribute('data-theme', dark ? 'dark' : 'light')
  if (dark) {
    document.body.style.backgroundColor = '#0b0e0c'
    document.body.style.color = '#e8ece9'
  } else {
    document.body.style.backgroundColor = '#f6f7f5'
    document.body.style.color = '#18201b'
  }
  try {
    localStorage.setItem(THEME_KEY, theme)
    localStorage.setItem('agripulse_theme', dark ? 'dark' : 'light')
  } catch {
    /* ignore */
  }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const queryClient = useQueryClient()
  const [localTheme, setLocalTheme] = useState<ThemePreference>(() => getSavedTheme())

  const query = useQuery({
    queryKey: qk.settings,
    queryFn: settingsApi.get,
    enabled: status === 'authenticated',
    staleTime: 5 * 60_000,
  })

  // Sync initial theme from backend if loaded
  useEffect(() => {
    if (query.data?.theme) {
      setLocalTheme(query.data.theme)
      applyTheme(query.data.theme)
    }
  }, [query.data?.theme])

  // Apply theme to DOM whenever localTheme changes
  useEffect(() => {
    applyTheme(localTheme)
  }, [localTheme])

  const mutation = useMutation({
    mutationFn: settingsApi.update,
    onSuccess: (data) => {
      queryClient.setQueryData(qk.settings, data)
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  const update = async (patch: Partial<UserPreferences>): Promise<UserPreferences> => {
    if (patch.theme) {
      setLocalTheme(patch.theme)
      applyTheme(patch.theme)
    }

    // Update query cache optimistically
    const prev = queryClient.getQueryData<UserPreferences>(qk.settings)
    if (prev) {
      queryClient.setQueryData(qk.settings, { ...prev, ...patch })
    }

    if (status === 'authenticated') {
      try {
        return await mutation.mutateAsync(patch)
      } catch (err) {
        if (prev) {
          queryClient.setQueryData(qk.settings, prev)
          if (prev.theme) {
            setLocalTheme(prev.theme)
            applyTheme(prev.theme)
          }
        }
        throw err
      }
    }

    return { ...(query.data ?? DEFAULT_PREFERENCES), ...patch, theme: patch.theme ?? localTheme }
  }

  useEffect(() => {
    if (localTheme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [localTheme])

  const prefs = useMemo(() => {
    const base = query.data ?? DEFAULT_PREFERENCES
    return { ...base, theme: localTheme }
  }, [query.data, localTheme])

  const value = useMemo<PreferencesValue>(
    () => ({
      prefs,
      isLoaded: !!query.data,
      scoreFormat: prefs.risk_score_format,
      update,
      isSaving: mutation.isPending,
    }),
    [prefs, query.data, mutation.isPending],
  )

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function usePreferences(): PreferencesValue {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences must be used within PreferencesProvider')
  return ctx
}
