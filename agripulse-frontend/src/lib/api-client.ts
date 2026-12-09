import { env } from '@/config/env'

export interface FieldError {
  field: string
  message: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors: FieldError[]

  constructor(status: number, message: string, code = 'error', fieldErrors: FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }

  get isAuthError() {
    return this.status === 401
  }
}

type QueryValue = string | number | boolean | null | undefined
export type Query = Record<string, QueryValue>

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Query
  signal?: AbortSignal
  /** Skip the global 401 handler (used by the login call itself). */
  skipAuthHandler?: boolean
}

let tokenProvider: () => string | null = () => null
let unauthorizedHandler: (error: ApiError) => void = () => {}

/** Wired up by AuthProvider so the client stays framework-agnostic. */
export function configureApiClient(opts: {
  getToken: () => string | null
  onUnauthorized: (error: ApiError) => void
}) {
  tokenProvider = opts.getToken
  unauthorizedHandler = opts.onUnauthorized
}

export function buildQuery(query?: Query): string {
  if (!query) return ''
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    params.set(key, String(value))
  }
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, signal, skipAuthHandler } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = tokenProvider()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${env.apiBaseUrl}${path}${buildQuery(query)}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, 'Unable to reach the server. Check your connection and try again.', 'network_error')
  }

  if (response.status === 204) return undefined as T

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const error = new ApiError(
      response.status,
      payload?.detail ?? `Request failed (${response.status})`,
      payload?.code ?? 'error',
      payload?.errors ?? [],
    )
    if (error.status === 401 && token && !skipAuthHandler) unauthorizedHandler(error)
    throw error
  }
  return payload as T
}

export function errorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}
