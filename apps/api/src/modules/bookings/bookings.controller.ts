import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { BookingStatus, BusinessType } from '@prisma/client';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { BookingsService } from './bookings.service';
import { CreateBookingDto, UpdateBookingDto, UpdateBookingStatusDto } from './dto/booking.dto';

@ApiTags('Bookings')
@ApiCookieAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  @RequirePermissions('bookings:view')
  @ApiOperation({ summary: 'List bookings with search, filters, and pagination' })
  async list(
    @CurrentUser() user: AuthUserProfile,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: BookingStatus,
    @Query('businessType') businessType?: BusinessType,
  ) {
    return this.bookingsService.listBookings(user.tenantId, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
      search,
      status,
      businessType,
    });
  }

  @Get(':id')
  @RequirePermissions('bookings:view')
  @ApiOperation({ summary: 'Get booking detail with shipments and history' })
  async getOne(@CurrentUser() user: AuthUserProfile, @Param('id') id: string) {
    return this.bookingsService.getBookingDetail(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('bookings:create')
  @ApiOperation({ summary: 'Create a booking (Courier, Broker, or Forwarder)' })
  async create(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateBookingDto) {
    return this.bookingsService.createBooking(user.tenantId, user.id, dto);
  }

  @Patch(':id')
  @RequirePermissions('bookings:update')
  @ApiOperation({ summary: 'Edit an existing booking' })
  async update(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateBookingDto,
  ) {
    return this.bookingsService.updateBooking(user.tenantId, user.id, id, dto);
  }

  @Patch(':id/status')
  @RequirePermissions('bookings:update')
  @ApiOperation({ summary: 'Update booking status' })
  async updateStatus(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateBookingStatusDto,
  ) {
    return this.bookingsService.updateStatus(user.tenantId, user.id, id, dto.status, dto.notes);
  }
}
