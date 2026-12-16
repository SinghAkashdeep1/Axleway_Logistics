import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import type { AuthUserProfile } from '@logistics/shared-types';
import { CustomersService } from './customers.service';
import {
  CreateCustomerAddressDto,
  CreateCustomerDto,
  ListCustomersQueryDto,
  UpdateCustomerDto,
} from './dto/customer.dto';

@ApiTags('Customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  @RequirePermissions('customers:view')
  @ApiOperation({ summary: 'List customers for current tenant' })
  list(@CurrentUser() user: AuthUserProfile, @Query() query: ListCustomersQueryDto) {
    return this.customersService.list(user.tenantId, query);
  }

  @Get(':id')
  @RequirePermissions('customers:view')
  @ApiOperation({ summary: 'Get customer details with addresses, shipments, and invoices' })
  getById(@CurrentUser() user: AuthUserProfile, @Param('id') id: string) {
    return this.customersService.getById(user.tenantId, id);
  }

  @Post()
  @RequirePermissions('customers:create')
  @ApiOperation({ summary: 'Create a customer record' })
  create(@CurrentUser() user: AuthUserProfile, @Body() dto: CreateCustomerDto) {
    return this.customersService.create(user.tenantId, dto);
  }

  @Patch(':id')
  @RequirePermissions('customers:update')
  @ApiOperation({ summary: 'Update a customer record' })
  update(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.customersService.update(user.tenantId, id, dto);
  }

  @Post(':id/addresses')
  @RequirePermissions('customers:update')
  @ApiOperation({ summary: 'Add an address to a customer' })
  addAddress(
    @CurrentUser() user: AuthUserProfile,
    @Param('id') id: string,
    @Body() dto: CreateCustomerAddressDto,
  ) {
    return this.customersService.addAddress(user.tenantId, id, dto);
  }
}
