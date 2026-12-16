import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateBranchDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(32) code!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(140) name!: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(240) addressLine1!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) city!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) state!: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(10) postalCode!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() @MaxLength(160) email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) managerName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) operatingHours?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowPickup?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowCod?: boolean;
}

export class UpdateBranchDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(140) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(240) addressLine1?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) state?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) postalCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() @MaxLength(160) email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) managerName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) operatingHours?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowPickup?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowCod?: boolean;
}

export class UpdateBranchStatusDto {
  @ApiProperty() @IsBoolean() isActive!: boolean;
}
