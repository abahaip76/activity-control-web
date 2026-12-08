import type { ReactNode } from 'react'

export function PageHeader({ eyebrow, title, children, meta }: { eyebrow?: string; title: string; children?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl md:text-[32px] font-extrabold tracking-tight leading-tight">{title}</h1>
          {meta}
        </div>
      </div>
      {children}
    </div>
  )
}

export function Card({ title, children, className = '', action }: { title?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={'rounded-[20px] bg-surface p-5 md:p-6 shadow-soft ' + className}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

const statTint = ['bg-[#fde9df] text-coral-ink', 'bg-[#e4ecfc] text-sky-ink', 'bg-[#fbf1d6] text-mustard-ink', 'bg-[#efe8fc] text-brand-ink']

/** Kartu KPI. hero = kartu gradasi ungu seperti inspirasi; selain itu kartu putih dengan ikon pastel. */
export function Stat({ label, value, hero, tone = 0, caption }: { label: string; value: ReactNode; hero?: boolean; tone?: number; caption?: string }) {
  if (hero) {
    return (
      <div className="rounded-[20px] p-4 md:p-5 min-w-0 text-white bg-gradient-to-br from-brand to-[#5a4bd6] shadow-soft">
        <p className="text-xs font-medium text-white/90">{label}</p>
        <p className="text-lg sm:text-3xl font-extrabold tabular-nums mt-2 tracking-tight">{value}</p>
        {caption && <p className="text-xs text-white/90 mt-1">{caption}</p>}
      </div>
    )
  }
  return (
    <div className="rounded-[20px] bg-surface p-4 md:p-5 min-w-0 shadow-soft">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={'hidden sm:inline-flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold ' + statTint[tone % statTint.length]}>●</span>
        <p className="text-xs font-medium text-muted">{label}</p>
      </div>
      <p className="text-lg sm:text-3xl font-extrabold tabular-nums mt-2 tracking-tight">{value}</p>
      {caption && <p className="text-xs text-muted mt-1">{caption}</p>}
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
  'Done': 'bg-[#e2f4ea] text-ok-ink', 'Closed': 'bg-[#e2f4ea] text-ok-ink',
  'In Progress': 'bg-brand-soft text-brand-ink', 'In progress': 'bg-brand-soft text-brand-ink', 'Doing': 'bg-brand-soft text-brand-ink',
  'Waiting': 'bg-[#fbf1d6] text-mustard-ink', 'Waiting Customer Feedback': 'bg-[#fbf1d6] text-mustard-ink', 'Idle': 'bg-[#fbf1d6] text-mustard-ink',
  'Billing In Progress': 'bg-[#e4ecfc] text-sky-ink', 'Re-Open': 'bg-[#fde9df] text-coral-ink',
  'Open': 'bg-[#fde9df] text-coral-ink',
  'Approved': 'bg-[#e2f4ea] text-ok-ink', 'Submitted': 'bg-[#fbf1d6] text-mustard-ink', 'Returned': 'bg-[#fde9df] text-coral-ink', 'Rejected': 'bg-[#fde4e5] text-danger-ink',
  'Canceled': 'bg-[#f1eff3] text-muted', 'Cancel': 'bg-[#f1eff3] text-muted',
}

export function StatusBadge({ status }: { status: string | null }) {
  if (!status) return <span className="text-muted">–</span>
  return (
    <span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ' + (statusTone[status] ?? 'bg-[#f1eff3] text-ink')}>
      {status}
    </span>
  )
}

/** value dalam pecahan 0..1, sesuai kolom progress di database. */
export function ProgressBar({ value, color = 'bg-brand' }: { value: number | null; color?: string }) {
  const v = Math.max(0, Math.min(100, (Number(value) || 0) * 100))
  return (
    <div className="flex items-center gap-2">
      <div role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}
        className="h-1.5 w-20 rounded-full bg-[#e4dff8] overflow-hidden"><div className={'h-full rounded-full ' + color} style={{ width: v + '%' }} /></div>
      <span className="text-xs font-semibold tabular-nums text-muted">{value == null ? '–' : Math.round(v) + '%'}</span>
    </div>
  )
}

/** Chip tanggal: merah lewat tenggat, kuning hari ini, oranye besok. */
export function DueChip({ date, done }: { date: string | null; done?: boolean }) {
  if (!date) return <span className="text-muted">–</span>
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
  const tone = done ? 'bg-[#f1eff3] text-muted'
    : date < today ? 'bg-[#fde4e5] text-danger-ink'
    : date === today ? 'bg-[#fbf1d6] text-mustard-ink'
    : date === tomorrow ? 'bg-[#fde9df] text-coral-ink'
    : 'bg-[#f1eff3] text-ink'
  const label = new Date(date + 'T00:00:00+07:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'Asia/Jakarta' })
  return <span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ' + tone}>{label}</span>
}

export const PROJECT_DOTS = ['bg-coral', 'bg-sky', 'bg-mustard', 'bg-lavender', 'bg-ok']
