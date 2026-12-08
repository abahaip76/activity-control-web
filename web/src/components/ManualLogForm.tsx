import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

/** Catatan manual untuk waktu lampau: maksimal 1 bulan ke belakang, wajib alasan. */
export default function ManualLogForm({ taskId, workItemId, onDone }: { taskId: string; workItemId: string | null; onDone?: () => void }) {
  const qc = useQueryClient()
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }))
  const [from, setFrom] = useState('08:00')
  const [to, setTo] = useState('09:00')
  const [activity, setActivity] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: async () => {
      const started = new Date(`${date}T${from}:00+07:00`)
      const ended = new Date(`${date}T${to}:00+07:00`)
      if (ended <= started) throw new Error('End time must be after start time.')
      const { error } = await supabase.from('time_logs').insert({
        task_id: taskId, work_item_id: workItemId, source: 'manual',
        started_at: started.toISOString(), ended_at: ended.toISOString(),
        activity: activity || null, manual_reason: reason,
      })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['time-logs'] })
      qc.invalidateQueries({ queryKey: ['time-stats'] })
      qc.invalidateQueries({ queryKey: ['task-my-minutes'] })
      setActivity(''); setReason(''); onDone?.()
    },
    onError: (e: Error) => setError(e.message),
  })

  function submit(e: FormEvent) { e.preventDefault(); setError(null); save.mutate() }
  const input = 'rounded-lg border border-line px-3 py-2 text-sm w-full'

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <label className="text-sm">Date<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={input} /></label>
      <label className="text-sm">From<input type="time" required value={from} onChange={(e) => setFrom(e.target.value)} className={input} /></label>
      <label className="text-sm">To<input type="time" required value={to} onChange={(e) => setTo(e.target.value)} className={input} /></label>
      <label className="text-sm sm:col-span-3">Activity<input value={activity} onChange={(e) => setActivity(e.target.value)} className={input} /></label>
      <label className="text-sm sm:col-span-3">Reason (required)<input required value={reason} onChange={(e) => setReason(e.target.value)} className={input} /></label>
      <div className="sm:col-span-3 flex items-center gap-3">
        <button disabled={save.isPending} className="rounded-lg bg-brand text-white px-4 py-2 text-sm font-medium disabled:opacity-60">Save time</button>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </form>
  )
}
