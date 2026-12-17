import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class AssignDeliveriesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  shipmentIds!: string[];

  @ApiProperty() @IsUUID('4') agentId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) batchCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) notes?: string;
}

export class ReassignDeliveryDto {
  @ApiProperty() @IsUUID('4') shipmentId!: string;
  @ApiProperty() @IsUUID('4') newAgentId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) notes?: string;
}

export class RecordDeliveryAttemptDto {
  @ApiProperty({ enum: ['DELIVERED', 'FAILED', 'RESCHEDULED'] })
  @IsEnum(['DELIVERED', 'FAILED', 'RESCHEDULED'])
  outcome!: 'DELIVERED' | 'FAILED' | 'RESCHEDULED';

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) failureReason?: string;

  @ApiPropertyOptional({ enum: ['NONE', 'REDELIVER', 'RETURN_TO_ORIGIN', 'HOLD'] })
  @IsOptional()
  @IsEnum(['NONE', 'REDELIVER', 'RETURN_TO_ORIGIN', 'HOLD'])
  nextAction?: 'NONE' | 'REDELIVER' | 'RETURN_TO_ORIGIN' | 'HOLD';

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(140) idempotencyKey?: string;
}

export class CapturePodDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(140) recipientName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) recipientContact?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() signatureDataUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() photoEvidenceUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(140) idempotencyKey?: string;
}

export class AdvanceRtoDto {
  @ApiProperty({ enum: ['RETURN_INITIATED', 'RETURNING_TO_ORIGIN', 'RETURNED_TO_SENDER'] })
  @IsEnum(['RETURN_INITIATED', 'RETURNING_TO_ORIGIN', 'RETURNED_TO_SENDER'])
  targetStatus!: 'RETURN_INITIATED' | 'RETURNING_TO_ORIGIN' | 'RETURNED_TO_SENDER';

  @ApiProperty() @IsString() @MinLength(2) @MaxLength(160) location!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) reason?: string;
}
