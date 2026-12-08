import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { Card, Empty, Loading, PageHeader, ProgressBar, Stat, StatusBadge } from '../components/ui'
import { subtree, useOrg } from '../hooks/useOrg'
import { todayJakarta } from '../lib/format'
import { supabase, type Enums } from '../lib/supabase'
import { Avatar } from './PersonnelPage'

const LEVEL_TITLE: Record<Enums<'org_level'>, string> = { group: 'Group', division: 'Division', department: 'Department' }
const INACTIVE = ['Closed', 'Canceled', 'Dummy']

/** Daftar unit satu level. Division dan Department memakai template yang sama. */
export function UnitListPage({ level }: { level: Enums<'org_level'> }) {
  const org = useOrg()
  const units = (org.data?.units ?? []).filter((u) => u.level === level && u.is_active)
  return (
    <div>
      <PageHeader eyebrow="Organization" title={LEVEL_TITLE[level]} />
      {org.isLoading ? <Loading /> : !units.length ? <Empty>No units.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {units.map((u) => {
            const parent = org.data!.units.find((p) => p.id === u.parent_id)
            return (
              <Link key={u.id} to={`/units/${u.id}`} className="rounded-[20px] bg-surface p-5 shadow-soft hover:ring-2 hover:ring-brand-soft">
                <p className="eyebrow">{parent?.code ?? LEVEL_TITLE[level]}</p>
                <p className="mt-1 text-xl font-extrabold">{u.code}</p>
                {u.name !== u.code && <p className="text-sm text-muted">{u.name}</p>}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function UnitDetailPage() {
  const { id = '' } = useParams()
  const org = useOrg()
  const units = org.data?.units ?? []
  const unit = units.find((u) => u.id === id)
  const ids = unit ? [...subtree(units, id)] : []

  const data = useQuery({
    queryKey: ['unit', id, ids.length],
    enabled: !!unit,
    queryFn: async () => {
      const { data: wi, error } = await supabase.from('work_items')
        .select('id, name, status, plan_end, unit:org_units(code), pm:personnel!work_items_pm_id_fkey(full_name, nick_name)')
        .in('org_unit_id', ids).eq('archived', false)
      if (error) throw error
      const active = (wi ?? []).filter((w) => !INACTIVE.includes(w.status))
      const activeIds = active.map((w) => w.id)
      const [{ data: prog }, { count: overdue }] = await Promise.all([
        activeIds.length ? supabase.from('v_work_item_progress').select('work_item_id, progress').in('work_item_id', activeIds) : Promise.resolve({ data: [] }),
        activeIds.length
          ? supabase.from('tasks').select('id', { count: 'exact', head: true }).in('work_item_id', activeIds).neq('status', 'Done').lt('task_end', todayJakarta())
          : Promise.resolve({ count: 0 }),
      ])
      const p = new Map((prog ?? []).map((r) => [r.work_item_id, r.progress]))
      return { projects: active.map((w) => ({ ...w, progress: p.get(w.id) ?? null })), overdue: overdue ?? 0 }
    },
  })

  const people = useQuery({
    queryKey: ['unit-people', id, ids.length],
    enabled: !!unit,
    queryFn: async () => {
      const pids = (org.data?.assigns ?? []).filter((a) => ids.includes(a.org_unit_id)).map((a) => a.personnel_id)
      if (!pids.length) return []
      const { data } = await supabase.from('personnel').select('id, full_name, nick_name').in('id', pids).eq('is_active', true).order('full_name')
      return data ?? []
    },
  })

  if (org.isLoading) return <Loading />
  if (!unit) return <PageHeader title="Unit not found" />
  const children = units.filter((u) => u.parent_id === id && u.is_active)
  const parent = units.find((u) => u.id === unit.parent_id)

  return (
    <div>
      <nav className="text-sm text-muted mb-2">
        <Link to={`/${unit.level === 'department' ? 'department' : 'division'}`} className="text-brand">{LEVEL_TITLE[unit.level]}</Link>
        {parent && <> / <Link to={`/units/${parent.id}`} className="text-brand">{parent.code}</Link></>} / {unit.code}
      </nav>
      <PageHeader eyebrow={LEVEL_TITLE[unit.level]} title={unit.code} />
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat hero label="Active projects" value={data.data?.projects.length ?? '–'} />
        <Stat tone={0} label="Overdue tasks" value={data.data?.overdue ?? '–'} />
        <Stat tone={1} label="Personnel" value={people.data?.length ?? '–'} />
      </div>

      {!!children.length && (
        <div className="mt-4 flex flex-wrap gap-2">
          {children.map((c) => <Link key={c.id} to={`/units/${c.id}`} className="btn-secondary">{c.code}</Link>)}
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title="Active projects">
          {data.isLoading ? <Loading /> : !data.data?.projects.length ? <Empty>No active projects.</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted"><tr><th className="py-2 pr-3 font-medium">Project</th><th className="pr-3 font-medium">PM</th><th className="pr-3 font-medium">Status</th><th className="font-medium">Progress</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {data.data.projects.map((w) => (
                    <tr key={w.id}>
                      <td className="py-2 pr-3"><Link to={`/projects/${w.id}`} className="font-medium hover:text-brand">{w.name}</Link><p className="text-muted">{w.unit?.code}</p></td>
                      <td className="pr-3">{w.pm?.nick_name || w.pm?.full_name || '–'}</td>
                      <td className="pr-3"><StatusBadge status={w.status} /></td>
                      <td><ProgressBar value={w.progress} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Personnel">
          {people.isLoading ? <Loading /> : !people.data?.length ? <Empty>No personnel.</Empty> : (
            <ul className="space-y-1">
              {people.data.map((p) => (
                <li key={p.id}><Link to={`/personnel/${p.id}`} className="flex items-center gap-3 rounded-2xl p-1.5 hover:bg-canvas text-sm"><Avatar name={p.nick_name || p.full_name} />{p.full_name}</Link></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
