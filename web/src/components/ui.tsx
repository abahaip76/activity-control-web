import type { ReactNode } from 'react'
import type { Enums } from '../lib/supabase'

export function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="text-xs font-medium uppercase tracking-wide text-muted">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold">{title}</h1>
      </div>
      {children}
    </div>
  )
}

export function Card({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={'rounded-2xl bg-surface border border-line p-5 ' + className}>
      {title && <h2 className="font-semibold mb-3">{title}</h2>}
      {children}
    </section>
  )
}

export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl bg-surface border border-line p-3 sm:p-4 min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="text-base sm:text-2xl font-semibold tabular-nums mt-1">{value}</p>
    </div>
  )
}

export function Loading() {
  return <p className="text-sm text-muted">Loading…</p>
}

export function ErrorNote({ error }: { error: unknown }) {
  // Error dari Supabase berupa objek biasa dengan properti message, bukan instance Error.
  const msg = error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : String(error)
  return <p role="alert" className="text-sm text-danger">Could not load data: {msg}</p>
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>
}

const statusTone: Record<string, string> = {
  'Done': 'bg-green-50 text-ok', 'Closed': 'bg-green-50 text-ok',
  'In Progress': 'bg-brand-soft text-brand', 'In progress': 'bg-brand-soft text-brand', 'Doing': 'bg-brand-soft text-brand',
  'Canceled': 'bg-gray-100 text-muted',
}

export function StatusBadge({ status }: { status: Enums<'task_status'> | Enums<'work_item_status'> | string | null }) {
  if (!status) return <span className="text-muted">–</span>
  return (
    <span className={'inline-block rounded-full px-2 py-0.5 text-xs font-medium ' + (statusTone[status] ?? 'bg-gray-100 text-ink')}>
      {status}
    </span>
  )
}

/** value dalam pecahan 0..1, sesuai kolom progress di database. */
export function ProgressBar({ value }: { value: number | null }) {
  const v = Math.max(0, Math.min(100, (Number(value) || 0) * 100))
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 rounded-full bg-line overflow-hidden"><div className="h-full bg-brand" style={{ width: v + '%' }} /></div>
      <span className="text-xs tabular-nums text-muted">{value == null ? '–' : Math.round(v) + '%'}</span>
    </div>
  )
}
