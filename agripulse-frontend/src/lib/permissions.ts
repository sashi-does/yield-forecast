import { useAuth } from '@/context/AuthContext'

/**
 * What the signed-in role may do. Mirrors the backend role checks (app/api/deps.py):
 *  - Field Manager: field operations — alerts, investigations, sending for review, implementing decisions
 *  - Agronomist:    expert review — start/decide reviews, add notes & observations to investigations
 *  - Admin:         everything, plus user management and the Snowflake sync
 */
export function usePermissions() {
  const { hasRole } = useAuth()
  return {
    fieldOps: hasRole('field_manager', 'admin'),
    review: hasRole('agronomist', 'admin'),
    admin: hasRole('admin'),
  }
}
