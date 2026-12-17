import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { ArrowRight, MapPin, Menu, Phone, ShieldCheck, X } from 'lucide-react';
import { AxlewayLogo } from '@/components/ui/AxlewayLogo';
import { useAuth } from '@/features/auth/AuthContext';

const PUBLIC_NAV = [
  { to: '/features', label: 'Features' },
  { to: '/solutions', label: 'Solutions' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/about', label: 'About' },
  { to: '/track', label: 'Track Shipment' },
  { to: '/contact', label: 'Contact' },
];

export function MarketingLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user } = useAuth();
  const dashboardPath = user?.isPlatformAdmin ? '/super-admin' : '/dashboard';
  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || 'LF'
    : '';

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-navy-950 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-[#EFECE8] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            onClick={() => window.scrollTo({ top: 0, left: 0, behavior: 'smooth' })}
            className="flex items-center"
            aria-label="Axleway Home"
          >
            <AxlewayLogo className="h-6" />
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-5 md:flex">
            {PUBLIC_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `text-sm font-medium transition-colors ${
                    isActive
                      ? 'rounded-full bg-[#FFF2EB] px-3 py-1.5 text-[#F25C19]'
                      : 'rounded-full px-3 py-1.5 text-slate-600 hover:bg-[#FAF7F4] hover:text-[#141312]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <>
                <div className="flex items-center gap-2 rounded-lg border border-[#EAE6E1] bg-[#FAF7F4] px-3 py-1.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#141312] text-[10px] font-semibold text-white">
                    {initials}
                  </span>
                  <span className="text-xs font-semibold text-[#141312]">
                    {user.firstName} {user.lastName}
                  </span>
                </div>
                <Link
                  to={dashboardPath}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F25C19] px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-orange-600/20 transition-all hover:-translate-y-0.5 hover:bg-[#E04E0E]"
                >
                  Dashboard
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-[#141312] transition-colors hover:bg-[#FAF7F4]"
                >
                  Sign In
                </Link>
                <Link
                  to="/contact?intent=demo"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F25C19] px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-orange-600/20 transition-all hover:-translate-y-0.5 hover:bg-[#E04E0E]"
                >
                  Request Demo
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col space-y-2">
              {PUBLIC_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive ? 'bg-blue-50 text-brand-600' : 'text-slate-700 hover:bg-slate-50'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <div className="mt-2 flex flex-col gap-2 border-t border-slate-100 pt-3">
                {user ? (
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg bg-[#2878B8] px-3 py-2 text-center text-sm font-semibold text-white"
                  >
                    Go to Dashboard ({user.firstName} {user.lastName})
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-lg border border-[#E1E7EC] px-3 py-2 text-center text-sm font-medium text-[#14283F]"
                    >
                      Sign In
                    </Link>
                    <Link
                      to="/contact?intent=demo"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-lg bg-[#F25C19] px-3 py-2 text-center text-sm font-semibold text-white"
                    >
                      Request Demo
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1">
        <Outlet />
      </main>

      <footer className="relative overflow-hidden bg-[#141312] text-slate-300">
        <div className="mx-auto max-w-7xl px-4 pt-16 pb-10 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <Link
                to="/"
                onClick={() => window.scrollTo({ top: 0, left: 0, behavior: 'smooth' })}
                className="inline-flex items-center"
                aria-label="Axleway Logistics"
              >
                <AxlewayLogo variant="dark" suffix="Logistics" className="h-7" />
              </Link>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
                Multi-tenant logistics operating system engineered for courier networks, customs
                brokers, and freight forwarders.
              </p>
              <div className="mt-5">
                <Link
                  to="/contact?intent=demo"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F25C19] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#E04E0E]"
                >
                  Request a Demo
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-6 space-y-2 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-[#F25C19]" />
                  <span>450 West 33rd Street, Suite 400, New York, NY 10001, USA</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-[#F25C19]" />
                  <span>+1 (212) 555-0140 · Mon–Fri 8:00 AM–6:00 PM EST</span>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                Platform
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to="/features" className="text-slate-400 hover:text-white">
                    All Capabilities
                  </Link>
                </li>
                <li>
                  <Link to="/pricing" className="text-slate-400 hover:text-white">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link to="/track" className="text-slate-400 hover:text-white">
                    Track Shipment
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard" className="text-slate-400 hover:text-white">
                    Operations Portal
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                Solutions
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to="/solutions#courier" className="text-slate-400 hover:text-white">
                    Courier Networks
                  </Link>
                </li>
                <li>
                  <Link to="/solutions#broker" className="text-slate-400 hover:text-white">
                    Logistics Brokers
                  </Link>
                </li>
                <li>
                  <Link to="/solutions#forwarder" className="text-slate-400 hover:text-white">
                    Freight Forwarders
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Company</h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to="/about" className="text-slate-400 hover:text-white">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link to="/faq" className="text-slate-400 hover:text-white">
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link to="/contact?intent=demo" className="text-slate-400 hover:text-white">
                    Request a Demo
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="text-slate-400 hover:text-white">
                    Submit a Query
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="text-slate-400 hover:text-white">
                    Customer Sign In
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs text-slate-400 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-4">
              <p>
                © {new Date().getFullYear()} Axleway Logistics Technologies. All rights reserved.
              </p>
              <Link to="/privacy" className="text-slate-400 hover:text-white">
                Privacy Policy
              </Link>
              <Link to="/terms" className="text-slate-400 hover:text-white">
                Terms of Service
              </Link>
            </div>
            <div className="flex items-center gap-2 text-slate-400">
              <ShieldCheck className="h-4 w-4 text-[#F25C19]" />
              <span>Tenant-Isolated PostgreSQL · USD / America/New_York</span>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none mt-8 select-none text-center text-[13vw] font-black leading-none tracking-tighter text-white/[0.03] sm:text-[11vw]"
          >
            LOGISTICS
          </div>
        </div>
      </footer>
    </div>
  );
}
