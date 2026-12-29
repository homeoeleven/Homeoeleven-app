import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { LayoutDashboard, Users, Stethoscope, History, Pill, FileText, Receipt, CalendarClock, BarChart3, ScrollText, Settings, LogOut, PanelLeftClose, PanelLeftOpen, Menu, X } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { useIdleLogout } from '../hooks/useIdleLogout'
import { useClinic } from '../auth/ClinicContext'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/patients', label: 'Patients', icon: Users },
  { to: '/consultations', label: 'Consultations', icon: Stethoscope },
  { to: '/patient-history', label: 'Patient History', icon: History },
  { to: '/medicines', label: 'Medicines', icon: Pill },
  { to: '/prescriptions', label: 'Prescriptions', icon: FileText },
  { to: '/billing', label: 'Billing', icon: Receipt },
  { to: '/follow-ups', label: 'Follow-ups', icon: CalendarClock },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/activity', label: 'Activity History', icon: ScrollText },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export default function Layout() {
  const { signOut, doctor } = useAuth()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('heo.sidebar') === '1')
  const [open, setOpen] = useState(false)
  const { clinic } = useClinic()
  const idleMin = clinic?.inactivity_minutes ?? 30
  const loc = useLocation()

  useEffect(() => setOpen(false), [loc.pathname])
  useEffect(() => { localStorage.setItem('heo.sidebar', collapsed ? '1' : '0') }, [collapsed])
  const onIdle = useCallback(() => { signOut() }, [signOut])
  useIdleLogout(idleMin, onIdle)

  const link = 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors'
  const slim = collapsed && !open

  return (
    <div className="flex min-h-screen">
      {open && <div className="fixed inset-0 z-30 bg-ink/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-brand-100 bg-white transition-all lg:sticky lg:top-0 lg:h-screen ${open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} ${slim ? 'w-[4.5rem]' : 'w-64'}`}>
        <div className="flex h-16 items-center justify-between border-b border-brand-100 px-4">
          {slim ? <img src="/logo-mark.png" alt="HOMEOELEVEN" className="mx-auto h-8 w-auto" /> : <img src="/logo.png" alt="HOMEO ELEVEN" className="h-9 w-auto" />}
          <button className="rounded p-1.5 text-ink-soft hover:bg-brand-50 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} title={slim ? label : undefined}
              className={({ isActive }) => `${link} ${slim ? 'justify-center' : ''} ${isActive ? 'bg-brand-600 text-white' : 'text-ink-soft hover:bg-brand-50 hover:text-ink'}`}>
              <Icon className="h-[18px] w-[18px] shrink-0" />{!slim && label}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-brand-100 p-3">
          <button onClick={() => signOut()} title="Log out" className={`${link} w-full text-ink-soft hover:bg-red-50 hover:text-red-700 ${slim ? 'justify-center' : ''}`}>
            <LogOut className="h-[18px] w-[18px] shrink-0" />{!slim && 'Log out'}
          </button>
          <button onClick={() => setCollapsed((c) => !c)} className={`${link} hidden w-full text-ink-faint hover:bg-brand-50 lg:flex ${slim ? 'justify-center' : ''}`} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <><PanelLeftClose className="h-[18px] w-[18px]" />Collapse</>}
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-brand-100 bg-white/90 px-4 backdrop-blur lg:px-8">
          <button className="rounded p-2 text-ink-soft hover:bg-brand-50 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <div className="ml-auto text-right text-sm">
            <p className="font-semibold leading-tight">{doctor?.full_name || 'Doctor'}</p>
            <p className="text-xs text-ink-faint">{doctor?.email}</p>
          </div>
        </header>
        <main className="p-4 lg:p-8"><Outlet /></main>
      </div>
    </div>
  )
}
