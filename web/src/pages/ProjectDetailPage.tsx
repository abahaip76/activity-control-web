import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { isHead, useAuth } from '../auth/AuthProvider'
import Attachments from '../components/Attachments'
import NewTaskForm from '../components/NewTaskForm'
import TimeLogTable from '../components/TimeLogTable'
import TimeStats from '../components/TimeStats'
import { Card, Empty, ErrorNote, Loading, PageHeader, ProgressBar, StatusBadge, DueChip } from '../components/ui'
import { formatDate } from '../lib/format'
import { supabase } from '../lib/supabase'

const TABS = ['Overview', 'Tasks', 'Time Log', 'Activity Progress', 'Checklist', 'Notes', 'PICA', 'Files', 'Team'] as const
type Tab = (typeof TABS)[number]

export default function ProjectDetailPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t === params.get('tab')) ?? 'Overview') as Tab

  const wi = useQuery({
    queryKey: ['work-item', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('work_items')
        .select('*, category:categories(name), customer:customers(name), unit:org_units(code, name), pm:personnel!work_items_pm_id_fkey(id, full_name, nick_name)')
        .eq('id', id).maybeSingle()
      if (error) throw error
      const { data: prog } = await supabase.from('v_work_item_progress').select('*').eq('work_item_id', id).maybeSingle()
      return data ? { ...data, prog } : null
    },
  })

  if (wi.isLoading) return <Loading />
  if (wi.error) return <ErrorNote error={wi.error} />
  const w = wi.data
  if (!w) return <PageHeader title="Project not found or you have no access" />

  return (
    <div>
      <nav className="text-sm text-muted mb-2"><Link to="/projects" className="text-brand">Projects</Link> / {w.name}</nav>
      <PageHeader eyebrow={w.unit?.code ?? "Project"} title={w.name} meta={<StatusBadge status={w.status} />} />
      <p className="-mt-4 mb-6 text-sm text-muted">{[w.category?.name, w.customer?.name].filter(Boolean).join(' · ')}</p>

      <TimeStats workItemId={id} />

      <div className="mt-6 mb-4 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setParams({ tab: t }, { replace: true })}
            className={'whitespace-nowrap px-3 py-2.5 text-sm -mb-px border-b-2 ' + (tab === t ? 'border-ink font-semibold' : 'border-transparent text-muted hover:text-ink')}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Overview">
            <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-sm">
              <dt className="text-muted">Status</dt><dd><StatusBadge status={w.status} /></dd>
              <dt className="text-muted">Project Manager</dt><dd>{w.pm?.nick_name || w.pm?.full_name || '–'}</dd>
              <dt className="text-muted">Unit</dt><dd>{w.unit?.code ?? '–'}</dd>
              <dt className="text-muted">Plan</dt><dd>{formatDate(w.plan_start)} – {formatDate(w.plan_end)}</dd>
              <dt className="text-muted">Actual</dt><dd>{w.actual_start ? `${formatDate(w.actual_start)} – ${w.actual_end ? formatDate(w.actual_end) : 'ongoing'}` : '–'}</dd>
              <dt className="text-muted">Priority</dt><dd>{w.priority ?? '–'}</dd>
            </dl>
            {w.description && <p className="mt-4 text-sm whitespace-pre-wrap">{w.description}</p>}
          </Card>
          <Card title="Project Progress">
            <p className="text-4xl font-semibold">{w.prog?.progress == null ? '–' : Math.round(Number(w.prog.progress) * 100) + '%'}</p>
            <p className="text-sm text-muted mt-1">
              {w.progress_type === 'manual' ? 'Manual' : w.progress_type === 'status' ? 'Share of tasks done' : 'Weighted task progress'}
              {w.prog?.task_count != null && ` · ${w.prog.task_count} tasks`}
            </p>
          </Card>
        </div>
      )}
      {tab === 'Tasks' && <TasksTab id={id} pmId={w.pm_id} />}
      {tab === 'Time Log' && <Card><TimeLogTable workItemId={id} /></Card>}
      {tab === 'Activity Progress' && <ProgressTab id={id} />}
      {tab === 'Checklist' && <ChecklistTab id={id} />}
      {tab === 'Notes' && <NotesTab id={id} />}
      {tab === 'PICA' && <PicaTab id={id} />}
      {tab === 'Files' && <Card><Attachments table="work_items" id={id} /></Card>}
      {tab === 'Team' && <TeamTab id={id} />}
    </div>
  )
}

function TasksTab({ id, pmId }: { id: string; pmId: string | null }) {
  const { me, roles } = useAuth()
  const [adding, setAdding] = useState(false)
  // Perkiraan di sisi tampilan saja; hak sebenarnya diperiksa database.
  const manager = pmId === me?.id || isHead(roles)
  const q = useQuery({
    queryKey: ['wi-tasks', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks')
        .select('id, name, status, progress, weight, task_end, parent_id, pic:personnel!tasks_pic_id_fkey(full_name, nick_name)')
        .eq('work_item_id', id).order('task_start', { ascending: true, nullsFirst: false })
      if (error) throw error
      return data
    },
  })
  if (q.isLoading) return <Loading />
  if (q.error) return <ErrorNote error={q.error} />
  const action = !adding && (
    <button onClick={() => setAdding(true)} className="btn-primary">{manager ? '+ New task' : '+ Propose task'}</button>
  )
  return (
    <Card title={`${q.data?.length ?? 0} tasks`} action={action}>
      {adding && <div className="mb-6"><NewTaskForm workItemId={id} direct={manager} onDone={() => setAdding(false)} /></div>}
      {!q.data?.length ? <Empty>No tasks.</Empty> : (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-muted"><tr><th className="py-2 pr-3 font-medium">Task</th><th className="pr-3 font-medium">PIC</th><th className="pr-3 font-medium">Status</th><th className="pr-3 font-medium">Progress</th><th className="pr-3 font-medium">Weight</th><th className="font-medium">Due</th></tr></thead>
          <tbody className="divide-y divide-line">
            {q.data.map((t) => (
              <tr key={t.id}>
                <td className={'py-2 pr-3 ' + (t.parent_id ? 'pl-4' : '')}><Link to={`/tasks/${t.id}`} className="hover:text-brand">{t.name}</Link></td>
                <td className="pr-3">{t.pic?.nick_name || t.pic?.full_name || '–'}</td>
                <td className="pr-3"><StatusBadge status={t.status} /></td>
                <td className="pr-3"><ProgressBar value={t.progress} /></td>
                <td className="pr-3">{t.weight ?? '–'}</td>
                <td><DueChip date={t.task_end} done={t.status === 'Done'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </Card>
  )
}

function ProgressTab({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['wi-progress', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('progress_reports').select('id, report_date, progress, note, mh_last_7d')
        .eq('work_item_id', id).order('report_date', { ascending: false })
      if (error) throw error
      return data
    },
  })
  if (q.isLoading) return <Loading />
  if (q.error) return <ErrorNote error={q.error} />
  if (!q.data?.length) return <Card><Empty>No progress reports.</Empty></Card>
  return (
    <Card>
      <ul className="divide-y divide-line text-sm">
        {q.data.map((r) => (
          <li key={r.id} className="py-3">
            <div className="flex justify-between gap-3"><span className="font-medium">{formatDate(r.report_date)}</span><ProgressBar value={r.progress} /></div>
            {r.note && <p className="mt-1 whitespace-pre-wrap text-ink/80">{r.note}</p>}
          </li>
        ))}
      </ul>
    </Card>
  )
}

function ChecklistTab({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['wi-checklist', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('checklist_items')
        .select('id, code, title, status, checklist_group, date_provided, remarks').eq('work_item_id', id).order('code')
      if (error) throw error
      return data
    },
  })
  if (q.isLoading) return <Loading />
  if (q.error) return <ErrorNote error={q.error} />
  if (!q.data?.length) return <Card><Empty>No checklist items.</Empty></Card>
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-muted"><tr><th className="py-2 pr-3 font-medium">Item</th><th className="pr-3 font-medium">Group</th><th className="pr-3 font-medium">Status</th><th className="font-medium">Provided</th></tr></thead>
          <tbody className="divide-y divide-line">
            {q.data.map((c) => (
              <tr key={c.id}><td className="py-2 pr-3">{c.code && <span className="text-muted mr-1">{c.code}</span>}{c.title}</td><td className="pr-3">{c.checklist_group ?? '–'}</td><td className="pr-3"><StatusBadge status={c.status} /></td><td className="whitespace-nowrap">{formatDate(c.date_provided)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function NotesTab({ id }: { id: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const q = useQuery({
    queryKey: ['wi-notes', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('note_links')
        .select('note:notes(id, subject, category, note_date, body_md, visibility)').eq('work_item_id', id)
      if (error) throw error
      return data.map((r) => r.note).filter((n): n is NonNullable<typeof n> => !!n)
        .sort((a, b) => (b.note_date ?? '').localeCompare(a.note_date ?? ''))
    },
  })
  if (q.isLoading) return <Loading />
  if (q.error) return <ErrorNote error={q.error} />
  if (!q.data?.length) return <Card><Empty>No notes.</Empty></Card>
  return (
    <Card>
      <ul className="divide-y divide-line text-sm">
        {q.data.map((n) => (
          <li key={n.id} className="py-3">
            <button onClick={() => setOpen(open === n.id ? null : n.id)} className="w-full text-left flex justify-between gap-3">
              <span className="font-medium">{n.subject}</span>
              <span className="text-muted shrink-0">{[n.category, formatDate(n.note_date)].filter(Boolean).join(' · ')}</span>
            </button>
            {open === n.id && (
              <div className="mt-3 prose-sm max-w-none [&_a]:text-brand [&_table]:text-xs [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_p]:my-2">
                {n.body_md ? <Markdown remarkPlugins={[remarkGfm]}>{n.body_md}</Markdown> : <Empty>Empty note.</Empty>}
                <div className="mt-3"><Attachments table="notes" id={n.id} /></div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}

function PicaTab({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['wi-pica', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('pica_work_items')
        .select('pica:pica(id, seq_no, problem_description, follow_up_action, status, due_date, pic_uic)').eq('work_item_id', id)
      if (error) throw error
      return data.map((r) => r.pica).filter((p): p is NonNullable<typeof p> => !!p).sort((a, b) => (a.seq_no ?? 0) - (b.seq_no ?? 0))
    },
  })
  if (q.isLoading) return <Loading />
  if (q.error) return <ErrorNote error={q.error} />
  if (!q.data?.length) return <Card><Empty>No PICA.</Empty></Card>
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-muted"><tr><th className="py-2 pr-3 font-medium">#</th><th className="pr-3 font-medium">Problem</th><th className="pr-3 font-medium">Follow-up</th><th className="pr-3 font-medium">PIC</th><th className="pr-3 font-medium">Status</th><th className="font-medium">Due</th></tr></thead>
          <tbody className="divide-y divide-line align-top">
            {q.data.map((p) => (
              <tr key={p.id}><td className="py-2 pr-3">{p.seq_no ?? ''}</td><td className="pr-3 whitespace-pre-wrap">{p.problem_description}</td><td className="pr-3 whitespace-pre-wrap">{p.follow_up_action ?? ''}</td><td className="pr-3">{p.pic_uic ?? ''}</td><td className="pr-3"><StatusBadge status={p.status} /></td><td className="whitespace-nowrap">{formatDate(p.due_date)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function TeamTab({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['wi-team', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('work_item_members')
        .select('role, person:personnel(id, full_name, nick_name)').eq('work_item_id', id)
      if (error) throw error
      return data
    },
  })
  if (q.isLoading) return <Loading />
  if (q.error) return <ErrorNote error={q.error} />
  if (!q.data?.length) return <Card><Empty>No members.</Empty></Card>
  return (
    <Card>
      <ul className="divide-y divide-line text-sm">
        {q.data.map((m) => (
          <li key={m.person?.id} className="py-2 flex justify-between">
            <Link to={`/personnel/${m.person?.id}`} className="hover:text-brand">{m.person?.full_name}</Link>
            <span className="text-muted">{m.role === 'pm' ? 'Project Manager' : 'Member'}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
