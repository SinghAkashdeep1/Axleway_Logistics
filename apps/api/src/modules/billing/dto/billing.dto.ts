import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateInvoiceDto {
  @ApiProperty()
  @IsUUID()
  shipmentId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  subtotalUsd?: number;

  @ApiPropertyOptional({ example: 8.25, default: 8.25 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  taxRatePercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dueAt?: string;
}

export class RecordCodCollectionDto {
  @ApiProperty()
  @IsUUID()
  shipmentId!: string;

  @ApiProperty({ example: 145 })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  collectedAmountUsd!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}

export class SettleCodDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  codRecordIds!: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}

export class InitiatePaymentDto {
  @ApiProperty()
  @IsUUID()
  invoiceId!: string;

  @ApiProperty({ example: 'STRIPE_DEMO' })
  @IsString()
  @MaxLength(60)
  provider!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(140)
  idempotencyKey?: string;
}

export class PaymentWebhookDto {
  @ApiProperty()
  @IsUUID()
  transactionId!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  providerRef!: string;

  @ApiProperty({ enum: ['SUCCEEDED', 'FAILED'] })
  @IsIn(['SUCCEEDED', 'FAILED'])
  status!: 'SUCCEEDED' | 'FAILED';

  @ApiProperty()
  @IsString()
  @MaxLength(140)
  idempotencyKey!: string;

  @ApiPropertyOptional()
  @IsOptional()
  metadata?: Record<string, unknown>;
}

export class VerifyStripeSessionDto {
  @ApiProperty({ example: 'cs_test_a1b2c3' })
  @IsString()
  @MaxLength(200)
  sessionId!: string;
}
