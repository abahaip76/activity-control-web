import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { Empty, ErrorNote, Loading } from './ui'

/** Lampiran record: file di bucket privat dibuka lewat signed URL 10 menit. */
export default function Attachments({ table, id }: { table: string; id: string }) {
  const list = useQuery({
    queryKey: ['attachments', table, id],
    queryFn: async () => {
      const { data, error } = await supabase.from('attachments')
        .select('id, file_name, storage_path, external_url, size_bytes').eq('entity_table', table).eq('entity_id', id).order('file_name')
      if (error) throw error
      return data
    },
  })

  async function open(path: string) {
    const { data, error } = await supabase.storage.from('attachments').createSignedUrl(path, 600)
    if (error) { alert(error.message); return }
    window.open(data.signedUrl, '_blank', 'noopener')
  }

  if (list.isLoading) return <Loading />
  if (list.error) return <ErrorNote error={list.error} />
  if (!list.data?.length) return <Empty>No files.</Empty>
  return (
    <ul className="divide-y divide-line text-sm">
      {list.data.map((a) => (
        <li key={a.id} className="py-2 flex justify-between gap-3">
          {a.storage_path
            ? <button onClick={() => open(a.storage_path!)} className="text-left text-brand hover:underline break-all">{a.file_name}</button>
            : <a href={a.external_url ?? '#'} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline break-all">{a.file_name}</a>}
          {a.size_bytes != null && <span className="text-muted shrink-0">{Math.max(1, Math.round(a.size_bytes / 1024))} KB</span>}
        </li>
      ))}
    </ul>
  )
}
