import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateZoneDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(32) code!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(140) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hubId?: string;
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) postalCodes!: string[];
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  supportedServices!: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  assignedAgentIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsObject() boundaryGeoJson?: Record<string, unknown>;
}

export class UpdateZoneDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(140) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hubId?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  postalCodes?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedServices?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  assignedAgentIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateHubRouteDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(32) code!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(140) name!: string;
  @ApiProperty() @IsUUID() originHubId!: string;
  @ApiProperty() @IsUUID() destinationHubId!: string;
  @ApiProperty() @IsInt() @Min(1) transitHours!: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) distanceMiles?: number;
  @ApiProperty({ enum: ['LINEHAUL_TRUCK', 'AIR_CARGO', 'SEA_RORO'] })
  @IsEnum(['LINEHAUL_TRUCK', 'AIR_CARGO', 'SEA_RORO'])
  transportMode!: 'LINEHAUL_TRUCK' | 'AIR_CARGO' | 'SEA_RORO';
}

export class UpdateHubRouteDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) transitHours?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
