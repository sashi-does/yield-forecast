import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { authApi } from '@/api/endpoints'
import { ApiError, configureApiClient } from '@/lib/api-client'
import type { RegisterPayload, SessionInfo, TokenResponse, User, UserRole } from '@/types/api'

const STORAGE_KEY = 'agripulse.session'
/** Refresh this long before the token expires… */
const REFRESH_LEAD_MS = 5 * 60_000
/** …but only if the user did something within this window (idle sessions still expire). */
const ACTIVE_WINDOW_MS = 30 * 60_000

interface StoredSession {
  token: string
  expiresAt: string
}

type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

interface AuthContextValue {
  status: AuthStatus
  user: User | null
  session: SessionInfo | null
  /** Reason the last session ended unexpectedly (expired / revoked). */
  endReason: string | null
  /** True after the user signed out themselves (no return-to redirect). */
  signedOut: boolean
  login: (email: string, password: string) => Promise<User>
  demoLogin: (role: UserRole) => Promise<User>
  register: (payload: RegisterPayload) => Promise<User>
  logout: () => Promise<void>
  applyToken: (response: TokenResponse) => void
  setUser: (user: User) => void
  hasRole: (...roles: UserRole[]) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

function readStored(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredSession
    if (!parsed.token || new Date(parsed.expiresAt).getTime() <= Date.now()) {
      localStorage.removeItem(STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const stored = useRef<StoredSession | null>(readStored())
  const [status, setStatus] = useState<AuthStatus>(stored.current ? 'loading' : 'anonymous')
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [endReason, setEndReason] = useState<string | null>(null)
  const [signedOut, setSignedOut] = useState(false)
  const expiryTimer = useRef<number | undefined>(undefined)
  const refreshTimer = useRef<number | undefined>(undefined)
  const lastActivity = useRef(Date.now())
  const refreshRef = useRef<() => void>(() => {})

  useEffect(() => {
    const mark = () => {
      lastActivity.current = Date.now()
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'visibilitychange'] as const
    for (const e of events) window.addEventListener(e, mark, { passive: true })
    return () => {
      for (const e of events) window.removeEventListener(e, mark)
    }
  }, [])

  const clear = useCallback(
    (reason: string | null) => {
      stored.current = null
      try {
        localStorage.removeItem(STORAGE_KEY)
      } catch {
        /* storage unavailable */
      }
      window.clearTimeout(expiryTimer.current)
      window.clearTimeout(refreshTimer.current)
      setUser(null)
      setSession(null)
      setEndReason(reason)
      setStatus('anonymous')
      queryClient.clear()
    },
    [queryClient],
  )

  const scheduleExpiry = useCallback(
    (expiresAt: string) => {
      window.clearTimeout(expiryTimer.current)
      window.clearTimeout(refreshTimer.current)
      const ms = new Date(expiresAt).getTime() - Date.now()
      // setTimeout overflows past ~24.8 days; tokens are much shorter-lived.
      const cap = (n: number) => Math.max(0, Math.min(n, 2 ** 31 - 1))
      expiryTimer.current = window.setTimeout(() => clear('Your session expired. Please sign in again.'), cap(ms))
      refreshTimer.current = window.setTimeout(() => refreshRef.current(), cap(ms - REFRESH_LEAD_MS))
    },
    [clear],
  )

  const applyToken = useCallback(
    (res: TokenResponse) => {
      const next = { token: res.access_token, expiresAt: res.expires_at }
      stored.current = next
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        /* storage unavailable: session lasts for this tab only */
      }
      setUser(res.user)
      setSession({ issued_at: new Date().toISOString(), expires_at: res.expires_at })
      setEndReason(null)
      setSignedOut(false)
      setStatus('authenticated')
      scheduleExpiry(res.expires_at)
    },
    [scheduleExpiry],
  )

  // Sliding session: renew the token shortly before it expires while the user is active.
  refreshRef.current = () => {
    if (!stored.current || Date.now() - lastActivity.current > ACTIVE_WINDOW_MS) return
    authApi
      .refresh()
      .then(applyToken)
      .catch(() => {
        /* the expiry timer still signs the user out cleanly */
      })
  }

  useEffect(() => {
    configureApiClient({
      getToken: () => stored.current?.token ?? null,
      onUnauthorized: (err: ApiError) =>
        clear(err.code === 'token_revoked' ? 'You were signed out.' : 'Your session expired. Please sign in again.'),
    })
  }, [clear])

  // Restore a persisted session by validating it against the API.
  useEffect(() => {
    if (!stored.current) return
    let cancelled = false
    authApi
      .me()
      .then((me) => {
        if (cancelled) return
        setUser(me.user)
        setSession(me.session)
        setStatus('authenticated')
        scheduleExpiry(me.session.expires_at)
      })
      .catch((err) => {
        if (!cancelled) clear(err instanceof ApiError && err.status === 401 ? 'Your session expired. Please sign in again.' : null)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.login(email, password)
      queryClient.clear()
      applyToken(res)
      return res.user
    },
    [applyToken, queryClient],
  )

  const demoLogin = useCallback(
    async (role: UserRole) => {
      const res = await authApi.demoLogin(role)
      queryClient.clear()
      applyToken(res)
      return res.user
    },
    [applyToken, queryClient],
  )

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const res = await authApi.register(payload)
      queryClient.clear()
      applyToken(res)
      return res.user
    },
    [applyToken, queryClient],
  )

  const logout = useCallback(async () => {
    // Immediately mark signed out and clear local state for instant transition
    setSignedOut(true)
    clear(null)
    try {
      await authApi.logout()
    } catch {
      /* token may already be invalid; local state is already cleared */
    }
  }, [clear])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      session,
      endReason,
      signedOut,
      login,
      demoLogin,
      register,
      logout,
      applyToken,
      setUser,
      hasRole: (...roles) => !!user && roles.includes(user.role),
    }),
    [status, user, session, endReason, signedOut, login, demoLogin, register, logout, applyToken],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
