import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Pengelola (PM, Head) membuat task langsung. Anggota lain mengajukan usulan
 * yang harus disetujui PM atau Head. Database tetap memeriksa haknya.
 */
export default function NewTaskForm({ workItemId, direct, onDone }: { workItemId: string; direct: boolean; onDone: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({ name: '', pic: '', start: '', end: '', weight: '1', parent: '', note: '' })
  const [error, setError] = useState<string | null>(null)

  const people = useQuery({
    queryKey: ['wi-team-options', workItemId],
    queryFn: async () => {
      const { data } = await supabase.from('work_item_members').select('person:personnel(id, full_name)').eq('work_item_id', workItemId)
      return (data ?? []).map((m) => m.person).filter((p): p is NonNullable<typeof p> => !!p)
    },
  })
  const parents = useQuery({
    queryKey: ['wi-parent-options', workItemId],
    queryFn: async () => (await supabase.from('tasks').select('id, name').eq('work_item_id', workItemId).is('parent_id', null).order('name')).data ?? [],
  })

  const save = useMutation({
    mutationFn: async () => {
      const weight = f.weight === '' ? null : Number(f.weight)
      if (direct) {
        const { error } = await supabase.from('tasks').insert({
          work_item_id: workItemId, name: f.name, pic_id: f.pic || null, task_start: f.start || null,
          task_end: f.end || null, weight, parent_id: f.parent || null, status: 'Not started', progress: 0,
        })
        if (error) throw error
      } else {
        const { error } = await supabase.from('task_requests').insert({
          work_item_id: workItemId, proposed_name: f.name, proposed_pic_id: f.pic || null,
          proposed_task_start: f.start || null, proposed_task_end: f.end || null, proposed_weight: weight,
          proposed_parent_id: f.parent || null, note: f.note || null, status: 'submitted',
        })
        if (error) throw error
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['wi-tasks', workItemId] })
      qc.invalidateQueries({ queryKey: ['my-requests'] })
      onDone()
    },
    onError: (e: Error) => setError(e.message),
  })

  function submit(e: FormEvent) { e.preventDefault(); setError(null); save.mutate() }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm sm:col-span-2">Task name<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="field" /></label>
      <label className="text-sm">PIC
        <select value={f.pic} onChange={(e) => setF({ ...f, pic: e.target.value })} className="field">
          <option value="">–</option>
          {people.data?.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select>
      </label>
      <label className="text-sm">Parent task
        <select value={f.parent} onChange={(e) => setF({ ...f, parent: e.target.value })} className="field">
          <option value="">None</option>
          {parents.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="text-sm">Start<input type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} className="field" /></label>
      <label className="text-sm">Due<input type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} className="field" /></label>
      <label className="text-sm">Weight<input type="number" min={0} step="any" value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} className="field" /></label>
      {!direct && <label className="text-sm sm:col-span-2">Note for reviewer<input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className="field" /></label>}
      <div className="sm:col-span-2 flex items-center gap-3">
        <button disabled={save.isPending} className="btn-primary">{direct ? 'Create task' : 'Submit proposal'}</button>
        <button type="button" onClick={onDone} className="link-btn text-muted">Cancel</button>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </div>
    </form>
  )
}
