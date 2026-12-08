import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { formatDuration } from '../lib/format'
import { supabase } from '../lib/supabase'

/**
 * Timer sederhana untuk go live: Start membuat time log baru (source = timer),
 * Pause/Stop mengisi ended_at. Durasi dihitung dari timestamp server, bukan dari tick layar.
 * Pomodoro menyusul setelah go live.
 */
export default function TaskTimer({ taskId, workItemId, canLog }: { taskId: string; workItemId: string | null; canLog: boolean }) {
  const { me } = useAuth()
  const qc = useQueryClient()
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState<string | null>(null)

  const running = useQuery({
    queryKey: ['running-timer', me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('time_logs').select('id, started_at, task_id, task:tasks(id, name)')
        .eq('personnel_id', me!.id).is('ended_at', null).maybeSingle()
      if (error) throw error
      return data
    },
    refetchOnWindowFocus: true,
  })

  const done = useQuery({
    queryKey: ['task-my-minutes', taskId, me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase.from('v_time_log_minutes').select('minutes, running')
        .eq('task_id', taskId).eq('personnel_id', me!.id)
      if (error) throw error
      return data.filter((r) => !r.running).reduce((a, r) => a + (Number(r.minutes) || 0), 0)
    },
  })

  const isHere = running.data?.task_id === taskId
  const elsewhere = running.data && !isHere

  useEffect(() => {
    if (!isHere) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [isHere])

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['running-timer'] })
    qc.invalidateQueries({ queryKey: ['task-my-minutes'] })
    qc.invalidateQueries({ queryKey: ['time-stats'] })
    qc.invalidateQueries({ queryKey: ['time-logs'] })
  }

  const start = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('time_logs').insert({
        task_id: taskId, work_item_id: workItemId, source: 'timer', started_at: new Date().toISOString(),
      })
      if (error) throw error
    },
    onSuccess: refresh,
    onError: (e: Error) => setError(e.message),
  })

  const stop = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('time_logs').update({ ended_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: refresh,
    onError: (e: Error) => setError(e.message),
  })

  const runningSecs = isHere && running.data ? (now - new Date(running.data.started_at).getTime()) / 1000 : 0
  const workSecs = (done.data ?? 0) * 60 + runningSecs
  const busy = start.isPending || stop.isPending

  return (
    <div className="rounded-2xl bg-surface border border-line p-5">
      <p className="text-xs text-muted text-center">Work Time</p>
      <p className="text-4xl md:text-5xl font-semibold tabular-nums text-center tracking-tight">{formatDuration(workSecs)}</p>
      <p className="text-sm text-center text-muted mt-1">{isHere ? 'Running' : 'Ready'}</p>

      {elsewhere && (
        <p className="mt-3 text-sm text-center">Timer is running on <b>{running.data?.task?.name}</b>. Stop it first.</p>
      )}
      {!canLog && <p className="mt-3 text-sm text-center text-muted">Only the task PIC can log time on this task.</p>}

      <div className="mt-4 flex justify-center gap-2">
        {isHere ? (
          <button disabled={busy} onClick={() => { setError(null); stop.mutate(running.data!.id) }}
            className="rounded-lg bg-ink text-white px-5 py-2 font-medium disabled:opacity-60">Stop</button>
        ) : (
          <button disabled={busy || !!elsewhere || !canLog || running.isLoading} onClick={() => { setError(null); start.mutate() }}
            className="rounded-lg bg-brand text-white px-5 py-2 font-medium disabled:opacity-40">Start</button>
        )}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-danger text-center">{error}</p>}
    </div>
  )
}
