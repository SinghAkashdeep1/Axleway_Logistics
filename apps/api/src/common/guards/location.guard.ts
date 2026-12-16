import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { LOCATION_ACCESS_KEY, type LocationAccessRequirement } from '../decorators/auth.decorators';
import type { AuthenticatedRequest } from './auth.guard';

@Injectable()
export class LocationGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requirement = this.reflector.getAllAndOverride<LocationAccessRequirement | undefined>(
      LOCATION_ACCESS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requirement) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException({
        code: 'LOCATION_ACCESS_DENIED',
        message: 'Authenticated user required for location check',
      });
    }

    // Users with no location restrictions have tenant-wide access;
    // users with assigned locations are restricted to those locations.
    if (user.locations.length === 0) {
      return true;
    }

    const targetLocationId =
      request.params?.[requirement.paramName] ?? request.query?.[requirement.paramName];

    if (!targetLocationId) {
      return true;
    }

    const allowed = user.locations.some(
      (loc) => loc.locationType === requirement.locationType && loc.locationId === targetLocationId,
    );

    if (!allowed) {
      throw new ForbiddenException({
        code: 'LOCATION_ACCESS_DENIED',
        message: `You are not authorized to access ${requirement.locationType.toLowerCase()} "${targetLocationId}"`,
      });
    }

    return true;
  }
}
