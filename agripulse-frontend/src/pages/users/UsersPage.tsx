import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardCheck, ShieldCheck, Tractor, UserX, UserCheck, type LucideIcon } from 'lucide-react'
import { usersApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { Select } from '@/components/ui/Form'
import { PageHeader } from '@/components/ui/Misc'
import { EmptyState } from '@/components/ui/States'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { errorMessage } from '@/lib/api-client'
import { formatDate, timeAgo } from '@/lib/format'
import { options, ROLE_LABEL } from '@/lib/labels'
import type { User, UserRole } from '@/types/api'

export const ROLE_DUTIES: { role: UserRole; icon: LucideIcon; can: string[]; cannot: string[] }[] = [
  {
    role: 'field_manager',
    icon: Tractor,
    can: ['Acknowledge and resolve alerts', 'Open, edit and escalate investigations', 'Record field actions', 'Send investigations to Agronomist Review', 'Mark approved decisions implemented'],
    cannot: ['Approve, modify or reject recommendations'],
  },
  {
    role: 'agronomist',
    icon: ClipboardCheck,
    can: ['Start and decide Agronomist Reviews (approve / modify / reject / request more investigation)', 'Add notes and observations to investigations'],
    cannot: ['Handle alerts', 'Open or submit investigations', 'Mark decisions implemented'],
  },
  {
    role: 'admin',
    icon: ShieldCheck,
    can: ['Everything Field Managers and Agronomists can do', 'Manage users, roles and access', 'Sync pipeline data from Snowflake'],
    cannot: [],
  },
]

export function UsersPage() {
  const { user: me } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const users = useQuery({ queryKey: qk.users, queryFn: usersApi.list })
  const update = useMutation({
    mutationFn: ({ id, ...payload }: { id: number; role?: UserRole; is_active?: boolean }) => usersApi.update(id, payload),
    onSuccess: (u) => {
      qc.invalidateQueries({ queryKey: qk.users })
      toast.success('User updated', `${u.full_name} · ${ROLE_LABEL[u.role]}${u.is_active ? '' : ' · deactivated'}`)
    },
    onError: (err) => toast.error('Could not update user', errorMessage(err)),
  })

  const columns: Column<User>[] = [
    {
      key: 'name',
      header: 'User',
      cell: (u) => (
        <div>
          <p className="font-medium text-ink">
            {u.full_name}
            {u.id === me?.id && <span className="ml-1.5 text-xs font-normal text-ink-3">(you)</span>}
          </p>
          <p className="text-xs text-ink-3">{u.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      cell: (u) => (
        <Select
          aria-label={`Role for ${u.full_name}`}
          className="w-40"
          value={u.role}
          disabled={u.id === me?.id || update.isPending}
          onChange={(e) => update.mutate({ id: u.id, role: e.target.value as UserRole })}
          options={options(ROLE_LABEL)}
        />
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (u) => (u.is_active ? <Badge tone="low" dot>Active</Badge> : <Badge tone="neutral" dot>Deactivated</Badge>),
    },
    { key: 'last', header: 'Last sign-in', hideBelow: 'md', cell: (u) => <span className="text-ink-3">{u.last_login_at ? timeAgo(u.last_login_at) : 'Never'}</span> },
    { key: 'created', header: 'Joined', hideBelow: 'lg', cell: (u) => <span className="text-ink-3">{formatDate(u.created_at)}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (u) =>
        u.id === me?.id ? null : (
          <Button
            size="sm"
            variant="ghost"
            icon={u.is_active ? UserX : UserCheck}
            disabled={update.isPending}
            onClick={() => update.mutate({ id: u.id, is_active: !u.is_active })}
          >
            {u.is_active ? 'Deactivate' : 'Reactivate'}
          </Button>
        ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Users" description="Manage who can access AgriPulse and what each person is allowed to do." />
      <Card className="overflow-hidden">
        <DataTable
          columns={columns}
          rows={users.data}
          rowKey={(u) => u.id}
          loading={users.isFetching}
          error={users.error}
          onRetry={() => users.refetch()}
          empty={<EmptyState title="No users yet" />}
        />
      </Card>
      <Card>
        <CardHeader title="What each role can do" description="Enforced by the API — hidden buttons are also rejected server-side." />
        <CardBody className="grid gap-4 md:grid-cols-3">
          {ROLE_DUTIES.map((r) => (
            <div key={r.role} className="rounded-lg border border-line p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <r.icon className="size-4 text-brand" />
                {ROLE_LABEL[r.role]}
              </p>
              <ul className="mt-2.5 space-y-1 text-[13px] text-ink-2">
                {r.can.map((c) => (
                  <li key={c}>✓ {c}</li>
                ))}
                {r.cannot.map((c) => (
                  <li key={c} className="text-ink-3">✕ {c}</li>
                ))}
              </ul>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  )
}
