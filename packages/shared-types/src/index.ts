export type BusinessType = 'COURIER' | 'BROKER' | 'FORWARDER';

export type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'TRIAL' | 'CANCELLED';

export type UserStatus = 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'DEACTIVATED';

export interface ApiResponse<T> {
  success: true;
  data: T;
  meta?: PaginationMeta | Record<string, unknown>;
  correlationId: string;
  timestamp: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  correlationId: string;
  timestamp: string;
  path: string;
}

export interface PaginationMeta {
  page?: number;
  limit: number;
  total?: number;
  totalPages?: number;
  nextCursor?: string | null;
  hasMore: boolean;
}

export interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  status: TenantStatus;
  currency: string;
  timezone: string;
}

export interface HealthStatus {
  status: 'ok' | 'degraded' | 'down';
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  checks?: {
    database?: 'up' | 'down';
    redis?: 'up' | 'down';
  };
}

export type InquiryType = 'DEMO_REQUEST' | 'GENERAL_CONTACT';

export interface CreateInquiryPayload {
  inquiryType: InquiryType;
  fullName: string;
  email: string;
  companyName: string;
  phone?: string;
  businessType?: BusinessType;
  monthlyVolume?: string;
  interestedPlan?: string;
  message: string;
  website?: string;
}

export interface CreateInquiryResult {
  id: string;
  referenceId: string;
  inquiryType: InquiryType;
  submittedAt: string;
}

export interface PublicTrackingTimelineEvent {
  id: string;
  status: string;
  location: string;
  description: string;
  occurredAt: string;
}

export interface PublicTrackingResult {
  trackingNumber: string;
  status: string;
  origin: string;
  destination: string;
  estimatedDelivery: string | null;
  timeline: PublicTrackingTimelineEvent[];
}

export type LocationType = 'BRANCH' | 'HUB' | 'WAREHOUSE' | 'ZONE';

export interface UserLocationAssignmentDto {
  id: string;
  locationType: LocationType;
  locationId: string;
  locationName: string;
}

export interface AuthUserProfile {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  businessType: BusinessType;
  employeeId: string;
  email: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  phone: string | null;
  status: UserStatus;
  isPlatformAdmin: boolean;
  emailVerifiedAt: string | null;
  subscriptionStatus?: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | null;
  subscriptionPlanName?: string | null;
  roles: Array<{ id: string; code: string; name: string }>;
  permissions: string[];
  locations: UserLocationAssignmentDto[];
  branding?: {
    displayName: string;
    primaryColor: string;
    accentColor: string;
    logoUrl?: string | null;
  } | null;
}

export interface RoleSummary {
  id: string;
  tenantId: string | null;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isActive: boolean;
  permissions: string[];
}

export interface PermissionCatalogItem {
  id: string;
  code: string;
  resource: string;
  action: string;
  description: string | null;
}

export interface TenantUserSummary {
  id: string;
  tenantId: string;
  employeeId: string;
  email: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  phone: string | null;
  status: UserStatus;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  parentUserId?: string | null;
  parentUser?: {
    id: string;
    employeeId: string;
    firstName: string;
    lastName: string;
  } | null;
  roles: Array<{ id: string; code: string; name: string }>;
  locations: UserLocationAssignmentDto[];
}
