import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { BusinessType, TenantStatus } from '@logistics/shared-types';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsInternationalPhone } from '../../../common/validators/international-phone.validator';

export class CreateTenantDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) slug!: string;
  @ApiProperty({ enum: ['COURIER', 'BROKER', 'FORWARDER'] })
  @IsEnum(['COURIER', 'BROKER', 'FORWARDER'])
  businessType!: BusinessType;
}

export class UpdateTenantDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(160) name?: string;
  @ApiPropertyOptional({ enum: ['COURIER', 'BROKER', 'FORWARDER'] })
  @IsOptional()
  @IsEnum(['COURIER', 'BROKER', 'FORWARDER'])
  businessType?: BusinessType;

  // Company profile fields
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(220) legalName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) taxId?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() @MaxLength(160) contactEmail?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @IsInternationalPhone({ allowEmpty: true })
  contactPhone?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(240)
  addressLine1?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(100) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(100) state?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(4) @MaxLength(10) postalCode?: string;

  // Operational config fields
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  waybillPrefix?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enableCod?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(720) slaTargetHours?: number;
}

export class UpdateTenantStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED', 'TRIAL', 'CANCELLED'] })
  @IsEnum(['ACTIVE', 'SUSPENDED', 'TRIAL', 'CANCELLED'])
  status!: TenantStatus;
}

export class UpdateTenantSubscriptionDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) planName!: string;
  @ApiProperty({ enum: ['TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED'] })
  @IsEnum(['TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED'])
  status!: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';
  @ApiProperty({ enum: ['MONTHLY', 'ANNUAL'] })
  @IsEnum(['MONTHLY', 'ANNUAL'])
  billingInterval!: 'MONTHLY' | 'ANNUAL';
  @ApiProperty() @IsInt() @Min(100) monthlyShipmentLimit!: number;
  @ApiProperty() @IsInt() @Min(1) maxBranches!: number;
  @ApiProperty() @IsInt() @Min(1) maxUsers!: number;
}

export class UpdateTenantBrandingDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[a-zA-Z0-9\s&.\-'/]+$/, {
    message: "Display name may only contain letters, numbers, spaces, and (& . - ' /).",
  })
  displayName!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^$|^(https?:\/\/|data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,)/i, {
    message: 'Logo URL must start with https://, http://, or data:image/.',
  })
  logoUrl?: string;
  @ApiProperty() @IsString() @MaxLength(20) primaryColor!: string;
  @ApiProperty() @IsString() @MaxLength(20) accentColor!: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() @MaxLength(160) supportEmail?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) @IsInternationalPhone({ allowEmpty: true }) supportPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) trackingFooterText?: string;
}

export class OnboardCompanyDto {
  // 1. Company information
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(180) companyName!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(220) legalName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) taxId?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) slug!: string;

  // 2. Business model
  @ApiProperty({ enum: ['COURIER', 'BROKER', 'FORWARDER'] })
  @IsEnum(['COURIER', 'BROKER', 'FORWARDER'])
  businessType!: BusinessType;

  // 3. Primary contact
  @ApiProperty() @IsEmail() @MaxLength(160) contactEmail!: string;
  @ApiProperty() @IsString() @MaxLength(32) @IsInternationalPhone() contactPhone!: string;

  // 4. Address
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(240) addressLine1!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) city!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) state!: string;
  @ApiProperty() @IsString() @MinLength(4) @MaxLength(10) postalCode!: string;

  // 5. Branch configuration
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(32) branchCode!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(140) branchName!: string;

  // 6. Initial administrator
  @ApiProperty() @IsEmail() @MaxLength(180) adminEmail!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(80) adminFirstName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) adminLastName?: string;
  @ApiProperty() @IsString() @MinLength(8) @MaxLength(128) adminPassword!: string;

  // 7. Branding
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[a-zA-Z0-9\s&.\-'/]+$/, {
    message: "Branding display name may only contain letters, numbers, spaces, and (& . - ' /).",
  })
  brandingDisplayName!: string;
  @ApiProperty() @IsString() @MaxLength(20) primaryColor!: string;
  @ApiProperty() @IsString() @MaxLength(20) accentColor!: string;

  // 8. Operational configuration
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(20) waybillPrefix!: string;
  @ApiProperty() @IsBoolean() enableCod!: boolean;
  @ApiProperty() @IsInt() @Min(1) @Max(720) slaTargetHours!: number;

  // 9. Subscription assignment
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) planName!: string;
  @ApiProperty({ enum: ['TRIAL', 'ACTIVE'] }) @IsEnum(['TRIAL', 'ACTIVE']) subscriptionStatus!:
    'TRIAL' | 'ACTIVE';
  @ApiProperty() @IsInt() @Min(100) monthlyShipmentLimit!: number;
  @ApiProperty() @IsInt() @Min(1) maxBranches!: number;
  @ApiProperty() @IsInt() @Min(1) maxUsers!: number;

  // 10. Activation
  @ApiProperty() @IsBoolean() activateImmediately!: boolean;
}

export class CreateSubscriptionPlanDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty({ example: 'SCALE_US' }) @IsString() @MinLength(2) @MaxLength(40) code!: string;
  @ApiProperty({ example: 'Scale USA' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;
  @ApiProperty({ example: 499 }) @IsInt() @Min(0) monthlyPriceUsd!: number;
  @ApiProperty({ example: 4990 }) @IsInt() @Min(0) annualPriceUsd!: number;
  @ApiProperty({ example: 100000 }) @IsInt() @Min(100) monthlyShipmentLimit!: number;
  @ApiProperty({ example: 25 }) @IsInt() @Min(1) maxBranches!: number;
  @ApiProperty({ example: 150 }) @IsInt() @Min(1) maxUsers!: number;
  @ApiProperty({ example: 14 }) @IsInt() @Min(0) @Max(90) trialDays!: number;
  @ApiProperty({ type: [String] }) @IsOptional() features?: string[];
}

export class UpdateInquiryStatusDto {
  @ApiProperty({ enum: ['NEW', 'CONTACTED', 'QUALIFIED', 'CLOSED'] })
  @IsEnum(['NEW', 'CONTACTED', 'QUALIFIED', 'CLOSED'])
  status!: 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CLOSED';
}

export class UpdatePlatformSettingsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) platformName?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() @MaxLength(160) supportEmail?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(90) defaultTrialDays?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowSelfServiceSignup?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() maintenanceMode?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(10) @Max(1000) publicTrackingRateLimitPerMin?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enforceStrongPasswords?: boolean;
}
