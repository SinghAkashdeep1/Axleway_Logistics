import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { BusinessType, InquiryType } from '@logistics/shared-types';
import { IsInternationalPhone } from '../../../common/validators/international-phone.validator';

export class CreateInquiryDto {
  @ApiProperty({ enum: ['DEMO_REQUEST', 'GENERAL_CONTACT'] })
  @IsEnum(['DEMO_REQUEST', 'GENERAL_CONTACT'])
  inquiryType!: InquiryType;

  @ApiProperty({ example: 'Juan Dela Cruz' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({ example: 'john@metroexpress.us' })
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty({ example: 'MetroExpress Courier Inc.' })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  companyName!: string;

  @ApiPropertyOptional({ example: '+1 (212) 555-0140' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @IsInternationalPhone({ allowEmpty: true })
  phone?: string;

  @ApiPropertyOptional({ enum: ['COURIER', 'BROKER', 'FORWARDER'] })
  @IsOptional()
  @IsEnum(['COURIER', 'BROKER', 'FORWARDER'])
  businessType?: BusinessType;

  @ApiPropertyOptional({ example: '10,000 - 50,000 shipments / month' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  monthlyVolume?: string;

  @ApiPropertyOptional({ example: 'Growth' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  interestedPlan?: string;

  @ApiProperty({ example: 'Looking to migrate our regional courier dispatch.' })
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  message!: string;

  @ApiPropertyOptional({ description: 'Honeypot anti-spam field; must remain empty' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}
