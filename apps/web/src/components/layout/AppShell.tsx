import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  Calculator,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CreditCard,
  GitBranch,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Map,
  MapPin,
  Menu,
  Package,
  PackageCheck,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Truck,
  UserCheck,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { ProfileMenu } from '@/components/auth/ProfileMenu';
import { SignOutModal } from '@/components/auth/SignOutModal';
import { AxlewayLogo } from '@/components/ui/AxlewayLogo';
import { useAuth } from '@/features/auth/AuthContext';
import { applyBrandTheme } from '@/lib/brandingTheme';

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [logoFailed, setLogoFailed] = useState(false);
  const { user, logout, logoutAll, hasPermission, hasAnyPermission } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    applyBrandTheme(user?.branding?.primaryColor, user?.branding?.accentColor);
  }, [user?.branding?.primaryColor, user?.branding?.accentColor]);

  useEffect(() => {
    setLogoFailed(false);
  }, [user?.branding?.logoUrl]);

  const brandName = user?.branding?.displayName || user?.tenantName || 'Axleway';
  const subscriptionLocked = Boolean(
    user &&
      !user.isPlatformAdmin &&
      user.subscriptionStatus &&
      user.subscriptionStatus !== 'ACTIVE',
  );
  const subscriptionTooltip = 'You need an active subscription to access this feature.';

  const navGroups = useMemo(
    () =>
      [
        {
          label: 'Daily Operations',
          sectionTitle: 'Operations',
          items: [
            { to: '/dashboard', label: 'Dashboard', breadcrumb: 'Operational Dashboard', icon: LayoutDashboard, visible: true },
            {
              to: '/app/bookings',
              label: 'Bookings',
              breadcrumb: 'Bookings',
              icon: ClipboardList,
              visible: hasPermission('bookings:view'),
            },
            {
              to: '/app/shipments',
              label: 'Shipments',
              breadcrumb: 'Shipments',
              icon: PackageCheck,
              visible: hasPermission('shipments:view'),
            },
            {
              to: '/app/pickups',
              label: 'Pickups',
              breadcrumb: 'Pickups',
              icon: Package,
              visible: hasPermission('pickups:view'),
            },
            {
              to: '/app/deliveries',
              label: 'Deliveries & POD',
              breadcrumb: 'Deliveries & POD',
              icon: Truck,
              visible: hasPermission('deliveries:view'),
            },
            {
              to: '/app/agents',
              label: 'Agents',
              breadcrumb: 'Agents',
              icon: UserCheck,
              visible: hasPermission('agents:view'),
            },
            {
              to: '/app/agent-dashboard',
              label: 'Field Dispatch',
              breadcrumb: 'Field Dispatch',
              icon: Smartphone,
              visible: hasAnyPermission(['deliveries:view', 'deliveries:update', 'pickups:view']),
            },
            { to: '/app/tracking', label: 'Live Tracking', breadcrumb: 'Live Tracking', icon: MapPin, visible: true },
          ],
        },
        {
          label: 'Network & Fleet',
          sectionTitle: 'Network & Fleet',
          items: [
            {
              to: '/app/customers',
              label: 'Customers',
              breadcrumb: 'Customers',
              icon: Users,
              visible: hasPermission('customers:view'),
            },
            {
              to: '/app/hubs',
              label: 'Hub Operations',
              breadcrumb: 'Hub Operations',
              icon: Warehouse,
              visible: hasPermission('hubs:view'),
            },
            {
              to: '/app/zones',
              label: 'Zones & Routes',
              breadcrumb: 'Zones & Routes',
              icon: Map,
              visible: hasPermission('zones:view'),
            },
            {
              to: '/app/fleet',
              label: 'Fleet',
              breadcrumb: 'Fleet',
              icon: Truck,
              visible: hasPermission('fleet:view'),
            },
            {
              to: '/app/branches',
              label: 'Branches',
              breadcrumb: 'Branches',
              icon: GitBranch,
              visible: hasPermission('branches:view'),
            },
            {
              to: '/app/locations',
              label: 'Hubs & Warehouses',
              breadcrumb: 'Hubs & Warehouses',
              icon: Warehouse,
              visible: hasPermission('hubs:view'),
            },
          ],
        },
        {
          label: 'Billing & Support',
          sectionTitle: 'Billing & Support',
          items: [
            {
              to: '/app/reports',
              label: 'Analytics & Reports',
              breadcrumb: 'Analytics & Reports',
              icon: BarChart3,
              visible: hasPermission('reports:view'),
            },
            {
              to: '/app/billing',
              label: 'Billing & COD',
              breadcrumb: 'Billing & COD',
              icon: CreditCard,
              visible: hasPermission('billing:view'),
            },
            {
              to: '/app/pricing',
              label: 'Pricing & Rates',
              breadcrumb: 'Pricing & Rates',
              icon: Calculator,
              visible: hasPermission('pricing:view'),
            },
            {
              to: '/app/support',
              label: 'Support Tickets',
              breadcrumb: 'Support Tickets',
              icon: LifeBuoy,
              visible: hasPermission('support:view'),
            },
            {
              to: '/app/notifications',
              label: 'Notifications',
              breadcrumb: 'Notifications',
              icon: Bell,
              visible: hasPermission('notifications:view'),
            },
          ],
        },
        {
          label: 'Access & System',
          sectionTitle: 'Access & System',
          items: [
            {
              to: '/app/users',
              label: 'Users & Access',
              breadcrumb: 'Users & Access',
              icon: Users,
              visible: hasPermission('users:view'),
            },
            {
              to: '/app/roles',
              label: 'Roles & Permissions',
              breadcrumb: 'Roles & Permissions',
              icon: Shield,
              visible: hasPermission('roles:view'),
            },
            {
              to: '/app/audit',
              label: 'Audit Trails',
              breadcrumb: 'Audit Trails',
              icon: ShieldAlert,
              visible: hasPermission('audit:view'),
            },
            {
              to: '/app/company',
              label: 'Company & Branding',
              breadcrumb: 'Company & Branding',
              icon: Building2,
              visible: hasPermission('tenants:view'),
            },
            { to: '/app/security', label: 'Sessions & Activity', breadcrumb: 'Sessions & Activity', icon: ShieldCheck, visible: true },
          ],
        },
      ]
        .map((g) => ({ ...g, items: g.items.filter((i) => i.visible) }))
        .filter((g) => g.items.length > 0),
    [hasAnyPermission, hasPermission],
  );

  const activeGroupLabel = useMemo(() => {
    const match = navGroups.find((group) =>
      group.items.some((item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)),
    );
    return match?.label ?? navGroups[0]?.label ?? 'Daily Operations';
  }, [location.pathname, navGroups]);

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => ({
    'Network & Fleet': true,
    'Billing & Support': true,
    'Access & System': true,
  }));

  const isGroupExpanded = (label: string) => {
    if (label === activeGroupLabel && collapsedGroups[label] === undefined) return true;
    if (collapsedGroups[label] === undefined) return label === 'Daily Operations';
    return !collapsedGroups[label];
  };

  const toggleGroup = (label: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [label]: isGroupExpanded(label),
    }));
  };

  const activeBreadcrumb = useMemo(() => {
    if (location.pathname.startsWith('/app/settings')) {
      return { section: 'Access & System', page: 'Settings' };
    }
    for (const group of navGroups) {
      const item = group.items.find(
        (i) => location.pathname === i.to || location.pathname.startsWith(`${i.to}/`),
      );
      if (item) {
        return { section: group.sectionTitle, page: item.breadcrumb };
      }
    }
    return { section: 'Operations', page: 'Operational Dashboard' };
  }, [location.pathname, navGroups]);

  const handleLogoutCurrent = async () => {
    setSignOutOpen(false);
    navigate('/logi\n', { replace: true });
    await logout();
  };

  const handleLogoutAll = async () => {
    setSignOutOpen(false);
    navigate('/login', { replace: true });
    await logoutAll();
  };

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    const term = quickSearch.trim();
    if (!term) return;
    navigate(`/app/shipments?search=${encodeURIComponent(term)}`);
    setQuickSearch('');
  };

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || 'LF'
    : 'LF';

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
        className={`fixed inset-y-0 left-0 z-40 flex w-[236px] shrink-0 flex-col border-r border-[#EAE7E1] bg-white text-[#111827] shadow-[0_1px_3px_rgba(17,24,39,0.04)] transition-transform lg:sticky lg:top-4 lg:my-4 lg:ml-4 lg:h-[calc(100vh-2rem)] lg:rounded-[20px] lg:border lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-3">
          <Link
            to="/dashboard"
            title={brandName}
            className="flex min-w-0 flex-1 items-center gap-2.5 font-bold tracking-tight"
          >
            {user?.branding?.logoUrl && !logoFailed ? (
              <>
                <img
                  src={user.branding.logoUrl}
                  alt={brandName}
                  onError={() => setLogoFailed(true)}
                  className="h-7 w-7 shrink-0 rounded-lg border border-[#EAE7E1] bg-white object-contain p-0.5"
                />
                <span className="min-w-0 flex-1 truncate text-[16px] font-bold tracking-[-0.025em] text-[#111827]">
                  {brandName}
                </span>
              </>
            ) : brandName === 'Axleway' ? (
              <AxlewayLogo className="h-6" />
            ) : (
              <>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FEF3EB]">
                  <AxlewayLogo iconOnly className="h-4 w-auto" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[16px] font-bold tracking-[-0.025em] text-[#111827]">
                  {brandName}
                </span>
              </>
            )}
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
            <span className="truncate">
              {user?.roles?.[0]?.name ?? (user?.isPlatformAdmin ? 'Platform Administrator' : 'Team Member')}
            </span>
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
          </div>
        </div>

        <nav aria-label="Portal navigation" className="flex-1 space-y-2.5 overflow-y-auto px-3 py-2">
          {user?.isPlatformAdmin && (
            <div className="px-1 pb-1">
              <Link
                to="/super-admin"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-xl border border-[#FADAC6] bg-[#FEF3EB] px-3 py-2 text-[11.5px] font-semibold text-[#D95B26] hover:bg-[#FCE6D6]"
              >
                <span>Super Admin Portal</span>
                <span>→</span>
              </Link>
            </div>
          )}

          {navGroups.map((group) => {
            const expanded = isGroupExpanded(group.label);
            return (
              <div key={group.label}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9CA3AF] transition-colors hover:text-[#4B5563]"
                >
                  <span>{group.label}</span>
                  {expanded ? (
                    <ChevronDown className="h-3 w-3 text-[#9CA3AF]" />
                  ) : (
                    <ChevronRight className="h-3 w-3 text-[#9CA3AF]" />
                  )}
                </button>
                {expanded && (
                  <div className="mt-1 space-y-0.5">
                    {group.items.map(({ to, label, icon: Icon }) =>
                      subscriptionLocked && to !== '/app/billing' ? (
                        <div
                          key={to}
                          role="link"
                          aria-disabled="true"
                          title={subscriptionTooltip}
                          className="group relative flex cursor-not-allowed items-center gap-2.5 rounded-full px-3.5 py-2 text-[12.5px] font-medium text-[#9CA3AF] opacity-60"
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{label}</span>
                          <span
                            role="tooltip"
                            className="pointer-events-none absolute left-3 top-full z-50 mt-1 hidden w-52 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-white shadow-lg group-hover:block"
                          >
                            {subscriptionTooltip}
                          </span>
                        </div>
                      ) : (
                        <NavLink
                          key={to}
                          to={to}
                          onClick={() => setMobileOpen(false)}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 rounded-full px-3.5 py-2 text-[12.5px] font-medium transition-all ${isActive
                              ? 'brand-nav-active'
                              : 'text-[#4B5563] hover:bg-[#F5F3EE] hover:text-[#111827]'
                            }`
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{label}</span>
                        </NavLink>
                      ),
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-[#F0EDE6] px-3 py-3">
          {hasPermission('settings:view') &&
            (subscriptionLocked ? (
              <div
                role="link"
                aria-disabled="true"
                title={subscriptionTooltip}
                className="group relative flex cursor-not-allowed items-center gap-2.5 rounded-full px-3.5 py-2 text-[12.5px] font-medium text-[#9CA3AF] opacity-60"
              >
                <Settings className="h-4 w-4 shrink-0" />
                <span>Settings</span>
                <span
                  role="tooltip"
                  className="pointer-events-none absolute bottom-full left-2 z-50 mb-1 hidden w-52 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-white shadow-lg group-hover:block"
                >
                  {subscriptionTooltip}
                </span>
              </div>
            ) : (
              <NavLink
                to="/app/settings"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-full px-3.5 py-2 text-[12.5px] font-medium transition-colors ${isActive
                    ? 'brand-nav-active'
                    : 'text-[#4B5563] hover:bg-[#F5F3EE] hover:text-[#111827]'
                  }`
                }
              >
                <Settings className="h-4 w-4 shrink-0" />
                <span>Settings</span>
              </NavLink>
            ))}
          <div className="mt-2 flex items-center justify-between px-3 text-[10.5px] text-[#8A8F98]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#218765]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#218765]" />
              Live Sync
            </span>
            <span className="font-mono text-[10px] uppercase">{user?.businessType ?? 'COURIER'}</span>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 mx-4 mt-4 flex h-[52px] items-center justify-between gap-4 rounded-full border border-[#EAE7E1] bg-white px-4 shadow-[0_1px_3px_rgba(17,24,39,0.03)] sm:mx-6 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="rounded-full p-1.5 text-[#4B5563] hover:bg-[#F3F1EC] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Header breadcrumb" className="hidden items-center gap-1.5 text-[12px] sm:flex">
              <span className="text-[#9CA3AF]">{activeBreadcrumb.section}</span>
              <span className="text-[#D1D5DB]">/</span>
              <span className="font-semibold text-[#111827]">{activeBreadcrumb.page}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {hasPermission('shipments:view') && (
              <form onSubmit={handleSearchSubmit} className="relative hidden sm:block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Search tracking ID, customer..."
                  aria-label="Global shipment search"
                  className="w-52 rounded-full border border-[#EAE7E1] bg-[#FAF9F7] py-1.5 pl-8 pr-3.5 text-[12px] text-[#111827] placeholder:text-[#9CA3AF] transition-all focus:w-64 focus:border-[#E8501C] focus:bg-white focus:outline-none"
                />
              </form>
            )}

            {hasPermission('notifications:view') && (
              <Link
                to="/app/notifications"
                title="Notifications"
                aria-label="Notifications"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EAE7E1] bg-white text-[#4B5563] transition-colors hover:bg-[#FAF9F7] hover:text-[#111827]"
              >
                <Bell className="h-3.5 w-3.5" />
              </Link>
            )}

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
              securityHref="/app/security"
              onSignOut={() => setSignOutOpen(true)}
            />
          </div>
        </header>

        <main className="flex-1 p-4 sm:px-6 sm:py-5">
          {subscriptionLocked && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                <div>
                  <span className="font-semibold">
                    Subscription Payment Required ({user?.subscriptionStatus}):
                  </span>{' '}
                  Complete your subscription payment to unlock Bookings, Shipments, Roles,
                  and all operational features.
                </div>
                <Link
                  to="/app/billing?tab=subscription"
                  className="rounded-lg bg-[#E8501C] px-3 py-1.5 font-semibold text-white hover:bg-[#D44414]"
                >
                  Activate Subscription
                </Link>
              </div>
            )}
          <Outlet key={user?.id ?? 'anon'} />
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
