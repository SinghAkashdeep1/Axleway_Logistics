import { Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary';
import { FullScreenLoader, GlobalApiLoader } from '@/components/feedback/FullScreenLoader';
import { ToastProvider } from '@/components/feedback/ToastContext';
import { AuthProvider } from '@/features/auth/AuthContext';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { PlatformAdminRoute } from '@/features/auth/PlatformAdminRoute';
import { lazyNamed } from '@/lib/lazyLoad';

const AppShell = lazyNamed(() => import('@/components/layout/AppShell'), 'AppShell');
const MarketingLayout = lazyNamed(
  () => import('@/components/layout/MarketingLayout'),
  'MarketingLayout',
);
const SuperAdminShell = lazyNamed(
  () => import('@/components/layout/SuperAdminShell'),
  'SuperAdminShell',
);
const LandingPage = lazyNamed(() => import('@/app/LandingPage'), 'LandingPage');

const FeaturesPage = lazyNamed(
  () => import('@/features/marketing/pages/FeaturesPage'),
  'FeaturesPage',
);
const SolutionsPage = lazyNamed(
  () => import('@/features/marketing/pages/SolutionsPage'),
  'SolutionsPage',
);
const PricingPage = lazyNamed(
  () => import('@/features/marketing/pages/PricingPage'),
  'PricingPage',
);
const ContactPage = lazyNamed(
  () => import('@/features/marketing/pages/ContactPage'),
  'ContactPage',
);
const AboutPage = lazyNamed(
  () => import('@/features/marketing/pages/AboutPage'),
  'AboutPage',
);
const FaqPage = lazyNamed(
  () => import('@/features/marketing/pages/FaqPage'),
  'FaqPage',
);
const PrivacyPolicyPage = lazyNamed(
  () => import('@/features/marketing/pages/LegalPage'),
  'PrivacyPolicyPage',
);
const TermsOfServicePage = lazyNamed(
  () => import('@/features/marketing/pages/LegalPage'),
  'TermsOfServicePage',
);
const DashboardPage = lazyNamed(
  () => import('@/features/dashboard/DashboardPage'),
  'DashboardPage',
);
const TrackingPage = lazyNamed(() => import('@/features/tracking/TrackingPage'), 'TrackingPage');
const LoginPage = lazyNamed(() => import('@/features/auth/LoginPage'), 'LoginPage');
const ForgotPasswordPage = lazyNamed(
  () => import('@/features/auth/ForgotPasswordPage'),
  'ForgotPasswordPage',
);
const ResetPasswordPage = lazyNamed(
  () => import('@/features/auth/ResetPasswordPage'),
  'ResetPasswordPage',
);
const UnauthorizedPage = lazyNamed(
  () => import('@/features/auth/UnauthorizedPage'),
  'UnauthorizedPage',
);
const UsersPage = lazyNamed(() => import('@/features/users/UsersPage'), 'UsersPage');
const RolesPage = lazyNamed(() => import('@/features/roles/RolesPage'), 'RolesPage');
const SecurityPage = lazyNamed(() => import('@/features/security/SecurityPage'), 'SecurityPage');
const CompanyProfileBrandingPage = lazyNamed(
  () => import('@/features/companies/CompanyProfileBrandingPage'),
  'CompanyProfileBrandingPage',
);
const BranchesPage = lazyNamed(() => import('@/features/companies/BranchesPage'), 'BranchesPage');
const LocationsPage = lazyNamed(
  () => import('@/features/companies/LocationsPage'),
  'LocationsPage',
);
const CompanySettingsPage = lazyNamed(
  () => import('@/features/settings/CompanySettingsPage'),
  'CompanySettingsPage',
);
const SuperAdminDashboardPage = lazyNamed(
  () => import('@/features/tenants/SuperAdminDashboardPage'),
  'SuperAdminDashboardPage',
);
const SuperAdminTenantsPage = lazyNamed(
  () => import('@/features/tenants/SuperAdminTenantsPage'),
  'SuperAdminTenantsPage',
);
const SuperAdminTenantDetailPage = lazyNamed(
  () => import('@/features/tenants/SuperAdminTenantDetailPage'),
  'SuperAdminTenantDetailPage',
);
const SuperAdminUsersPage = lazyNamed(
  () => import('@/features/tenants/SuperAdminUsersPage'),
  'SuperAdminUsersPage',
);
const SuperAdminInquiriesPage = lazyNamed(
  () => import('@/features/tenants/SuperAdminInquiriesPage'),
  'SuperAdminInquiriesPage',
);
const CompanyOnboardingPage = lazyNamed(
  () => import('@/features/tenants/CompanyOnboardingPage'),
  'CompanyOnboardingPage',
);
const SuperAdminPlansPage = lazyNamed(
  () => import('@/features/tenants/SuperAdminPlansPage'),
  'SuperAdminPlansPage',
);
const SuperAdminSettingsPage = lazyNamed(
  () => import('@/features/tenants/SuperAdminSettingsPage'),
  'SuperAdminSettingsPage',
);
const BookingsPage = lazyNamed(() => import('@/features/bookings/BookingsPage'), 'BookingsPage');
const BookingFormPage = lazyNamed(
  () => import('@/features/bookings/BookingFormPage'),
  'BookingFormPage',
);
const BookingDetailPage = lazyNamed(
  () => import('@/features/bookings/BookingDetailPage'),
  'BookingDetailPage',
);
const ShipmentsPage = lazyNamed(
  () => import('@/features/shipments/ShipmentsPage'),
  'ShipmentsPage',
);
const CreateShipmentPage = lazyNamed(
  () => import('@/features/shipments/CreateShipmentPage'),
  'CreateShipmentPage',
);
const ShipmentDetailPage = lazyNamed(
  () => import('@/features/shipments/ShipmentDetailPage'),
  'ShipmentDetailPage',
);
const BulkImportPage = lazyNamed(
  () => import('@/features/shipments/BulkImportPage'),
  'BulkImportPage',
);
const PickupsPage = lazyNamed(() => import('@/features/pickups/PickupsPage'), 'PickupsPage');
const DeliveriesPage = lazyNamed(
  () => import('@/features/deliveries/DeliveriesPage'),
  'DeliveriesPage',
);
const AgentsPage = lazyNamed(() => import('@/features/agents/AgentsPage'), 'AgentsPage');
const AgentDashboardPage = lazyNamed(
  () => import('@/features/agents/AgentDashboardPage'),
  'AgentDashboardPage',
);
const HubsPage = lazyNamed(() => import('@/features/hubs/HubsPage'), 'HubsPage');
const ZonesAndRoutesPage = lazyNamed(
  () => import('@/features/zones/ZonesAndRoutesPage'),
  'ZonesAndRoutesPage',
);
const FleetPage = lazyNamed(() => import('@/features/fleet/FleetPage'), 'FleetPage');
const CustomersPage = lazyNamed(
  () => import('@/features/customers/CustomersPage'),
  'CustomersPage',
);
const AppPricingPage = lazyNamed(() => import('@/features/pricing/PricingPage'), 'PricingPage');
const BillingPage = lazyNamed(() => import('@/features/billing/BillingPage'), 'BillingPage');
const SupportPage = lazyNamed(() => import('@/features/support/SupportPage'), 'SupportPage');
const NotificationsPage = lazyNamed(
  () => import('@/features/notifications/NotificationsPage'),
  'NotificationsPage',
);
const ReportsAnalyticsPage = lazyNamed(
  () => import('@/features/reports/ReportsAnalyticsPage'),
  'ReportsAnalyticsPage',
);
const AuditLogsPage = lazyNamed(() => import('@/features/audit/AuditLogsPage'), 'AuditLogsPage');

function RouteFallback() {
  return <FullScreenLoader overlay message="Loading page..." />;
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, hash]);

  return null;
}

export function App() {
  useEffect(() => {
    const preventImageDrag = (event: DragEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'IMG' || target.closest('img'))) {
        event.preventDefault();
      }
    };
    document.addEventListener('dragstart', preventImageDrag);
    return () => document.removeEventListener('dragstart', preventImageDrag);
  }, []);

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <AuthProvider>
          <GlobalApiLoader />
          <BrowserRouter>
            <ScrollToTop />
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route element={<MarketingLayout />}>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/features" element={<FeaturesPage />} />
                  <Route path="/solutions" element={<SolutionsPage />} />
                  <Route path="/pricing" element={<PricingPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/faq" element={<FaqPage />} />
                  <Route path="/privacy" element={<PrivacyPolicyPage />} />
                  <Route path="/terms" element={<TermsOfServicePage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/track" element={<TrackingPage />} />
                </Route>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/unauthorized" element={<UnauthorizedPage />} />

                {/* Super Admin Portal */}
                <Route
                  path="/super-admin"
                  element={
                    <PlatformAdminRoute>
                      <SuperAdminShell />
                    </PlatformAdminRoute>
                  }
                >
                  <Route index element={<SuperAdminDashboardPage />} />
                  <Route path="tenants" element={<SuperAdminTenantsPage />} />
                  <Route path="tenants/:id" element={<SuperAdminTenantDetailPage />} />
                  <Route path="users" element={<SuperAdminUsersPage />} />
                  <Route path="inquiries" element={<SuperAdminInquiriesPage />} />
                  <Route path="onboarding" element={<CompanyOnboardingPage />} />
                  <Route path="plans" element={<SuperAdminPlansPage />} />
                  <Route path="settings" element={<SuperAdminSettingsPage />} />
                </Route>

                {/* Company Admin & Operations Portal */}
                <Route
                  element={
                    <ProtectedRoute>
                      <AppShell />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route
                    path="/app/customers"
                    element={
                      <ProtectedRoute requiredPermissions={['customers:view']}>
                        <CustomersPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/pricing"
                    element={
                      <ProtectedRoute requiredPermissions={['pricing:view']}>
                        <AppPricingPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/billing"
                    element={
                      <ProtectedRoute requiredPermissions={['billing:view']}>
                        <BillingPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/support"
                    element={
                      <ProtectedRoute requiredPermissions={['support:view']}>
                        <SupportPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/notifications"
                    element={
                      <ProtectedRoute requiredPermissions={['notifications:view']}>
                        <NotificationsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/reports"
                    element={
                      <ProtectedRoute requiredPermissions={['reports:view']}>
                        <ReportsAnalyticsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/audit"
                    element={
                      <ProtectedRoute requiredPermissions={['audit:view']}>
                        <AuditLogsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/bookings"
                    element={
                      <ProtectedRoute requiredPermissions={['bookings:view']}>
                        <BookingsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/bookings/new"
                    element={
                      <ProtectedRoute requiredPermissions={['bookings:create']}>
                        <BookingFormPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/bookings/:id"
                    element={
                      <ProtectedRoute requiredPermissions={['bookings:view']}>
                        <BookingDetailPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/bookings/:id/edit"
                    element={
                      <ProtectedRoute requiredPermissions={['bookings:update']}>
                        <BookingFormPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/shipments"
                    element={
                      <ProtectedRoute requiredPermissions={['shipments:view']}>
                        <ShipmentsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/shipments/new"
                    element={
                      <ProtectedRoute requiredPermissions={['shipments:create']}>
                        <CreateShipmentPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/shipments/import"
                    element={
                      <ProtectedRoute requiredPermissions={['shipments:create']}>
                        <BulkImportPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/shipments/:id"
                    element={
                      <ProtectedRoute requiredPermissions={['shipments:view']}>
                        <ShipmentDetailPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/pickups"
                    element={
                      <ProtectedRoute requiredPermissions={['pickups:view']}>
                        <PickupsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/deliveries"
                    element={
                      <ProtectedRoute requiredPermissions={['deliveries:view']}>
                        <DeliveriesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/agents"
                    element={
                      <ProtectedRoute requiredPermissions={['agents:view']}>
                        <AgentsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/app/agent-dashboard" element={<AgentDashboardPage />} />
                  <Route path="/app/tracking" element={<TrackingPage embedded />} />
                  <Route
                    path="/app/hubs"
                    element={
                      <ProtectedRoute requiredPermissions={['hubs:view']}>
                        <HubsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/zones"
                    element={
                      <ProtectedRoute requiredPermissions={['zones:view']}>
                        <ZonesAndRoutesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/fleet"
                    element={
                      <ProtectedRoute requiredPermissions={['fleet:view']}>
                        <FleetPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/company"
                    element={
                      <ProtectedRoute requiredPermissions={['tenants:view']}>
                        <CompanyProfileBrandingPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/branches"
                    element={
                      <ProtectedRoute requiredPermissions={['branches:view']}>
                        <BranchesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/locations"
                    element={
                      <ProtectedRoute requiredPermissions={['hubs:view']}>
                        <LocationsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/users"
                    element={
                      <ProtectedRoute requiredPermissions={['users:view']}>
                        <UsersPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/roles"
                    element={
                      <ProtectedRoute requiredPermissions={['roles:view']}>
                        <RolesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/settings"
                    element={
                      <ProtectedRoute requiredPermissions={['settings:view']}>
                        <CompanySettingsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/app/security" element={<SecurityPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
        </ToastProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
