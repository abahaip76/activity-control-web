import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import TimeStats from '../components/TimeStats'
import { Card, DueChip, Empty, ErrorNote, Loading, PageHeader, StatusBadge } from '../components/ui'
import { useOrg } from '../hooks/useOrg'
import { supabase } from '../lib/supabase'

export function PersonnelListPage() {
  const [q, setQ] = useState('')
  const [unit, setUnit] = useState('')
  const org = useOrg()
  const list = useQuery({
    queryKey: ['personnel'],
    queryFn: async () => {
      const { data, error } = await supabase.from('personnel').select('id, full_name, nick_name, nopeg, is_active').eq('is_active', true).order('full_name')
      if (error) throw error
      return data
    },
  })
  const unitOf = useMemo(() => {
    const m = new Map<string, string>()
    const code = new Map((org.data?.units ?? []).map((u) => [u.id, u.code]))
    for (const a of org.data?.assigns ?? []) m.set(a.personnel_id, code.get(a.org_unit_id) ?? '')
    return m
  }, [org.data])
  const rows = (list.data ?? []).filter((p) =>
    (!q || (p.full_name + ' ' + (p.nick_name ?? '') + ' ' + (p.nopeg ?? '')).toLowerCase().includes(q.toLowerCase())) &&
    (!unit || unitOf.get(p.id) === unit))
  const units = [...new Set([...unitOf.values()].filter(Boolean))].sort()

  return (
    <div>
      <PageHeader eyebrow="Organization" title="Personnel" />
      <div className="mb-4 flex flex-wrap gap-2">
        <input placeholder="Search name or ID" value={q} onChange={(e) => setQ(e.target.value)} className="rounded-full border border-line bg-surface px-4 py-2 text-sm w-full sm:w-64" />
        <select value={unit} onChange={(e) => setUnit(e.target.value)} className="rounded-full border border-line bg-surface px-4 py-2 text-sm">
          <option value="">All units</option>{units.map((u) => <option key={u}>{u}</option>)}
        </select>
      </div>
      <Card>
        {list.isLoading ? <Loading /> : list.error ? <ErrorNote error={list.error} /> : !rows.length ? <Empty>No personnel match.</Empty> : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((p) => (
              <li key={p.id}>
                <Link to={`/personnel/${p.id}`} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-canvas">
                  <Avatar name={p.nick_name || p.full_name} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{p.full_name}</p>
                    <p className="text-xs text-muted">{[unitOf.get(p.id), p.nopeg].filter(Boolean).join(' · ')}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

export function Avatar({ name }: { name: string }) {
  const initials = name.split(/\s+/).map((s) => s[0]).slice(0, 2).join('').toUpperCase()
  return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand">{initials}</span>
}

export function PersonnelDetailPage() {
  const { id = '' } = useParams()
  const org = useOrg()
  const person = useQuery({
    queryKey: ['person', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('personnel').select('id, full_name, nick_name, nopeg, office_email').eq('id', id).maybeSingle()
      if (error) throw error
      return data
    },
  })
  const tasks = useQuery({
    queryKey: ['person-tasks', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks')
        .select('id, name, status, progress, task_end, work_item:work_items(id, name)').eq('pic_id', id).neq('status', 'Done')
        .order('task_end', { ascending: true, nullsFirst: false }).limit(100)
      if (error) throw error
      return data
    },
  })
  const projects = useQuery({
    queryKey: ['person-projects', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('work_item_members').select('role, work_item:work_items(id, name, status)').eq('personnel_id', id)
      if (error) throw error
      return data.filter((m) => m.work_item && !['Closed', 'Canceled', 'Dummy'].includes(m.work_item.status))
    },
  })

  if (person.isLoading) return <Loading />
  if (!person.data) return <PageHeader title="Personnel not found" />
  const p = person.data
  const unit = org.data?.assigns.find((a) => a.personnel_id === id)
  const unitCode = org.data?.units.find((u) => u.id === unit?.org_unit_id)?.code

  return (
    <div>
      <nav className="text-sm text-muted mb-2"><Link to="/personnel" className="text-brand">Personnel</Link> / {p.full_name}</nav>
      <PageHeader eyebrow={[unitCode, unit?.position].filter(Boolean).join(' · ') || 'Personnel'} title={p.full_name} />
      <p className="-mt-4 mb-6 text-sm text-muted">{[p.nopeg, p.office_email].filter(Boolean).join(' · ')}</p>
      <TimeStats personnelId={id} />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title={`Open tasks (${tasks.data?.length ?? 0})`}>
          {tasks.isLoading ? <Loading /> : !tasks.data?.length ? <Empty>No open tasks.</Empty> : (
            <ul className="divide-y divide-line text-sm">
              {tasks.data.map((t) => (
                <li key={t.id} className="py-2 flex justify-between gap-3">
                  <div className="min-w-0"><Link to={`/tasks/${t.id}`} className="font-medium hover:text-brand">{t.name}</Link><p className="text-muted truncate">{t.work_item?.name}</p></div>
                  <div className="text-right shrink-0 space-y-1"><StatusBadge status={t.status} /><div><DueChip date={t.task_end} /></div></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={`Active projects (${projects.data?.length ?? 0})`}>
          {projects.isLoading ? <Loading /> : !projects.data?.length ? <Empty>No active projects.</Empty> : (
            <ul className="divide-y divide-line text-sm">
              {projects.data.map((m) => (
                <li key={m.work_item!.id} className="py-2 flex justify-between gap-3">
                  <Link to={`/projects/${m.work_item!.id}`} className="hover:text-brand">{m.work_item!.name}</Link>
                  <span className="text-muted">{m.role === 'pm' ? 'PM' : 'Member'}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

