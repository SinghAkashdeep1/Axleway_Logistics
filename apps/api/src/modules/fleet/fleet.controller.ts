import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { hasPaginationQuery, paginateArray } from '../../common/pagination/pagination.util';
import { CreateTripDto, CreateVehicleDto, UpdateVehicleDto } from './dto/fleet.dto';
import { FleetService } from './fleet.service';

@ApiTags('Fleet')
@ApiCookieAuth()
@Controller('fleet')
export class FleetController {
  constructor(private readonly fleetService: FleetService) {}

  @Get('dashboard')
  @RequirePermissions('fleet:view')
  @ApiOperation({ summary: 'Fleet dashboard KPIs and recent trip summaries' })
  async dashboard(@CurrentUser() user: AuthUserProfile) {
    return this.fleetService.getDashboard(user.tenantId);
  }

  @Get('vehicles')
  @RequirePermissions('fleet:view')
  @ApiOperation({ summary: 'List fleet vehicles' })
  async listVehicles(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const items = await this.fleetService.listVehicles(user.tenantId);
    return hasPaginationQuery(page, limit) ? paginateArray(items, page, limit) : items;
  }

  @Post('vehicles')
  @RequirePermissions('fleet:create')
  @ApiOperation({ summary: 'Create a fleet vehicle record' })
  async createVehicle(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateVehicleDto) {
    return this.fleetService.createVehicle(user.tenantId, dto);
  }

  @Patch('vehicles/:id')
  @RequirePermissions('fleet:update')
  @ApiOperation({ summary: 'Update vehicle availability, maintenance, driver, or route' })
  async updateVehicle(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateVehicleDto,
  ) {
    return this.fleetService.updateVehicle(user.tenantId, id, dto);
  }

  @Post('trips')
  @RequirePermissions('fleet:update')
  @ApiOperation({ summary: 'Dispatch a fleet trip and assign vehicle/driver' })
  async createTrip(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateTripDto) {
    return this.fleetService.createTrip(user.tenantId, dto);
  }
}
