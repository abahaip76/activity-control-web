import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { isHead, useAuth } from '../auth/AuthProvider'

interface NavItem { to: string; label: string; show?: boolean }

export default function Layout() {
  const { me, roles, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const admin = roles.includes('master_admin')

  const groups: { title: string; items: NavItem[] }[] = [
    { title: 'Workspace', items: [
      { to: '/', label: 'Home' },
      { to: '/division', label: 'Division', show: isHead(roles) || roles.includes('viewer') },
      { to: '/department', label: 'Department', show: isHead(roles) || roles.includes('viewer') },
      { to: '/projects', label: 'Project' },
      { to: '/personnel', label: 'Personnel' },
    ] },
    { title: 'My Work', items: [
      { to: '/my-tasks', label: 'My Tasks' },
      { to: '/requests', label: 'Requests & Time' },
    ] },
    { title: 'Admin', items: [
      { to: '/admin', label: 'Administration', show: admin },
    ] },
  ]

  const nav = (
    <nav className="flex flex-col gap-5" aria-label="Main">
      {groups.map((g) => {
        const items = g.items.filter((i) => i.show !== false)
        if (!items.length) return null
        return (
          <div key={g.title}>
            <p className="px-3 mb-1 text-xs font-medium uppercase tracking-wide text-muted">{g.title}</p>
            {items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.to === '/'} onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  'block rounded-lg px-3 py-2 text-sm ' +
                  (isActive ? 'bg-surface font-medium shadow-sm' : 'hover:bg-surface/60')}>
                {i.label}
              </NavLink>
            ))}
          </div>
        )
      })}
    </nav>
  )

  return (
    <div className="min-h-full md:flex">
      {/* HP: bilah atas dengan tombol menu */}
      <header className="md:hidden sticky top-0 z-20 flex items-center justify-between bg-surface border-b border-line px-4 py-3">
        <span className="font-semibold">Activity Control</span>
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="rounded-lg border border-line px-3 py-1 text-sm">
          Menu
        </button>
      </header>

      <aside className={(open ? 'block' : 'hidden') + ' md:block md:w-60 md:shrink-0 bg-canvas md:border-r border-line md:h-screen md:sticky md:top-0 p-4 overflow-y-auto'}>
        <div className="hidden md:block mb-6 px-3">
          <p className="font-semibold">Activity Control</p>
          <p className="text-xs text-muted">Engineering Services</p>
        </div>
        {nav}
        <div className="mt-8 px-3 text-sm">
          <p className="font-medium truncate">{me?.nick_name || me?.full_name}</p>
          <button onClick={signOut} className="text-muted hover:text-ink">Sign out</button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  )
}
