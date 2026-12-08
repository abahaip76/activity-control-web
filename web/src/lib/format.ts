// Semua tampilan tanggal memakai zona Asia/Jakarta.
const TZ = 'Asia/Jakarta'

export function formatDate(value: string | null | undefined): string {
  if (!value) return '–'
  // Kolom date (YYYY-MM-DD) dibaca apa adanya agar tidak bergeser zona.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T00:00:00+07:00') : new Date(value)
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ })
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '–'
  return new Date(value).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ,
  })
}

/** Durasi HH:MM:SS, jam boleh lebih dari 24. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':')
}

export function minutesToDuration(minutes: number | null | undefined): string {
  return formatDuration((minutes ?? 0) * 60)
}

/** Tanggal hari ini di Jakarta, format YYYY-MM-DD. */
export function todayJakarta(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ })
}
