import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  CalendarDays,
  ChevronLeft,
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MapPinned,
  Menu,
  Radar,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Avatar } from './ui';

/* ── Nav items ───────────────────────────────────────────── */
const NAV_ITEMS = [
  { to: '/dashboard',  label: 'Overview',       icon: LayoutDashboard, end: true  },
  { to: '/sites',      label: 'Geofence Sites', icon: MapPinned,       end: false },
  { to: '/tracking',   label: 'Live Tracking',  icon: Radar,           end: false },
  { to: '/attendance', label: 'Attendance',     icon: ClipboardCheck,  end: false },
  { to: '/projects',   label: 'Projects',       icon: FolderKanban,    end: false },
  { to: '/daily-tasks', label: 'Daily Tasks',   icon: ListChecks,      end: false },
  { to: '/leave',      label: 'Leave',          icon: CalendarDays,    end: false },
  { to: '/payroll',    label: 'Payroll',        icon: Wallet,          end: false },
  { to: '/employees',  label: 'Employees',      icon: Users,           end: false },
];

/* Prefetch the lazy page chunk as soon as the user hovers/focuses a nav item. */
const PAGE_PREFETCH: Record<string, () => Promise<unknown>> = {
  '/dashboard':  () => import('../pages/Dashboard'),
  '/sites':      () => import('../pages/Sites'),
  '/tracking':   () => import('../pages/Tracking'),
  '/attendance': () => import('../pages/Attendance'),
  '/projects':   () => import('../pages/Projects'),
  '/daily-tasks': () => import('../pages/DailyTasks'),
  '/leave':      () => import('../pages/Leave'),
  '/payroll':    () => import('../pages/Payroll'),
  '/employees':  () => import('../pages/Employees'),
};

const PAGE_LABELS: Record<string, string> = {
  '/dashboard':  'Overview',
  '/sites':      'Geofence Sites',
  '/tracking':   'Live Tracking',
  '/attendance': 'Attendance',
  '/projects':   'Projects',
  '/daily-tasks': 'Daily Tasks',
  '/leave':      'Leave Management',
  '/payroll':    'Payroll',
  '/employees':  'Employees',
};

/* ── Logo (re-used by Login page) ────────────────────────── */
export function Logo({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-3 overflow-hidden">
      {/* Icon — always visible */}
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        style={{ background: 'rgba(59,130,246,0.14)', border: '1px solid rgba(59,130,246,0.35)', flexShrink: 0 }}
      >
        <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden="true">
          <circle cx="16" cy="16" r="11" fill="none" stroke="#3B82F6" strokeOpacity=".35" strokeWidth="1.5"/>
          <circle cx="16" cy="16" r="6"  fill="none" stroke="#3B82F6" strokeOpacity=".6"  strokeWidth="1.5"/>
          <path d="M16 16 L25 9 A11 11 0 0 1 26.5 16 Z" fill="#3B82F6" fillOpacity=".35"/>
          <circle cx="16" cy="16" r="2.5" fill="#3B82F6"/>
          <circle cx="22" cy="11" r="1.6" fill="#38BDF8"/>
        </svg>
      </span>
      {/* Text — fades out when collapsed, keeps space via overflow hidden on parent */}
      <div
        className="sidebar-label overflow-hidden whitespace-nowrap"
        style={{ opacity: collapsed ? 0 : 1, width: collapsed ? 0 : 'auto', transition: 'opacity 0.3s ease, width 0.3s ease' }}
      >
        <div className="font-display text-[18px] font-bold tracking-tight" style={{ color: '#F0F5FF' }}>SERA</div>
        <div className="text-[8px] font-semibold uppercase tracking-[0.16em]" style={{ color: '#8AA3C0' }}>Shift Entry Record Account</div>
        <div className="text-[8px] font-semibold uppercase tracking-[0.22em]" style={{ color: '#546A85' }}>by Vefixx</div>
      </div>
    </div>
  );
}

/* ── Root layout ─────────────────────────────────────────── */
export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();

  // Start expanded on desktop, collapsed on mobile
  const [collapsed, setCollapsed] = useState(() => window.innerWidth <= 768);
  const [mobileOpen, setMobileOpen]  = useState(false);
  const [now, setNow] = useState(() => new Date());

  // IST clock (UTC+5:30)
  useEffect(() => {
    const tick = () => {
      const ist = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
      setNow(ist);
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, []);

  // Close mobile overlay on route change
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  // Expand sidebar on resize to desktop
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 768) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const pageLabel = PAGE_LABELS[location.pathname] ?? 'Console';
  const pad = (n: number) => String(n).padStart(2, '0');
  const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  /* ── Sidebar inner markup (shared between desktop & mobile) ── */
  const SidebarInner = ({ mobile = false }: { mobile?: boolean }) => {
    const isCollapsed = mobile ? false : collapsed;
    return (
      <div className="flex h-full flex-col">

        {/* Header: logo + toggle */}
        <div
          className="flex items-center border-b"
          style={{
            height: 64,
            borderColor: 'rgba(255,255,255,0.07)',
            padding: '0 18px',
            justifyContent: 'space-between',
            position: 'relative',
          }}
        >
          <Logo collapsed={isCollapsed} />

          {/* Mobile close button */}
          {mobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close nav menu"
              style={{
                position: 'absolute',
                right: 18,
                height: 36,
                width: 36,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                background: 'rgba(255,255,255,0.06)',
                color: '#8AA3C0',
              }}
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {/* Toggle button — absolutely positioned on the right like the reference */}
          {!mobile && (
            <button
              type="button"
              onClick={() => setCollapsed(v => !v)}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              style={{
                position: 'absolute',
                right: 18,
                height: 36,
                width: 36,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                background: 'rgba(255,255,255,0.06)',
                color: '#8AA3C0',
                transition: 'background 0.3s ease, color 0.3s ease, transform 0.4s ease',
                transform: isCollapsed ? 'rotate(180deg)' : 'none',
              }}
              onMouseEnter={e => Object.assign((e.currentTarget as HTMLElement).style, { background: 'rgba(59,130,246,0.14)', color: '#3B82F6' })}
              onMouseLeave={e => Object.assign((e.currentTarget as HTMLElement).style, { background: 'rgba(255,255,255,0.06)', color: '#8AA3C0' })}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Nav links */}
        <div
          className="flex-1 overflow-hidden"
          style={{ padding: '16px 10px', overflowY: isCollapsed ? 'hidden' : 'auto' }}
        >
          {!isCollapsed && (
            <div
              className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.2em]"
              style={{ color: '#3A4E65', whiteSpace: 'nowrap', opacity: isCollapsed ? 0 : 1, transition: 'opacity 0.3s ease' }}
            >
              Workspace
            </div>
          )}

          <nav className="flex flex-col gap-0.5">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                title={isCollapsed ? label : undefined}
                style={({ isActive }) => ({
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  borderRadius: 8,
                  padding: '10px 12px',
                  textDecoration: 'none',
                  whiteSpace: 'nowrap',
                  color: isActive ? '#F0F5FF' : '#8AA3C0',
                  background: isActive ? 'rgba(59,130,246,0.14)' : 'transparent',
                  borderLeft: isActive && !isCollapsed ? '3px solid #3B82F6' : '3px solid transparent',
                  transition: 'background 0.25s ease, color 0.25s ease',
                  position: 'relative',
                })}
                onFocus={() => { void PAGE_PREFETCH[to]?.(); }}
                onMouseEnter={e => { void PAGE_PREFETCH[to]?.(); const el = e.currentTarget as HTMLElement; if (!el.style.borderLeft.includes('3B82F6')) { el.style.background = 'rgba(255,255,255,0.05)'; el.style.color = '#C8D8EC'; } }}
                onMouseLeave={e => { const el = e.currentTarget as HTMLElement; if (!el.style.borderLeft.includes('3B82F6')) { el.style.background = 'transparent'; el.style.color = '#8AA3C0'; } }}
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className="shrink-0"
                      style={{ width: 18, height: 18, color: isActive ? '#3B82F6' : 'inherit', flexShrink: 0 }}
                    />
                    {/* Label fades out when collapsed — same technique as reference CSS */}
                    <span
                      style={{
                        opacity: isCollapsed ? 0 : 1,
                        width: isCollapsed ? 0 : 'auto',
                        overflow: 'hidden',
                        fontSize: '0.875rem',
                        fontWeight: 500,
                        transition: 'opacity 0.3s ease, width 0.3s ease',
                      }}
                    >
                      {label}
                    </span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Footer: status + user */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', padding: '12px 10px' }}>
          {!isCollapsed && (
            <div
              className="mb-2 rounded-xl px-3 py-2.5"
              style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}
            >
              <div className="flex items-center gap-2 text-[11px]" style={{ color: '#8AA3C0' }}>
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: '#22C55E' }} />
                  <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: '#22C55E' }} />
                </span>
                API &amp; DB online
              </div>
              <p className="mt-1 text-[10px] leading-relaxed" style={{ color: '#3A4E65' }}>Geofence checks · 40 m GPS ceiling</p>
            </div>
          )}

          {/* User row */}
          <div
            className="flex items-center rounded-xl"
            style={{
              gap: isCollapsed ? 0 : 10,
              padding: '8px 10px',
              background: 'rgba(255,255,255,0.025)',
              border: '1px solid rgba(255,255,255,0.07)',
              overflow: 'hidden',
              justifyContent: isCollapsed ? 'center' : 'flex-start',
              transition: 'gap 0.3s ease',
            }}
          >
            <Avatar name={user?.full_name ?? 'Admin'} size="sm" />
            <div
              style={{
                flex: 1,
                minWidth: 0,
                opacity: isCollapsed ? 0 : 1,
                width: isCollapsed ? 0 : 'auto',
                overflow: 'hidden',
                transition: 'opacity 0.3s ease, width 0.3s ease',
              }}
            >
              <div className="truncate text-sm font-semibold" style={{ color: '#F0F5FF', whiteSpace: 'nowrap' }}>{user?.full_name}</div>
              <div className="truncate text-[11px]" style={{ color: '#546A85', whiteSpace: 'nowrap' }}>{user?.email}</div>
            </div>
            {!isCollapsed && (
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors"
                style={{ color: '#546A85' }}
                onMouseEnter={e => Object.assign((e.currentTarget as HTMLElement).style, { background: 'rgba(248,113,113,0.12)', color: '#F87171' })}
                onMouseLeave={e => Object.assign((e.currentTarget as HTMLElement).style, { background: 'transparent', color: '#546A85' })}
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen" style={{ background: '#060D1A' }}>

      {/* ── Desktop sidebar — CSS width transition like reference ── */}
      <aside
        className="sticky top-0 hidden h-screen flex-shrink-0 overflow-hidden lg:block"
        style={{
          width: collapsed ? 72 : 260,
          transition: 'width 0.4s ease',
          borderRight: '1px solid rgba(255,255,255,0.07)',
          background: 'linear-gradient(180deg, #0A1424 0%, #060D1A 100%)',
          zIndex: 100,
        }}
      >
        <SidebarInner />
      </aside>

      {/* ── Mobile overlay + drawer ── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[1500] lg:hidden"
          onClick={() => setMobileOpen(false)}
          style={{ background: 'rgba(3,8,16,0.75)', backdropFilter: 'blur(4px)' }}
        />
      )}
      <aside
        className="fixed left-0 top-0 h-full lg:hidden"
        style={{
          width: 260,
          zIndex: 1600,
          borderRight: '1px solid rgba(255,255,255,0.1)',
          background: 'linear-gradient(180deg, #0A1424 0%, #060D1A 100%)',
          transform: mobileOpen ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.4s ease',
          boxShadow: mobileOpen ? '0 0 40px rgba(0,0,0,0.6)' : 'none',
        }}
      >
        <SidebarInner mobile />
      </aside>

      {/* ── Main content ── */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">

        {/* Top bar */}
        <header
          className="sticky top-0 z-[1200] flex h-16 items-center justify-between gap-3 px-4 backdrop-blur-xl sm:px-6"
          style={{
            borderBottom: '1px solid rgba(255,255,255,0.07)',
            background: 'rgba(6,13,26,0.92)',
          }}
        >
          {/* Left */}
          <div className="flex min-w-0 items-center gap-3">
            {/* Mobile hamburger */}
            <button
              type="button"
              onClick={() => setMobileOpen(v => !v)}
              aria-label={mobileOpen ? 'Close nav menu' : 'Open nav menu'}
              aria-expanded={mobileOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg transition-colors lg:hidden"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#8AA3C0' }}
            >
              <Menu className="h-4 w-4" />
            </button>
            {/* Breadcrumb */}
            <div className="hidden items-center gap-1.5 sm:flex" style={{ color: '#546A85', fontSize: 12 }}>
              <Zap className="h-3 w-3" style={{ color: '#3B82F6' }} />
              <span className="font-semibold uppercase tracking-[0.16em]">SERA</span>
              <span style={{ color: '#1A2D48' }}>/</span>
              <span className="font-medium" style={{ color: '#C8D8EC' }}>{pageLabel}</span>
            </div>
            <div className="font-display text-sm font-semibold sm:hidden" style={{ color: '#F0F5FF' }}>{pageLabel}</div>
          </div>

          {/* Right: live badge + IST clock */}
          <div className="flex items-center gap-2 sm:gap-3">
            <span
              className="hidden items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold sm:inline-flex"
              style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)', color: '#22C55E' }}
            >
              <span className="blink h-1.5 w-1.5 rounded-full" style={{ background: '#22C55E' }} />
              Live
            </span>
            {/* IST Clock */}
            <div
              className="mono rounded-lg px-2.5 py-1.5 text-[11px]"
              style={{ border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.03)', color: '#8AA3C0' }}
            >
              {timeStr} <span style={{ color: '#3A4E65' }}>IST</span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1480px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
