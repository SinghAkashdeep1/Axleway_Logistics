import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateHubDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(32) code!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(140) name!: string;
  @ApiProperty({ enum: ['SORTING_CENTER', 'GATEWAY', 'PORT_FACILITY', 'LAST_MILE_DEPOT'] })
  @IsEnum(['SORTING_CENTER', 'GATEWAY', 'PORT_FACILITY', 'LAST_MILE_DEPOT'])
  hubType!: 'SORTING_CENTER' | 'GATEWAY' | 'PORT_FACILITY' | 'LAST_MILE_DEPOT';
  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(240) addressLine1!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) city!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) state!: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(10) postalCode!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() @MaxLength(160) email?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) capacityParcels?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() longitude?: number;
}

export class UpdateHubDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(140) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) capacityParcels?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class HubOperationDto {
  @ApiProperty() @IsString() shipmentId!: string;
  @ApiProperty({ enum: ['RECEIVE', 'SCAN', 'DISPATCH', 'TRANSFER'] })
  @IsEnum(['RECEIVE', 'SCAN', 'DISPATCH', 'TRANSFER'])
  actionType!: 'RECEIVE' | 'SCAN' | 'DISPATCH' | 'TRANSFER';
  @ApiPropertyOptional() @IsOptional() @IsString() toHubId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) notes?: string;
}
