import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { isHead, useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { PROJECT_DOTS } from './ui'

interface NavItem { to: string; label: string; show?: boolean; count?: number }

export default function Layout() {
  const { me, roles, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  // Desktop: sidebar bisa disembunyikan, pilihan disimpan di browser.
  const [hidden, setHidden] = useState(() => localStorage.getItem('ac.sidebarHidden') === '1')
  const toggleHidden = () => setHidden((v) => { localStorage.setItem('ac.sidebarHidden', v ? '0' : '1'); return !v })
  const admin = roles.includes('master_admin')

  // Jumlah task saya yang belum selesai, untuk badge menu.
  const openTasks = useQuery({
    queryKey: ['nav-open-tasks', me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { count } = await supabase.from('tasks').select('id', { count: 'exact', head: true })
        .eq('pic_id', me!.id).neq('status', 'Done')
      return count ?? 0
    },
  })

  // Project aktif yang saya ikuti, ditampilkan di sidebar seperti pada inspirasi desain.
  const myProjects = useQuery({
    queryKey: ['nav-projects', me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data: mem } = await supabase.from('work_item_members').select('work_item_id').eq('personnel_id', me!.id)
      const ids = [...new Set((mem ?? []).map((m) => m.work_item_id))]
      if (!ids.length) return []
      const { data } = await supabase.from('work_items').select('id, name, status')
        .in('id', ids).eq('archived', false).not('status', 'in', '("Closed","Canceled","Dummy")').limit(6)
      const { data: prog } = await supabase.from('v_work_item_progress').select('work_item_id, progress').in('work_item_id', ids)
      const p = new Map((prog ?? []).map((r) => [r.work_item_id, Number(r.progress) || 0]))
      return (data ?? []).map((w) => ({ ...w, progress: p.get(w.id) ?? 0 }))
    },
  })

  const groups: { title: string; items: NavItem[] }[] = [
    { title: 'Workspace', items: [
      { to: '/', label: 'Home' },
      { to: '/my-tasks', label: 'My Tasks', count: openTasks.data },
      { to: '/projects', label: 'Projects' },
      { to: '/requests', label: 'Requests & Time' },
    ] },
    { title: 'Organization', items: [
      { to: '/division', label: 'Division', show: isHead(roles) || roles.includes('viewer') },
      { to: '/department', label: 'Department', show: isHead(roles) || roles.includes('viewer') },
      { to: '/personnel', label: 'Personnel' },
      { to: '/admin', label: 'Administration', show: admin },
    ] },
  ]

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    'flex items-center justify-between rounded-2xl px-3 py-2.5 text-sm transition ' +
    (isActive ? 'bg-surface font-semibold shadow-soft' : 'text-ink/80 hover:bg-surface/60')

  const nav = (
    <nav className="flex flex-col gap-6" aria-label="Main">
      {groups.map((g) => {
        const items = g.items.filter((i) => i.show !== false)
        if (!items.length) return null
        return (
          <div key={g.title}>
            <p className="eyebrow px-3 mb-2">{g.title}</p>
            {items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.to === '/'} onClick={() => setOpen(false)} className={linkClass}>
                <span>{i.label}</span>
                {!!i.count && <span className="rounded-full bg-brand-soft px-2 text-xs font-semibold text-brand">{i.count}</span>}
              </NavLink>
            ))}
          </div>
        )
      })}

      {!!myProjects.data?.length && (
        <div>
          <p className="eyebrow px-3 mb-2">My Projects</p>
          {myProjects.data.map((w, i) => (
            <NavLink key={w.id} to={`/projects/${w.id}`} onClick={() => setOpen(false)}
              className={({ isActive }) => 'block rounded-2xl px-3 py-2 ' + (isActive ? 'bg-surface shadow-soft' : 'hover:bg-surface/60')}>
              <div className="flex items-center gap-2 text-sm">
                <span className={'h-2 w-2 shrink-0 rounded-full ' + PROJECT_DOTS[i % PROJECT_DOTS.length]} />
                <span className="truncate flex-1">{w.name}</span>
                <span className="text-xs font-semibold text-muted tabular-nums">{Math.round(w.progress * 100)}%</span>
              </div>
              <div className="mt-1.5 ml-4 h-1 rounded-full bg-[#ebe5df] overflow-hidden">
                <div className={'h-full rounded-full ' + PROJECT_DOTS[i % PROJECT_DOTS.length]} style={{ width: Math.round(w.progress * 100) + '%' }} />
              </div>
            </NavLink>
          ))}
        </div>
      )}
    </nav>
  )

  const initials = (me?.nick_name || me?.full_name || '?').split(/\s+/).map((s) => s[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div className="min-h-full md:flex md:p-3 md:gap-3">
      {/* HP: bilah atas dengan tombol menu */}
      <header className="md:hidden sticky top-0 z-20 flex items-center justify-between bg-canvas/90 backdrop-blur px-4 py-3">
        <span className="font-extrabold">Activity Control</span>
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="btn-secondary px-4 py-1.5">Menu</button>
      </header>

      <aside className={(open ? 'flex' : 'hidden') + (hidden ? ' md:hidden' : ' md:flex') + ' flex-col md:w-[260px] md:shrink-0 bg-sidebar md:rounded-[28px] md:h-[calc(100vh-24px)] md:sticky md:top-3 p-4 overflow-y-auto'}>
        <div className="hidden md:flex items-center gap-3 mb-6 px-2 pt-1">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-2 to-brand text-sm font-extrabold text-white">AC</span>
          <div className="flex-1 min-w-0">
            <p className="font-extrabold leading-tight">Activity Control</p>
            <p className="text-xs text-muted">Engineering Services</p>
          </div>
          <button onClick={toggleHidden} title="Hide sidebar" aria-label="Hide sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink">
            <PanelIcon />
          </button>
        </div>
        <div className="flex-1">{nav}</div>
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-surface/70 p-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fde9df] text-xs font-bold text-coral">{initials}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold truncate">{me?.nick_name || me?.full_name}</p>
            <button onClick={signOut} className="text-xs text-muted hover:text-ink">Sign out</button>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-8 overflow-x-hidden">
        {hidden && (
          <button onClick={toggleHidden} title="Show sidebar" aria-label="Show sidebar"
            className="hidden md:inline-flex mb-4 h-9 w-9 items-center justify-center rounded-full bg-surface text-muted shadow-soft hover:text-ink">
            <PanelIcon />
          </button>
        )}
        <Outlet />
      </main>
    </div>
  )
}

function PanelIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="4" /><path d="M9 4v16" />
    </svg>
  )
}
