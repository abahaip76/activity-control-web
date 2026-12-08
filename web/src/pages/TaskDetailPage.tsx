import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import Attachments from '../components/Attachments'
import ManualLogForm from '../components/ManualLogForm'
import TaskTimer from '../components/TaskTimer'
import TimeLogTable from '../components/TimeLogTable'
import TimeStats from '../components/TimeStats'
import { Card, ErrorNote, Loading, PageHeader, ProgressBar, StatusBadge } from '../components/ui'
import { formatDate } from '../lib/format'
import { supabase, type Enums } from '../lib/supabase'

const STATUSES: Enums<'task_status'>[] = ['Not started', 'Waiting', 'In Progress', 'Doing', 'Done']

export default function TaskDetailPage() {
  const { id = '' } = useParams()
  const { me } = useAuth()
  const qc = useQueryClient()
  const [showManual, setShowManual] = useState(false)
  const [edit, setEdit] = useState<{ status: string; progress: string; remarks: string } | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const task = useQuery({
    queryKey: ['task', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks')
        .select('*, work_item:work_items(id, name), pic:personnel!tasks_pic_id_fkey(id, full_name, nick_name)')
        .eq('id', id).maybeSingle()
      if (error) throw error
      const { data: children } = await supabase.from('tasks').select('id, name, status, progress').eq('parent_id', id).order('name')
      const parent = data?.parent_id
        ? (await supabase.from('tasks').select('id, name').eq('id', data.parent_id).maybeSingle()).data
        : null
      return data ? { ...data, parent, children: children ?? [] } : null
    },
  })

  const save = useMutation({
    mutationFn: async () => {
      const pct = Number(edit!.progress)
      if (Number.isNaN(pct) || pct < 0 || pct > 100) throw new Error('Progress must be 0 to 100.')
      const { error } = await supabase.from('tasks').update({
        status: edit!.status as Enums<'task_status'>, progress: pct / 100, remarks: edit!.remarks || null,
      }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => { setEdit(null); qc.invalidateQueries({ queryKey: ['task', id] }); qc.invalidateQueries({ queryKey: ['my-tasks'] }) },
    onError: (e: Error) => setSaveError(e.message),
  })

  if (task.isLoading) return <Loading />
  if (task.error) return <ErrorNote error={task.error} />
  const t = task.data
  if (!t) return <PageHeader title="Task not found or you have no access" />

  const isPic = t.pic_id === me?.id
  const input = 'rounded-lg border border-line px-3 py-2 text-sm w-full'

  return (
    <div>
      <nav className="text-sm text-muted mb-2">
        <Link to="/projects" className="text-brand">Projects</Link> / <Link to={`/projects/${t.work_item?.id}`} className="text-brand">{t.work_item?.name}</Link>
        {t.parent && <> / <Link to={`/tasks/${t.parent.id}`} className="text-brand">{t.parent.name}</Link></>}
      </nav>
      <PageHeader eyebrow="Task" title={t.name}>
        {!edit && <button onClick={() => { setSaveError(null); setEdit({ status: t.status ?? 'Not started', progress: String(Math.round((Number(t.progress) || 0) * 100)), remarks: t.remarks ?? '' }) }}
          className="rounded-lg border border-line bg-surface px-4 py-2 text-sm">Update</button>}
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4 min-w-0 order-2 lg:order-1">
          <Card title="Details">
            {edit ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">Status
                  <select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })} className={input}>
                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </label>
                <label className="text-sm">Progress (%)
                  <input type="number" min={0} max={100} value={edit.progress} onChange={(e) => setEdit({ ...edit, progress: e.target.value })} className={input} />
                </label>
                <label className="text-sm sm:col-span-2">Remarks
                  <textarea rows={3} value={edit.remarks} onChange={(e) => setEdit({ ...edit, remarks: e.target.value })} className={input} />
                </label>
                <div className="sm:col-span-2 flex items-center gap-3">
                  <button onClick={() => save.mutate()} disabled={save.isPending} className="rounded-lg bg-brand text-white px-4 py-2 text-sm font-medium disabled:opacity-60">Save</button>
                  <button onClick={() => setEdit(null)} className="text-sm text-muted">Cancel</button>
                  {saveError && <p role="alert" className="text-sm text-danger">{saveError}</p>}
                </div>
              </div>
            ) : (
              <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-sm">
                <dt className="text-muted">PIC</dt><dd>{t.pic?.nick_name || t.pic?.full_name || '–'}</dd>
                <dt className="text-muted">Status</dt><dd><StatusBadge status={t.status} /></dd>
                <dt className="text-muted">Progress</dt><dd><ProgressBar value={t.progress} /></dd>
                <dt className="text-muted">Priority</dt><dd>{t.priority ?? '–'}</dd>
                <dt className="text-muted">Weight</dt><dd>{t.weight ?? '–'}</dd>
                <dt className="text-muted">Period</dt><dd>{formatDate(t.task_start)} – {formatDate(t.task_end)}</dd>
                <dt className="text-muted">Remarks</dt><dd className="whitespace-pre-wrap">{t.remarks || '–'}</dd>
              </dl>
            )}
          </Card>

          {!!t.children.length && (
            <Card title={`Subtasks (${t.children.length})`}>
              <ul className="divide-y divide-line text-sm">
                {t.children.map((c) => (
                  <li key={c.id} className="py-2 flex justify-between gap-3">
                    <Link to={`/tasks/${c.id}`} className="hover:text-brand">{c.name}</Link>
                    <span className="flex gap-3 items-center"><StatusBadge status={c.status} /><ProgressBar value={c.progress} /></span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <TimeStats taskId={id} />
          <Card title="Time Log"><TimeLogTable taskId={id} /></Card>
          <Card title="Files"><Attachments table="tasks" id={id} /></Card>
        </div>

        {/* Di HP timer tampil paling atas karena itu yang paling sering dipakai. */}
        <div className="space-y-4 min-w-0 order-1 lg:order-2">
          <TaskTimer taskId={id} workItemId={t.work_item_id} canLog={isPic} />
          {isPic && (
            <Card>
              <button onClick={() => setShowManual((v) => !v)} className="text-sm text-brand">
                {showManual ? 'Hide manual entry' : 'Add past time manually'}
              </button>
              {showManual && <div className="mt-3"><ManualLogForm taskId={id} workItemId={t.work_item_id} onDone={() => setShowManual(false)} /></div>}
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
