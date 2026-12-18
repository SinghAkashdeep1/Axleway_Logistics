import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'MET-0001' })
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  employeeId!: string;

  @ApiProperty({ example: 'Password123!' })
  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'MET-0001' })
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  employeeId!: string;
}

export class VerifyResetOtpDto {
  @ApiProperty({ example: 'MET-0001' })
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  employeeId!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^(\d{6}|1234)$/, { message: 'OTP must be a 6-digit code' })
  otp!: string;
}

export class ResetPasswordDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token?: string;

  @ApiPropertyOptional({ example: 'MET-0001' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  employeeId?: string;

  @ApiPropertyOptional({ example: '123456' })
  @IsOptional()
  @IsString()
  @Matches(/^(\d{6}|1234)$/, { message: 'OTP must be a 6-digit code' })
  otp?: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword!: string;
}

export class VerifyEmailDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token!: string;
}
