import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { formatDateTime, minutesToDuration } from '../lib/format'
import { supabase } from '../lib/supabase'
import { Empty, ErrorNote, Loading } from './ui'

const toLocalInput = (iso: string) =>
  new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 16).replace(' ', 'T')

/** Daftar time log task atau project. Koreksi lewat RPC correct_time_log; database yang memutuskan boleh atau tidak. */
export default function TimeLogTable({ taskId, workItemId }: { taskId?: string; workItemId?: string }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState({ start: '', end: '', reason: '' })
  const [error, setError] = useState<string | null>(null)

  const logs = useQuery({
    queryKey: ['time-logs', taskId, workItemId],
    queryFn: async () => {
      let q = supabase.from('time_logs')
        .select('id, started_at, ended_at, source, activity, personnel_id, person:personnel!time_logs_personnel_id_fkey(full_name, nick_name), task:tasks!time_logs_task_id_fkey(id, name)')
        .order('started_at', { ascending: false }).limit(200)
      if (taskId) q = q.eq('task_id', taskId)
      if (workItemId) {
        // Sebagian besar log hanya menunjuk task; view sudah menggabungkan work item dari task.
        const { data: ids, error } = await supabase.from('v_time_log_minutes').select('id')
          .eq('work_item_id', workItemId).order('started_at', { ascending: false }).limit(200)
        if (error) throw error
        if (!ids.length) return []
        q = q.in('id', ids.map((r) => r.id!))
      }
      const { data, error } = await q
      if (error) throw error
      return data
    },
  })

  const correct = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('correct_time_log', {
        p_log: id,
        p_start: new Date(form.start + ':00+07:00').toISOString(),
        p_end: new Date(form.end + ':00+07:00').toISOString(),
        p_reason: form.reason,
      })
      if (error) throw error
    },
    onSuccess: () => {
      setEditing(null)
      qc.invalidateQueries({ queryKey: ['time-logs'] })
      qc.invalidateQueries({ queryKey: ['time-stats'] })
    },
    onError: (e: Error) => setError(e.message),
  })

  if (logs.isLoading) return <Loading />
  if (logs.error) return <ErrorNote error={logs.error} />
  if (!logs.data?.length) return <Empty>No time logged yet.</Empty>

  const mins = (a: string, b: string | null) => ((b ? new Date(b).getTime() : Date.now()) - new Date(a).getTime()) / 60000
  const input = 'rounded-lg border border-line px-2 py-1 text-sm'

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted">
          <tr><th className="py-2 pr-3 font-medium">Start</th><th className="pr-3 font-medium">Person</th>{!taskId && <th className="pr-3 font-medium">Task</th>}<th className="pr-3 font-medium">Activity</th><th className="pr-3 font-medium text-right">Duration</th><th /></tr>
        </thead>
        <tbody className="divide-y divide-line">
          {logs.data.map((l) => (
            <tr key={l.id} className="align-top">
              <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(l.started_at)}{l.source === 'manual' && <span className="ml-1 text-xs text-muted">manual</span>}</td>
              <td className="pr-3">{l.person?.nick_name || l.person?.full_name}</td>
              {!taskId && <td className="pr-3">{l.task?.name ?? '–'}</td>}
              <td className="pr-3">
                {l.activity ?? ''}
                {editing === l.id && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <input type="datetime-local" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} className={input} />
                    <input type="datetime-local" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} className={input} />
                    <input placeholder="Reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={input + ' min-w-48'} />
                    <button onClick={() => { setError(null); correct.mutate(l.id) }} disabled={!form.reason || correct.isPending}
                      className="rounded-lg bg-brand text-white px-3 py-1 text-sm disabled:opacity-50">Save</button>
                    <button onClick={() => setEditing(null)} className="text-sm text-muted">Cancel</button>
                    {error && <p role="alert" className="w-full text-danger">{error}</p>}
                  </div>
                )}
              </td>
              <td className="pr-3 text-right tabular-nums">{l.ended_at ? minutesToDuration(mins(l.started_at, l.ended_at)) : 'running'}</td>
              <td className="text-right">
                {l.ended_at && editing !== l.id && (
                  <button className="text-xs text-brand" onClick={() => {
                    setEditing(l.id); setError(null)
                    setForm({ start: toLocalInput(l.started_at), end: toLocalInput(l.ended_at!), reason: '' })
                  }}>Correct</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
