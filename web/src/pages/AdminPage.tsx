import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Card, Empty, ErrorNote, Loading, PageHeader } from '../components/ui'
import { useOrg } from '../hooks/useOrg'
import { todayJakarta } from '../lib/format'
import { supabase, type Enums } from '../lib/supabase'

const ROLE_LABEL: Record<Enums<'app_role'>, string> = {
  master_admin: 'Master Admin', group_head: 'Group Head', division_head: 'Division Head', department_head: 'Department Head', viewer: 'Viewer',
}
const ROLE_LEVEL: Partial<Record<Enums<'app_role'>, Enums<'org_level'>>> = { group_head: 'group', division_head: 'division', department_head: 'department' }

/** Master Admin: isi email kantor personel dan atur peran. */
export default function AdminPage() {
  const { roles } = useAuth()
  const qc = useQueryClient()
  const org = useOrg()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'no-email'>('no-email')
  const [emails, setEmails] = useState<Record<string, string>>({})
  const [openRole, setOpenRole] = useState<string | null>(null)
  const [roleForm, setRoleForm] = useState<{ role: Enums<'app_role'>; unit: string }>({ role: 'viewer', unit: '' })
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const people = useQuery({
    queryKey: ['admin-personnel'],
    enabled: roles.includes('master_admin'),
    queryFn: async () => {
      const [{ data: p, error }, { data: a }] = await Promise.all([
        supabase.from('personnel').select('id, full_name, nopeg, office_email, user_id, is_active').order('full_name'),
        supabase.from('access_assignments').select('id, personnel_id, role, org_unit_id, valid_from, valid_to'),
      ])
      if (error) throw error
      return { people: p ?? [], access: a ?? [] }
    },
  })

  const done = (text: string) => { setMsg({ ok: true, text }); qc.invalidateQueries({ queryKey: ['admin-personnel'] }) }
  const fail = (e: Error) => setMsg({ ok: false, text: e.message })

  const saveEmail = useMutation({
    mutationFn: async (id: string) => {
      const v = (emails[id] ?? '').trim().toLowerCase()
      const { error } = await supabase.from('personnel').update({ office_email: v || null }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => done('Email saved.'), onError: fail,
  })

  const addRole = useMutation({
    mutationFn: async (personnelId: string) => {
      const { error } = await supabase.from('access_assignments').insert({
        personnel_id: personnelId, role: roleForm.role, org_unit_id: roleForm.unit || null, valid_from: todayJakarta(),
      })
      if (error) throw error
    },
    onSuccess: () => { setOpenRole(null); done('Role added.') }, onError: fail,
  })

  const endRole = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('access_assignments').update({ valid_to: todayJakarta() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => done('Role ended today.'), onError: fail,
  })

  if (!roles.includes('master_admin')) return <PageHeader title="Only Master Admin can open this page" />
  if (people.isLoading) return <Loading />
  if (people.error) return <ErrorNote error={people.error} />

  const today = todayJakarta()
  const units = org.data?.units ?? []
  const unitCode = new Map(units.map((u) => [u.id, u.code]))
  const all = people.data!.people
  const rows = all.filter((p) =>
    (filter === 'all' || !p.office_email) &&
    (!q || (p.full_name + ' ' + (p.nopeg ?? '') + ' ' + (p.office_email ?? '')).toLowerCase().includes(q.toLowerCase())))
  const withEmail = all.filter((p) => p.office_email).length
  const linked = all.filter((p) => p.user_id).length
  const level = ROLE_LEVEL[roleForm.role]
  const unitOptions = level ? units.filter((u) => u.level === level) : roleForm.role === 'viewer' ? units : []

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Administration" />
      <p className="mb-4 text-sm text-muted">{withEmail} of {all.length} personnel have an office email · {linked} have signed in.</p>
      <div className="mb-4 flex flex-wrap gap-2">
        <input placeholder="Search name, ID or email" value={q} onChange={(e) => setQ(e.target.value)} className="rounded-full border border-line bg-surface px-4 py-2 text-sm w-full sm:w-64" />
        <select value={filter} onChange={(e) => setFilter(e.target.value as 'all' | 'no-email')} className="rounded-full border border-line bg-surface px-4 py-2 text-sm">
          <option value="no-email">Without email</option><option value="all">All personnel</option>
        </select>
      </div>
      {msg && <p role="status" className={'mb-3 text-sm ' + (msg.ok ? 'text-ok' : 'text-danger')}>{msg.text}</p>}
      <Card>
        {!rows.length ? <Empty>No personnel match.</Empty> : (
          <ul className="divide-y divide-line">
            {rows.map((p) => {
              const access = people.data!.access.filter((a) => a.personnel_id === p.id && (!a.valid_to || a.valid_to >= today))
              return (
                <li key={p.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-48 flex-1">
                      <p className="text-sm font-semibold">{p.full_name}{!p.is_active && <span className="ml-2 text-xs text-muted">inactive</span>}</p>
                      <p className="text-xs text-muted">{p.nopeg}{p.user_id && ' · signed in'}</p>
                    </div>
                    <input type="email" placeholder="office email" defaultValue={p.office_email ?? ''}
                      onChange={(e) => setEmails({ ...emails, [p.id]: e.target.value })} className="field sm:w-72" />
                    <button disabled={emails[p.id] === undefined || saveEmail.isPending} onClick={() => { setMsg(null); saveEmail.mutate(p.id) }} className="btn-secondary disabled:opacity-40">Save</button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    {access.map((a) => (
                      <span key={a.id} className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 font-semibold text-brand">
                        {ROLE_LABEL[a.role]}{a.org_unit_id && ` · ${unitCode.get(a.org_unit_id)}`}
                        <button title="End this role today" onClick={() => { setMsg(null); endRole.mutate(a.id) }} className="ml-1 text-brand/60 hover:text-danger">×</button>
                      </span>
                    ))}
                    <button onClick={() => { setOpenRole(openRole === p.id ? null : p.id); setRoleForm({ role: 'viewer', unit: '' }) }} className="text-brand">+ role</button>
                  </div>
                  {openRole === p.id && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <select value={roleForm.role} onChange={(e) => setRoleForm({ role: e.target.value as Enums<'app_role'>, unit: '' })} className="field w-auto">
                        {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                      {roleForm.role !== 'master_admin' && (
                        <select value={roleForm.unit} onChange={(e) => setRoleForm({ ...roleForm, unit: e.target.value })} className="field w-auto">
                          <option value="">{roleForm.role === 'viewer' ? 'All units' : 'Choose unit'}</option>
                          {unitOptions.map((u) => <option key={u.id} value={u.id}>{u.code}</option>)}
                        </select>
                      )}
                      <button disabled={addRole.isPending || (!!level && !roleForm.unit)} onClick={() => { setMsg(null); addRole.mutate(p.id) }} className="btn-primary">Add</button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
