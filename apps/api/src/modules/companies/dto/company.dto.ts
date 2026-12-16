import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsInternationalPhone } from '../../../common/validators/international-phone.validator';

export class UpdateCompanyProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(180) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(220) legalName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) taxId?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() @MaxLength(160) email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) @IsInternationalPhone({ allowEmpty: true }) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(240) addressLine1?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) state?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) postalCode?: string;
}

export class UpdateCompanySettingsDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(20) waybillPrefix!: string;
  @ApiProperty() @IsBoolean() enableCod!: boolean;
  @ApiProperty() @IsBoolean() enableBrokerageWorkflow!: boolean;
  @ApiProperty() @IsBoolean() enableForwardingWorkflow!: boolean;
  @ApiProperty() @IsBoolean() autoAssignDispatch!: boolean;
  @ApiProperty() @IsInt() @Min(1) @Max(720) slaTargetHours!: number;
}

export class CreateWarehouseDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(32) code!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(140) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() branchId?: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(240) addressLine1!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) city!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) state!: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(10) postalCode!: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) capacitySqft?: number;
}
