import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { BusinessType } from '@logistics/shared-types';
import {
  IsDateString,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateBookingDto {
  @ApiProperty({ enum: ['COURIER', 'BROKER', 'FORWARDER'] })
  @IsEnum(['COURIER', 'BROKER', 'FORWARDER'])
  businessType!: BusinessType;

  @ApiProperty({ example: 'Shopee Merchant Hub NCR' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  customerName!: string;

  @ApiProperty({ enum: ['EXPRESS', 'STANDARD', 'SAME_DAY', 'FREIGHT'] })
  @IsEnum(['EXPRESS', 'STANDARD', 'SAME_DAY', 'FREIGHT'])
  serviceType!: 'EXPRESS' | 'STANDARD' | 'SAME_DAY' | 'FREIGHT';

  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hubId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() pickupScheduleAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;

  @ApiPropertyOptional({ description: 'Conditional fields for Courier, Broker, or Forwarder' })
  @IsOptional()
  @IsObject()
  workflowData?: Record<string, unknown>;
}

export class UpdateBookingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  customerName?: string;
  @ApiPropertyOptional({ enum: ['EXPRESS', 'STANDARD', 'SAME_DAY', 'FREIGHT'] })
  @IsOptional()
  @IsEnum(['EXPRESS', 'STANDARD', 'SAME_DAY', 'FREIGHT'])
  serviceType?: 'EXPRESS' | 'STANDARD' | 'SAME_DAY' | 'FREIGHT';
  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hubId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() pickupScheduleAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() workflowData?: Record<string, unknown>;
}

export class UpdateBookingStatusDto {
  @ApiProperty({ enum: ['DRAFT', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] })
  @IsEnum(['DRAFT', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])
  status!: 'DRAFT' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) notes?: string;
}
