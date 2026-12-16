import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { IsInternationalPhone } from '../../../common/validators/international-phone.validator';

export class CreatePickupDto {
  @ApiPropertyOptional() @IsOptional() @IsString() shipmentId?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(160) customerName!: string;
  @ApiProperty() @IsString() @MaxLength(32) @IsInternationalPhone() contactPhone!: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(240) pickupAddress!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) city!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) state!: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(10) postalCode!: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() scheduledAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class SchedulePickupDto {
  @ApiProperty() @IsDateString() scheduledAt!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class AssignPickupAgentDto {
  @ApiProperty() @IsString() agentId!: string;
}

export class ConfirmPickupDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(140) idempotencyKey?: string;
}

export class FailPickupDto {
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(255) failureReason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(140) idempotencyKey?: string;
}
