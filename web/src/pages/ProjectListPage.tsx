import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty, ErrorNote, Loading, PageHeader, ProgressBar, StatusBadge } from '../components/ui'
import { formatDate } from '../lib/format'
import { supabase } from '../lib/supabase'

const TYPE_LABEL: Record<string, string> = { project: 'Project', ad_hoc: 'Ad Hoc', routine: 'Routine' }

export default function ProjectListPage() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('active')
  const [category, setCategory] = useState('')
  const [customer, setCustomer] = useState('')
  const [unit, setUnit] = useState('')

  const list = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('work_items')
        .select('id, name, type, status, plan_start, plan_end, archived, category:categories(id, name), customer:customers(id, name), unit:org_units(id, code), pm:personnel!work_items_pm_id_fkey(id, full_name, nick_name)')
        .order('plan_start', { ascending: false, nullsFirst: false })
      if (error) throw error
      const { data: prog } = await supabase.from('v_work_item_progress').select('work_item_id, progress')
      const p = new Map((prog ?? []).map((r) => [r.work_item_id, r.progress]))
      return data.map((w) => ({ ...w, progress: p.get(w.id) ?? null }))
    },
  })

  const opts = useMemo(() => {
    const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])].sort()
    const d = list.data ?? []
    return {
      status: uniq(d.map((w) => w.status ?? undefined)),
      category: uniq(d.map((w) => w.category?.name)),
      customer: uniq(d.map((w) => w.customer?.name)),
      unit: uniq(d.map((w) => w.unit?.code)),
    }
  }, [list.data])

  const rows = useMemo(() => (list.data ?? []).filter((w) => {
    if (status === 'active' && (w.archived || w.status === 'Closed' || w.status === 'Canceled' || w.status === 'Dummy')) return false
    if (status !== 'active' && status !== 'all' && w.status !== status) return false
    if (category && w.category?.name !== category) return false
    if (customer && w.customer?.name !== customer) return false
    if (unit && w.unit?.code !== unit) return false
    if (q && !w.name.toLowerCase().includes(q.toLowerCase())) return false
    return true
  }), [list.data, q, status, category, customer, unit])

  const sel = 'rounded-full border border-line bg-surface px-4 py-2 text-sm'
  return (
    <div>
      <PageHeader eyebrow="Workspace" title="Projects" />
      <div className="mb-4 flex flex-wrap gap-2">
        <input placeholder="Search project" value={q} onChange={(e) => setQ(e.target.value)} className={sel + ' w-full sm:w-64'} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={sel}>
          <option value="active">Active</option><option value="all">All statuses</option>
          {opts.status.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={sel}>
          <option value="">All categories</option>{opts.category.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={customer} onChange={(e) => setCustomer(e.target.value)} className={sel}>
          <option value="">All customers</option>{opts.customer.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={unit} onChange={(e) => setUnit(e.target.value)} className={sel}>
          <option value="">All units</option>{opts.unit.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <Card>
        {list.isLoading ? <Loading /> : list.error ? <ErrorNote error={list.error} /> : !rows.length ? <Empty>No projects match.</Empty> : (
          <div className="overflow-x-auto">
            <p className="text-xs text-muted mb-2">{rows.length} items</p>
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr><th className="py-2 pr-3 font-medium">Name</th><th className="pr-3 font-medium">PM</th><th className="pr-3 font-medium">Unit</th><th className="pr-3 font-medium">Status</th><th className="pr-3 font-medium">Progress</th><th className="font-medium">Plan end</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((w) => (
                  <tr key={w.id}>
                    <td className="py-2 pr-3">
                      <Link to={`/projects/${w.id}`} className="font-medium hover:text-brand">{w.name}</Link>
                      <p className="text-muted">{[TYPE_LABEL[w.type] ?? w.type, w.category?.name, w.customer?.name].filter(Boolean).join(' · ')}</p>
                    </td>
                    <td className="pr-3">{w.pm?.nick_name || w.pm?.full_name || '–'}</td>
                    <td className="pr-3">{w.unit?.code ?? '–'}</td>
                    <td className="pr-3"><StatusBadge status={w.status} /></td>
                    <td className="pr-3"><ProgressBar value={w.progress} /></td>
                    <td className="whitespace-nowrap">{formatDate(w.plan_end)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
