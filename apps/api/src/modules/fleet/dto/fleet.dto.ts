import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateVehicleDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(40) registrationNumber!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) vehicleType!: string;
  @ApiProperty() @IsNumber() @Min(1) capacityLbs!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(140) assignedDriverName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) assignedDriverPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() assignedRouteId?: string;
}

export class UpdateVehicleDto {
  @ApiPropertyOptional({ enum: ['AVAILABLE', 'ASSIGNED', 'UNAVAILABLE', 'MAINTENANCE'] })
  @IsOptional()
  @IsEnum(['AVAILABLE', 'ASSIGNED', 'UNAVAILABLE', 'MAINTENANCE'])
  availability?: 'AVAILABLE' | 'ASSIGNED' | 'UNAVAILABLE' | 'MAINTENANCE';

  @ApiPropertyOptional({ enum: ['OK', 'DUE', 'IN_SERVICE'] })
  @IsOptional()
  @IsEnum(['OK', 'DUE', 'IN_SERVICE'])
  maintenanceStatus?: 'OK' | 'DUE' | 'IN_SERVICE';

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(140) assignedDriverName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) assignedDriverPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() assignedRouteId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateTripDto {
  @ApiProperty() @IsString() vehicleId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() routeId?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(140) driverName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) notes?: string;
}
