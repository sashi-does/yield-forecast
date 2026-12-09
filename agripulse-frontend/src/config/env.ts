const apiBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined

if (!apiBaseUrl) {
  // Fail loudly in development rather than silently calling the wrong host.
  console.error('VITE_API_BASE_URL is not set. Copy frontend/.env.example to frontend/.env.')
}

export const env = {
  apiBaseUrl: (apiBaseUrl ?? '').replace(/\/$/, ''),
} as const
