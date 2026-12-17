import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  CreditCard,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { AxlewayLogo } from '@/components/ui/AxlewayLogo';
import { ProfileMenu } from '@/components/auth/ProfileMenu';
import { SignOutModal } from '@/components/auth/SignOutModal';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { useAuth } from '@/features/auth/AuthContext';

const SUPER_NAV = [
  { to: '/super-admin', label: 'Platform Dashboard', icon: LayoutDashboard, end: true },
  { to: '/super-admin/tenants', label: 'Tenants & Subscriptions', icon: Building2, end: false },
  { to: '/super-admin/users', label: 'Users & Companies', icon: Users, end: true },
  { to: '/super-admin/plans', label: 'Plans & Billing', icon: CreditCard, end: true },
  { to: '/super-admin/inquiries', label: 'Inquiries & Leads', icon: Inbox, end: true },
  { to: '/super-admin/onboarding', label: 'Company Onboarding', icon: PlusCircle, end: true },
  { to: '/super-admin/settings', label: 'Platform Settings', icon: Settings, end: true },
];

export function SuperAdminShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const { user, logout, logoutAll } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const currentNav =
    SUPER_NAV.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    ) ?? SUPER_NAV[0];

  const handleLogoutCurrent = async () => {
    setSignOutOpen(false);
    navigate('/login', { replace: true });
    await logout();
  };

  const handleLogoutAll = async () => {
    setSignOutOpen(false);
    navigate('/login', { replace: true });
    await logoutAll();
  };

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || 'SA'
    : 'SA';

  return (
    <div className="app-portal min-h-screen bg-[#F3F1EC] text-[#111827] lg:flex">
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-[#111827]/45 backdrop-blur-xs lg:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[236px] shrink-0 flex-col border-r border-[#EAE7E1] bg-white text-[#111827] shadow-[0_1px_3px_rgba(17,24,39,0.04)] transition-transform lg:sticky lg:top-4 lg:my-4 lg:ml-4 lg:h-[calc(100vh-2rem)] lg:rounded-[20px] lg:border lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <Link to="/super-admin" className="flex items-center" aria-label="Axleway Super Admin">
            <AxlewayLogo className="h-6" />
          </Link>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-[#6B7280] hover:bg-[#F3F1EC] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-4 pt-1 pb-3">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9CA3AF]">
            Active role
          </p>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-[12px] font-medium text-[#374151]">
            <span className="truncate">Platform Administrator</span>
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
          </div>
        </div>

        <nav aria-label="Super Admin navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9CA3AF]">
            Platform Governance
          </p>
          {SUPER_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-full px-3.5 py-2 text-[12.5px] font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-[#F05A24] to-[#E24B18] text-white shadow-[0_4px_12px_rgba(232,80,28,0.25)]'
                    : 'text-[#4B5563] hover:bg-[#F5F3EE] hover:text-[#111827]'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto border-t border-[#F0EDE6] px-4 py-3 text-[11px] text-[#8A8F98]">
          <p className="truncate font-medium text-[#111827]">{user?.email}</p>
          <p className="mt-0.5 text-[#E8501C]">Super Admin Governance</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 mx-4 mt-4 flex h-[52px] items-center justify-between gap-4 rounded-full border border-[#EAE7E1] bg-white px-4 shadow-[0_1px_3px_rgba(17,24,39,0.03)] sm:mx-6 sm:px-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="rounded-full p-1.5 text-[#4B5563] hover:bg-[#F3F1EC] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <nav aria-label="Header breadcrumb" className="hidden items-center gap-1.5 text-[12px] sm:flex">
              <span className="text-[#9CA3AF]">Super Admin</span>
              <span className="text-[#D1D5DB]">/</span>
              <span className="font-semibold text-[#111827]">{currentNav.label}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <NotificationBell viewAllHref="/super-admin/inquiries" />
            <button
              type="button"
              onClick={() => setSignOutOpen(true)}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EAE7E1] bg-white text-[#4B5563] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
            <ProfileMenu
              user={user}
              initials={initials}
              onSignOut={() => setSignOutOpen(true)}
            />
          </div>
        </header>

        <main className="flex-1 p-4 sm:px-6 sm:py-5">
          <Outlet />
        </main>
      </div>

      <SignOutModal
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        onLogoutCurrent={handleLogoutCurrent}
        onLogoutAll={handleLogoutAll}
      />
    </div>
  );
}
