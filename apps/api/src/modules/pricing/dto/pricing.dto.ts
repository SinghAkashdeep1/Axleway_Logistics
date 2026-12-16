import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ChargeType, ServiceLevel } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateRateCardDto {
  @ApiProperty({ example: 'RC-STD-NYC-CHI' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'NYC to Chicago Standard Rate Card' })
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  name!: string;

  @ApiProperty({ enum: ServiceLevel })
  @IsEnum(ServiceLevel)
  serviceType!: ServiceLevel;

  @ApiPropertyOptional({ example: 'ZONE-NYC-METRO' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  originZoneCode?: string;

  @ApiPropertyOptional({ example: 'ZONE-CHI-METRO' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  destinationZoneCode?: string;

  @ApiProperty({ example: 9.5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  baseRateUsd!: number;

  @ApiProperty({ example: 1.25 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  perLbRateUsd!: number;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minWeightLbs?: number;

  @ApiPropertyOptional({ example: 8.25, default: 8.25 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  taxRatePercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateAdditionalChargeDto {
  @ApiProperty({ example: 'CHG-FRAGILE' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Fragile Handling Surcharge' })
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  name!: string;

  @ApiProperty({ enum: ChargeType, default: ChargeType.FIXED })
  @IsEnum(ChargeType)
  chargeType!: ChargeType;

  @ApiProperty({ example: 4.5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amountUsd!: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CalculateChargeDto {
  @ApiProperty({ enum: ServiceLevel })
  @IsEnum(ServiceLevel)
  serviceType!: ServiceLevel;

  @ApiProperty({ example: 7.5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  weightLbs!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  lengthIn?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  widthIn?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  heightIn?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  originZoneCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  destinationZoneCode?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  additionalChargeCodes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  asOfDate?: string;
}
