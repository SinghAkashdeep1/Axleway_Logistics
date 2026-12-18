import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsInternationalPhone } from '../../../common/validators/international-phone.validator';

export class CreateAgentDto {
  @ApiProperty()
  @IsString({ message: 'Agent code must be text' })
  @IsNotEmpty({ message: 'Agent code is required (e.g. AGT-NCR-003)' })
  @MinLength(2, { message: 'Agent code must be at least 2 characters' })
  @MaxLength(32, { message: 'Agent code must not exceed 32 characters' })
  agentCode!: string;

  @ApiProperty()
  @IsString({ message: 'Full name must be text' })
  @IsNotEmpty({ message: 'Agent full name is required' })
  @MinLength(2, { message: 'Full name must be at least 2 characters' })
  @MaxLength(140, { message: 'Full name must not exceed 140 characters' })
  fullName!: string;

  @ApiProperty()
  @IsString({ message: 'Contact phone must be text' })
  @IsNotEmpty({ message: 'Contact phone number is required' })
  @MaxLength(32, { message: 'Contact phone must not exceed 32 characters' })
  @IsInternationalPhone()
  phone!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail({}, { message: 'Please provide a valid email address' })
  @MaxLength(160, { message: 'Email must not exceed 160 characters' })
  email?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() userId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hubId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'Zone name must not exceed 100 characters' })
  zoneName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60, { message: 'Vehicle type must not exceed 60 characters' })
  vehicleType?: string;
}

export class UpdateAgentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Full name must be at least 2 characters' })
  @MaxLength(140, { message: 'Full name must not exceed 140 characters' })
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32, { message: 'Contact phone must not exceed 32 characters' })
  @IsInternationalPhone({ allowEmpty: true })
  phone?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() userId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hubId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) zoneName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) vehicleType?: string;

  @ApiPropertyOptional({ enum: ['AVAILABLE', 'ON_ROUTE', 'OFF_DUTY'] })
  @IsOptional()
  @IsEnum(['AVAILABLE', 'ON_ROUTE', 'OFF_DUTY'], {
    message: 'Availability must be AVAILABLE, ON_ROUTE, or OFF_DUTY',
  })
  availability?: 'AVAILABLE' | 'ON_ROUTE' | 'OFF_DUTY';

  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
