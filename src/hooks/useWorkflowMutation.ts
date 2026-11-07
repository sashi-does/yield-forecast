import { useMutation, useQueryClient } from '@tanstack/react-query'
import { WORKFLOW_KEYS } from '@/api/queryKeys'
import { useToast } from '@/context/ToastContext'
import { errorMessage } from '@/lib/api-client'

/**
 * Mutation wrapper for workflow actions: invalidates every workflow-related
 * query on success and reports errors via toast.
 */
export function useWorkflowMutation<TVars, TData>(
  fn: (vars: TVars) => Promise<TData>,
  opts: { success?: string | ((data: TData, vars: TVars) => string); onSuccess?: (data: TData, vars: TVars) => void; errorTitle?: string } = {},
) {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: fn,
    onSuccess: async (data, vars) => {
      await Promise.all(WORKFLOW_KEYS.map((key) => qc.invalidateQueries({ queryKey: key })))
      if (opts.success) toast.success(typeof opts.success === 'function' ? opts.success(data, vars) : opts.success)
      opts.onSuccess?.(data, vars)
    },
    onError: (err) => toast.error(opts.errorTitle ?? 'Action failed', errorMessage(err)),
  })
}
