import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { loadAppConfig } from './config/app.config';
import { DatabaseModule } from './database/database.module';
import { RedisModule } from './redis/redis.module';
import { AuthGuard } from './common/guards/auth.guard';
import { CsrfGuard } from './common/guards/csrf.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { LocationGuard } from './common/guards/location.guard';
import { PlatformAdminGuard } from './common/guards/platform-admin.guard';
import { SubscriptionGuard } from './common/guards/subscription.guard';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';
import { CorrelationAndResponseInterceptor } from './common/interceptors/response.interceptor';
import { AgentsModule } from './modules/agents/agents.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BillingModule } from './modules/billing/billing.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { BranchesModule } from './modules/branches/branches.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { CustomersModule } from './modules/customers/customers.module';
import { DeliveriesModule } from './modules/deliveries/deliveries.module';
import { FleetModule } from './modules/fleet/fleet.module';
import { HealthModule } from './modules/health/health.module';
import { HubsModule } from './modules/hubs/hubs.module';
import { MarketingModule } from './modules/marketing/marketing.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { PickupsModule } from './modules/pickups/pickups.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RolesModule } from './modules/roles/roles.module';
import { ShipmentsModule } from './modules/shipments/shipments.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { SuperAdminModule } from './modules/super-admin/super-admin.module';
import { SupportModule } from './modules/support/support.module';
import { TrackingModule } from './modules/tracking/tracking.module';
import { UsersModule } from './modules/users/users.module';
import { ZonesModule } from './modules/zones/zones.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: loadAppConfig,
      envFilePath: ['../../.env', '.env'],
    }),
    DatabaseModule,
    RedisModule,
    AgentsModule,
    AuditModule,
    AuthModule,
    BillingModule,
    BookingsModule,
    BranchesModule,
    CompaniesModule,
    CustomersModule,
    DeliveriesModule,
    FleetModule,
    HealthModule,
    HubsModule,
    MarketingModule,
    NotificationsModule,
    PermissionsModule,
    PickupsModule,
    PricingModule,
    ReportsModule,
    RolesModule,
    ShipmentsModule,
    SubscriptionsModule,
    SuperAdminModule,
    SupportModule,
    TrackingModule,
    UsersModule,
    ZonesModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PlatformAdminGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
    {
      provide: APP_GUARD,
      useClass: LocationGuard,
    },
    {
      provide: APP_GUARD,
      useClass: SubscriptionGuard,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalHttpExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: CorrelationAndResponseInterceptor,
    },
  ],
})
export class AppModule {}
