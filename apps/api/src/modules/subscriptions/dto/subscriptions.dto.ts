import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, MaxLength } from 'class-validator';

export class CreateSubscriptionCheckoutDto {
  @ApiProperty({ example: 'GROWTH' })
  @IsString()
  @MaxLength(40)
  planCode!: string;

  @ApiProperty({ enum: ['MONTHLY', 'ANNUAL'], example: 'MONTHLY' })
  @IsIn(['MONTHLY', 'ANNUAL'])
  billingInterval!: 'MONTHLY' | 'ANNUAL';
}

