import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { LocationType, UserStatus } from '@logistics/shared-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateUserDto {
  @ApiPropertyOptional({
    example: 'MET-0004',
    description: 'Globally unique employee/user ID (auto-generated if omitted)',
  })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'Employee ID may only contain letters, numbers, hyphens, and underscores',
  })
  employeeId?: string;

  @ApiProperty({ example: 'john.ops@metroexpress.us' })
  @IsEmail()
  @MaxLength(180)
  email!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ example: 'Juan' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName!: string;

  @ApiPropertyOptional({ example: 'Maria' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  middleName?: string;

  @ApiPropertyOptional({ example: 'Dela Cruz' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastName?: string;

  @ApiPropertyOptional({ example: '+1 (212) 555-0140' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roleIds?: string[];
}

export class InviteUserDto {
  @ApiPropertyOptional({
    example: 'MET-0005',
    description: 'Globally unique employee/user ID (auto-generated if omitted)',
  })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'Employee ID may only contain letters, numbers, hyphens, and underscores',
  })
  employeeId?: string;

  @ApiProperty({ example: 'new.agent@metroexpress.us' })
  @IsEmail()
  @MaxLength(180)
  email!: string;

  @ApiProperty({ example: 'Elena' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName!: string;

  @ApiPropertyOptional({ example: 'Maria' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  middleName?: string;

  @ApiPropertyOptional({ example: 'Garcia' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastName?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roleIds?: string[];

  @ApiPropertyOptional({ minLength: 8, description: 'Optional initial password set by admin' })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  middleName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ minLength: 8, description: 'Optional new password set by admin' })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'] })
  @IsEnum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED'])
  status!: Extract<UserStatus, 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class AssignUserRolesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  roleIds!: string[];
}

export class LocationAssignmentItemDto {
  @ApiProperty({ enum: ['BRANCH', 'HUB', 'WAREHOUSE', 'ZONE'] })
  @IsEnum(['BRANCH', 'HUB', 'WAREHOUSE', 'ZONE'])
  locationType!: LocationType;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  locationId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  locationName!: string;
}

export class AssignUserLocationsDto {
  @ApiProperty({ type: [LocationAssignmentItemDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LocationAssignmentItemDto)
  locations!: LocationAssignmentItemDto[];
}
