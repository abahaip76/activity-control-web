import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Card, Empty, ErrorNote, Loading, PageHeader, StatusBadge } from '../components/ui'
import { formatDate } from '../lib/format'
import { supabase } from '../lib/supabase'

const STATUS_TEXT: Record<string, string> = { draft: 'Draft', submitted: 'Submitted', approved: 'Approved', returned: 'Returned', rejected: 'Rejected' }

const SELECT = 'id, proposed_name, proposed_task_end, note, status, submitted_at, review_note, version, created_task_id, work_item:work_items(id, name), requester:personnel!task_requests_requested_by_fkey(full_name, nick_name), pic:personnel!task_requests_proposed_pic_id_fkey(full_name, nick_name)'

export default function RequestsPage() {
  const { me } = useAuth()
  const qc = useQueryClient()
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  const toReview = useQuery({
    queryKey: ['requests-to-review', me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase.from('task_requests').select(SELECT)
        .eq('status', 'submitted').neq('requested_by', me!.id).order('submitted_at')
      if (error) throw error
      return data
    },
  })

  const mine = useQuery({
    queryKey: ['my-requests', me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase.from('task_requests').select(SELECT)
        .eq('requested_by', me!.id).order('created_at', { ascending: false }).limit(50)
      if (error) throw error
      return data
    },
  })

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['requests-to-review'] })
    qc.invalidateQueries({ queryKey: ['my-requests'] })
    qc.invalidateQueries({ queryKey: ['pending-requests'] })
  }

  const review = useMutation({
    mutationFn: async ({ id, decision }: { id: string; decision: 'approve' | 'return' | 'reject' }) => {
      const { error } = await supabase.rpc('review_task_request', { p_request: id, p_decision: decision, p_note: notes[id] || undefined })
      if (error) throw error
    },
    onSuccess: refresh,
    onError: (e: Error) => setError(e.message),
  })

  const resubmit = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('task_requests').update({ status: 'submitted' }).eq('id', id)
      if (error) throw error
    },
    onSuccess: refresh,
    onError: (e: Error) => setError(e.message),
  })

  return (
    <div>
      <PageHeader eyebrow="Workspace" title="Requests & Time" />
      {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}

      <div className="space-y-4">
        <Card title={`Waiting for your review (${toReview.data?.length ?? 0})`}>
          {toReview.isLoading ? <Loading /> : toReview.error ? <ErrorNote error={toReview.error} /> : !toReview.data?.length ? <Empty>Nothing to review.</Empty> : (
            <ul className="divide-y divide-line">
              {toReview.data.map((r) => (
                <li key={r.id} className="py-4">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <p className="font-semibold">{r.proposed_name}</p>
                      <p className="text-sm text-muted">
                        <Link to={`/projects/${r.work_item?.id}`} className="hover:text-brand">{r.work_item?.name}</Link>
                        {' · '}by {r.requester?.nick_name || r.requester?.full_name}
                        {r.pic && <> · PIC {r.pic.nick_name || r.pic.full_name}</>}
                        {r.proposed_task_end && <> · due {formatDate(r.proposed_task_end)}</>}
                      </p>
                      {r.note && <p className="text-sm mt-1">{r.note}</p>}
                    </div>
                    <span className="text-xs text-muted">{formatDate(r.submitted_at)}{r.version > 1 && ` · v${r.version}`}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input placeholder="Note (required to return or reject)" value={notes[r.id] ?? ''}
                      onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} className="field sm:max-w-sm" />
                    <button disabled={review.isPending} onClick={() => { setError(null); review.mutate({ id: r.id, decision: 'approve' }) }} className="btn-primary">Approve</button>
                    <button disabled={review.isPending || !notes[r.id]} onClick={() => { setError(null); review.mutate({ id: r.id, decision: 'return' }) }} className="btn-secondary disabled:opacity-40">Return</button>
                    <button disabled={review.isPending || !notes[r.id]} onClick={() => { setError(null); review.mutate({ id: r.id, decision: 'reject' }) }} className="btn-secondary text-danger disabled:opacity-40">Reject</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="My proposals">
          {mine.isLoading ? <Loading /> : mine.error ? <ErrorNote error={mine.error} /> : !mine.data?.length ? <Empty>You have not proposed any task. Use “Propose task” on a project.</Empty> : (
            <ul className="divide-y divide-line text-sm">
              {mine.data.map((r) => (
                <li key={r.id} className="py-3 flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-medium">{r.created_task_id ? <Link to={`/tasks/${r.created_task_id}`} className="hover:text-brand">{r.proposed_name}</Link> : r.proposed_name}</p>
                    <p className="text-muted">{r.work_item?.name}</p>
                    {r.review_note && <p className="mt-1">Reviewer: {r.review_note}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={STATUS_TEXT[r.status]} />
                    {r.status === 'returned' && (
                      <button onClick={() => { setError(null); resubmit.mutate(r.id) }} className="btn-secondary py-1">Submit again</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
