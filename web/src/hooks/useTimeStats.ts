import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

/** Last 7 Days, Last 28 Days dan Total Work Time (menit) dari v_time_log_minutes. */
export function useTimeStats(filter: { taskId?: string; workItemId?: string; personnelId?: string }) {
  return useQuery({
    queryKey: ['time-stats', filter],
    queryFn: async () => {
      let q = supabase.from('v_time_log_minutes').select('started_at, minutes')
      if (filter.taskId) q = q.eq('task_id', filter.taskId)
      if (filter.workItemId) q = q.eq('work_item_id', filter.workItemId)
      if (filter.personnelId) q = q.eq('personnel_id', filter.personnelId)
      const { data, error } = await q
      if (error) throw error
      const now = Date.now()
      const day = 86_400_000
      let d7 = 0, d28 = 0, total = 0
      for (const r of data) {
        const m = Number(r.minutes) || 0
        const t = r.started_at ? new Date(r.started_at).getTime() : 0
        total += m
        if (now - t <= 7 * day) d7 += m
        if (now - t <= 28 * day) d28 += m
      }
      return { d7, d28, total }
    },
  })
}
