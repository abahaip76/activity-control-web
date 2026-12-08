import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Card, Empty, ErrorNote, Loading, PageHeader, ProgressBar, StatusBadge, DueChip } from '../components/ui'
import { minutesToDuration } from '../lib/format'
import { supabase, type Enums } from '../lib/supabase'

const STATUSES: Enums<'task_status'>[] = ['Not started', 'Waiting', 'In Progress', 'Doing', 'Done']

export default function MyTasksPage() {
  const { me } = useAuth()
  const [status, setStatus] = useState<string>('open')
  const [q, setQ] = useState('')

  const tasks = useQuery({
    queryKey: ['my-tasks', me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tasks')
        .select('id, name, status, progress, task_end, priority, work_item:work_items(id, name)')
        .eq('pic_id', me!.id).order('task_end', { ascending: false, nullsFirst: false })
      if (error) throw error
      const ids = data.map((t) => t.id)
      const time = ids.length
        ? (await supabase.from('v_task_time').select('task_id, minutes_last_7d, total_minutes').in('task_id', ids)).data ?? []
        : []
      const byTask = new Map(time.map((r) => [r.task_id, r]))
      return data.map((t) => ({ ...t, time: byTask.get(t.id) }))
    },
  })

  const rows = useMemo(() => (tasks.data ?? []).filter((t) =>
    (status === 'all' || (status === 'open' ? t.status !== 'Done' : t.status === status)) &&
    (!q || (t.name + ' ' + (t.work_item?.name ?? '')).toLowerCase().includes(q.toLowerCase())),
  ), [tasks.data, status, q])

  return (
    <div>
      <PageHeader eyebrow="My Work" title="My Tasks" />
      <div className="mb-4 flex flex-wrap gap-2">
        <input placeholder="Search task or project" value={q} onChange={(e) => setQ(e.target.value)}
          className="rounded-full border border-line bg-surface px-4 py-2 text-sm w-full sm:w-72" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-full border border-line bg-surface px-4 py-2 text-sm">
          <option value="open">Not done</option>
          <option value="all">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <Card>
        {tasks.isLoading ? <Loading /> : tasks.error ? <ErrorNote error={tasks.error} /> : !rows.length ? <Empty>No tasks match.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr><th className="py-2 pr-3 font-medium">Task</th><th className="pr-3 font-medium">Status</th><th className="pr-3 font-medium">Progress</th><th className="pr-3 font-medium">Due</th><th className="font-medium text-right">Last 7 Days</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-3">
                      <Link to={`/tasks/${t.id}`} className="font-medium hover:text-brand">{t.name}</Link>
                      <p className="text-muted"><Link to={`/projects/${t.work_item?.id}`}>{t.work_item?.name}</Link></p>
                    </td>
                    <td className="pr-3"><StatusBadge status={t.status} /></td>
                    <td className="pr-3"><ProgressBar value={t.progress} /></td>
                    <td className="pr-3"><DueChip date={t.task_end} done={t.status === 'Done'} /></td>
                    <td className="text-right tabular-nums">{minutesToDuration(t.time?.minutes_last_7d)}</td>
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
