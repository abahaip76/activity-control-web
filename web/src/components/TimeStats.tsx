import { useTimeStats } from '../hooks/useTimeStats'
import { minutesToDuration } from '../lib/format'
import { Stat } from './ui'

export default function TimeStats(props: { taskId?: string; workItemId?: string; personnelId?: string }) {
  const { data } = useTimeStats(props)
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      <Stat hero label="Last 7 Days" value={data ? minutesToDuration(data.d7) : "–"} caption="Work time" />
      <Stat tone={0} label="Last 28 Days" value={data ? minutesToDuration(data.d28) : '–'} />
      <Stat tone={1} label="Total Work Time" value={data ? minutesToDuration(data.total) : '–'} />
    </div>
  )
}
