export type Errors<K extends string> = Partial<Record<K, string>>

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Mirrors the backend password policy so users get immediate feedback. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return 'Use at least 8 characters'
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return 'Include both letters and numbers'
  return null
}

export function hasErrors(errors: Record<string, string | undefined>) {
  return Object.values(errors).some(Boolean)
}
