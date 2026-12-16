import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { AuthUserProfile, LocationType } from '@logistics/shared-types';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const PLATFORM_ADMIN_KEY = 'isPlatformAdmin';
export const RequirePlatformAdmin = () => SetMetadata(PLATFORM_ADMIN_KEY, true);

export const PERMISSIONS_KEY = 'permissions';
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const LOCATION_ACCESS_KEY = 'locationAccess';
export interface LocationAccessRequirement {
  locationType: LocationType;
  paramName: string;
}
export const RequireLocationAccess = (locationType: LocationType, paramName = 'id') =>
  SetMetadata(LOCATION_ACCESS_KEY, { locationType, paramName } satisfies LocationAccessRequirement);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUserProfile => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthUserProfile }>();
    return request.user;
  },
);
