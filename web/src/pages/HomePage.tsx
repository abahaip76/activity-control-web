import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Card, Empty, ErrorNote, Loading, PageHeader, StatusBadge, DueChip } from '../components/ui'
import { formatDate, formatDateTime, todayJakarta } from '../lib/format'
import { supabase } from '../lib/supabase'

export default function HomePage() {
  const { me } = useAuth()
  const today = todayJakarta()

  const tasks = useQuery({
    queryKey: ['home-tasks', me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tasks')
        .select('id, name, status, task_end, priority, work_item:work_items(id, name)')
        .eq('pic_id', me!.id).neq('status', 'Done')
        .order('task_end', { ascending: true, nullsFirst: false }).limit(50)
      if (error) throw error
      return data
    },
  })

  const running = useQuery({
    queryKey: ['running-timer', me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('time_logs').select('id, started_at, task:tasks(id, name)')
        .eq('personnel_id', me!.id).is('ended_at', null).maybeSingle()
      if (error) throw error
      return data
    },
  })

  const pending = useQuery({
    queryKey: ['pending-requests'],
    enabled: !!me,
    queryFn: async () => {
      // RLS hanya mengembalikan usulan yang boleh dibaca; yang bukan milik saya berarti menunggu review saya.
      const { data, error } = await supabase
        .from('task_requests').select('id, proposed_name, submitted_at, work_item:work_items(id, name)')
        .eq('status', 'submitted').neq('requested_by', me!.id).limit(20)
      if (error) throw error
      return data
    },
  })

  const overdue = (tasks.data ?? []).filter((t) => t.task_end && t.task_end < today)
  const active = (tasks.data ?? []).filter((t) => !(t.task_end && t.task_end < today))

  return (
    <div>
      <PageHeader eyebrow="Home" title={`Hello, ${me?.nick_name || me?.full_name || ''}`} />

      {running.data && (
        <Card className="mb-4 border-brand">
          <p className="text-sm">Timer running on <Link className="font-medium text-brand" to={`/tasks/${running.data.task?.id}`}>{running.data.task?.name}</Link> since {formatDateTime(running.data.started_at)}</p>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Overdue (${overdue.length})`}>
          {tasks.isLoading ? <Loading /> : tasks.error ? <ErrorNote error={tasks.error} /> :
            overdue.length ? <TaskList rows={overdue} /> : <Empty>Nothing overdue.</Empty>}
        </Card>
        <Card title={`My active tasks (${active.length})`}>
          {tasks.isLoading ? <Loading /> : active.length ? <TaskList rows={active.slice(0, 10)} /> : <Empty>No active tasks.</Empty>}
          {active.length > 10 && <Link to="/my-tasks" className="mt-3 inline-block text-sm text-brand">See all</Link>}
        </Card>
        {!!pending.data?.length && (
          <Card title={`Waiting for your review (${pending.data.length})`} className="lg:col-span-2">
            <ul className="divide-y divide-line">
              {pending.data.map((r) => (
                <li key={r.id} className="py-2 text-sm flex justify-between gap-3">
                  <span>{r.proposed_name} <span className="text-muted">· {r.work_item?.name}</span></span>
                  <span className="text-muted">{formatDate(r.submitted_at)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  )
}

type Row = { id: string; name: string; status: string | null; task_end: string | null; work_item: { id: string; name: string } | null }

function TaskList({ rows }: { rows: Row[] }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((t) => (
        <li key={t.id} className="py-2 flex items-center justify-between gap-3 text-sm">
          <div className="min-w-0">
            <Link to={`/tasks/${t.id}`} className="font-medium hover:text-brand">{t.name}</Link>
            <p className="text-muted truncate">{t.work_item?.name}</p>
          </div>
          <div className="text-right shrink-0">
            <StatusBadge status={t.status} />
            <div className="mt-1"><DueChip date={t.task_end} done={t.status === 'Done'} /></div>
          </div>
        </li>
      ))}
    </ul>
  )
}
