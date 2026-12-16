import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { BusinessType } from '@logistics/shared-types';
import { IsInternationalPhone } from '../../../common/validators/international-phone.validator';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateShipmentDto {
  @ApiPropertyOptional() @IsOptional() @IsString() bookingId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hubId?: string;
  @ApiPropertyOptional({ enum: ['COURIER', 'BROKER', 'FORWARDER'] })
  @IsOptional()
  @IsEnum(['COURIER', 'BROKER', 'FORWARDER'])
  businessType?: BusinessType;

  @ApiProperty({ enum: ['PARCEL', 'DOCUMENT', 'CARGO_LCL', 'CARGO_FCL', 'BROKERED'] })
  @IsEnum(['PARCEL', 'DOCUMENT', 'CARGO_LCL', 'CARGO_FCL', 'BROKERED'])
  shipmentType!: 'PARCEL' | 'DOCUMENT' | 'CARGO_LCL' | 'CARGO_FCL' | 'BROKERED';

  @ApiProperty({ enum: ['EXPRESS', 'STANDARD', 'SAME_DAY', 'FREIGHT'] })
  @IsEnum(['EXPRESS', 'STANDARD', 'SAME_DAY', 'FREIGHT'])
  selectedService!: 'EXPRESS' | 'STANDARD' | 'SAME_DAY' | 'FREIGHT';

  @ApiProperty({ enum: ['PREPAID', 'COD', 'CREDIT'] })
  @IsEnum(['PREPAID', 'COD', 'CREDIT'])
  paymentType!: 'PREPAID' | 'COD' | 'CREDIT';

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) customerName?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(140) senderName!: string;
  @ApiProperty() @IsString() @MaxLength(32) @IsInternationalPhone() senderPhone!: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(240) pickupAddress!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) originCity!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) originState!: string;
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(10) originPostalCode!: string;

  @ApiProperty() @IsString() @MinLength(2) @MaxLength(140) receiverName!: string;
  @ApiProperty() @IsString() @MaxLength(32) @IsInternationalPhone() receiverPhone!: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(240) destinationAddress!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) destinationCity!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) destinationState!: string;
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(10) destinationPostalCode!: string;

  @ApiProperty() @IsString() @MinLength(2) @MaxLength(240) parcelDescription!: string;
  @ApiProperty() @IsNumber() @Min(0.01) @Max(50000) weightLbs!: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) lengthIn?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) widthIn?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) heightIn?: number;
  @ApiProperty() @IsInt() @Min(1) @Max(10000) packageQuantity!: number;

  @ApiPropertyOptional() @IsOptional() @IsDateString() pickupScheduleAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) deliveryInstructions?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) codAmountUsd?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) freightFeeUsd?: number;
}

export class CancelShipmentDto {
  @ApiProperty({ example: 'Customer requested cancellation prior to rider pickup' })
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  reason!: string;
}

export class BulkShipmentActionDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  shipmentIds!: string[];

  @ApiProperty({ enum: ['CANCEL', 'MARK_IN_TRANSIT', 'ASSIGN_HUB'] })
  @IsEnum(['CANCEL', 'MARK_IN_TRANSIT', 'ASSIGN_HUB'])
  action!: 'CANCEL' | 'MARK_IN_TRANSIT' | 'ASSIGN_HUB';

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hubId?: string;
}

export class TransitionShipmentDto {
  @ApiProperty()
  @IsString()
  targetStatus!: string;

  @ApiProperty({ example: 'Newark East Coast Sorting Hub' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  location!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(140) assignedAgentName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(140) idempotencyKey?: string;
}

export class CreateExceptionDto {
  @ApiProperty({
    enum: [
      'FAILED_PICKUP',
      'FAILED_DELIVERY',
      'DELAYED_SHIPMENT',
      'DAMAGED_SHIPMENT',
      'LOST_SHIPMENT',
      'ON_HOLD',
      'RTO',
    ],
  })
  @IsEnum([
    'FAILED_PICKUP',
    'FAILED_DELIVERY',
    'DELAYED_SHIPMENT',
    'DAMAGED_SHIPMENT',
    'LOST_SHIPMENT',
    'ON_HOLD',
    'RTO',
  ])
  exceptionType!:
    | 'FAILED_PICKUP'
    | 'FAILED_DELIVERY'
    | 'DELAYED_SHIPMENT'
    | 'DAMAGED_SHIPMENT'
    | 'LOST_SHIPMENT'
    | 'ON_HOLD'
    | 'RTO';

  @ApiProperty() @IsString() @MinLength(5) @MaxLength(500) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() responsibleUserId?: string;
}

export class ResolveExceptionDto {
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(500) resolution!: string;
}

export class UpdateShipmentDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) customerName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(140) senderName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) @IsInternationalPhone({ allowEmpty: true }) senderPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(4) @MaxLength(240) pickupAddress?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(140) receiverName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) @IsInternationalPhone({ allowEmpty: true }) receiverPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(4) @MaxLength(240) destinationAddress?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(100) destinationCity?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(100) destinationState?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(5) @MaxLength(10) destinationPostalCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(240) parcelDescription?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.01) @Max(50000) weightLbs?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) lengthIn?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) widthIn?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) heightIn?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(10000) packageQuantity?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) deliveryInstructions?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hubId?: string;
}
