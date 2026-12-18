import { Activity, Bell, Cpu, CalendarClock, ClipboardCheck, LayoutDashboard, LogOut, Megaphone, Monitor, MonitorPlay, Palette, Send, Siren, Smartphone, Sparkles, UserCircle2, Users, Workflow } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { PERM, roleLabel } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { useRealtime } from '../../realtime/RealtimeContext.js';

/**
 * Navigation is filtered by the permissions the SERVER reports for the user.
 * Hiding a link is only a convenience — every API call is authorised again on the backend.
 */
const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, perm: PERM.DASHBOARD_READ, mobile: true },
  { to: '/announcements', label: 'Announcements', icon: Megaphone, perm: PERM.ANN_READ_PUBLISHED, mobile: true },
  { to: '/announcements/ai', label: 'AI Assistant', icon: Sparkles, perm: [PERM.AI_USE, PERM.ANN_CREATE] },
  { to: '/approvals', label: 'Approvals', icon: ClipboardCheck, perm: PERM.ANN_APPROVE, mobile: true },
  { to: '/emergency', label: 'Emergency', icon: Siren, anyOf: [PERM.EMERGENCY_READ, PERM.EMERGENCY_CREATE], mobile: true },
  { to: '/schedules', label: 'Schedules', icon: CalendarClock, perm: PERM.SCHEDULES_READ },
  { to: '/led', label: 'LED Operations', icon: Cpu, perm: PERM.SCREENS_MONITOR },
  { to: '/erp', label: 'ERP Integration', icon: Workflow, perm: PERM.ERP_READ },
  { to: '/screens', label: 'LED Screens', icon: Monitor, perm: PERM.SCREENS_READ, mobile: true, end: true },
  { to: '/screens/control', label: 'Publish to Screens', icon: Send, perm: PERM.ANN_PUBLISH },
  { to: '/screens/monitoring', label: 'Monitoring', icon: Activity, perm: PERM.SCREENS_MONITOR },
  { to: '/studio', label: 'Preview Studio', icon: Palette, anyOf: [PERM.ANN_CREATE, PERM.EMERGENCY_CREATE] },
  { to: '/simulator', label: 'LED Simulator', icon: MonitorPlay, perm: PERM.SIMULATOR_VIEW },
  { to: '/users', label: 'Users', icon: Users, perm: PERM.USERS_READ },
  { to: '/m', label: 'Mobile app', icon: Smartphone }, // Phase 10
  { to: '/profile', label: 'Profile', icon: UserCircle2, mobile: true },
];

function UnreadBadge({ count, className = '' }) {
  if (!count) return null;
  return (
    <span className={`inline-flex min-w-[1.1rem] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-4 text-white ${className}`}>
      {count > 99 ? '99+' : count}
    </span>
  );
}

function SideLink({ to, label, icon: Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
          isActive ? 'bg-white/10 text-white' : 'text-navy-200 hover:bg-white/5 hover:text-white'
        }`
      }
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </NavLink>
  );
}

export default function AppLayout() {
  const { user, can, logout } = useAuth();
  const { unreadCount } = useRealtime();
  const [signingOut, setSigningOut] = useState(false);
  const items = NAV.filter((i) => (!i.perm || can(i.perm)) && (!i.anyOf || i.anyOf.some((p) => can(p))));
  const mobileItems = items.filter((i) => i.mobile);

  const onLogout = async () => {
    setSigningOut(true);
    await logout();
  };

  return (
    <div className="flex min-h-full">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-navy-900 px-4 py-6 md:flex">
        <div className="mb-8 px-2">
          <p className="text-lg font-bold text-white">Campus LED</p>
          <p className="text-xs text-navy-200">One Mobile. Every Campus Screen.</p>
        </div>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {items.map((item) => (
            <SideLink key={item.to} {...item} />
          ))}
        </nav>

        <NavLink
          to="/notifications"
          className={({ isActive }) =>
            `mt-4 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              isActive ? 'bg-white/10 text-white' : 'text-navy-200 hover:bg-white/5 hover:text-white'
            }`
          }
        >
          <Bell className="h-4 w-4" aria-hidden /> Notifications
          <UnreadBadge count={unreadCount} className="ml-auto" />
        </NavLink>

        <div className="mt-auto space-y-3 border-t border-white/10 pt-4">
          <div className="px-2">
            <p className="truncate text-sm font-medium text-white">{user.name}</p>
            <p className="truncate text-xs text-navy-200">{roleLabel(user.role)}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            disabled={signingOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-navy-200 hover:bg-white/5 hover:text-white disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" aria-hidden /> {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-navy-900 px-4 py-3 text-white md:hidden">
          <span className="font-semibold">Campus LED</span>
          <div className="flex items-center gap-1">
            <NavLink to="/notifications" className="relative rounded-lg bg-white/10 p-1.5" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}>
              <Bell className="h-4 w-4" aria-hidden />
              <UnreadBadge count={unreadCount} className="absolute -right-1.5 -top-1.5" />
            </NavLink>
            {can(PERM.SIMULATOR_VIEW) && (
              <NavLink to="/simulator" className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs">
                <MonitorPlay className="h-4 w-4" aria-hidden /> Simulator
              </NavLink>
            )}
            <button
              type="button"
              onClick={onLogout}
              disabled={signingOut}
              className="rounded-lg bg-white/10 p-1.5 disabled:opacity-60"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-10">
          <Outlet />
        </main>

        {/* Mobile bottom navigation (Dashboard, Announcements, Screens, Profile — filtered by role) */}
        <nav
          aria-label="Bottom"
          className="pb-safe fixed inset-x-0 bottom-0 z-20 grid border-t border-slate-200 bg-white md:hidden"
          style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}
        >
          {mobileItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${isActive ? 'text-navy-700' : 'text-slate-500'}`
              }
            >
              <Icon className="h-5 w-5" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
