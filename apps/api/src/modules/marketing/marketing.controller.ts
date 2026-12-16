import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';
import type { FastifyRequest } from 'fastify';
import type { CreateInquiryResult } from '@logistics/shared-types';
import { Public } from '../../common/decorators/auth.decorators';
import { CreateInquiryDto } from './dto/create-inquiry.dto';
import { MarketingService } from './marketing.service';

class RequestInquiryOtpDto {
  @IsEmail()
  email!: string;
}

class VerifyInquiryOtpDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(4)
  otp!: string;
}

@ApiTags('Public Marketing')
@Controller('public/inquiries')
export class MarketingController {
  constructor(private readonly marketingService: MarketingService) {}

  @Public()
  @Post()
  @ApiOperation({ summary: 'Submit a public demo request or contact inquiry' })
  async submitInquiry(
    @Body() dto: CreateInquiryDto,
    @Req() request: FastifyRequest & { correlationId?: string },
  ): Promise<CreateInquiryResult> {
    const forwardedFor = request.headers['x-forwarded-for'];
    const sourceIp =
      typeof forwardedFor === 'string' ? forwardedFor.split(',')[0]?.trim() : request.ip;

    return this.marketingService.createInquiry(dto, sourceIp, request.correlationId);
  }

  @Public()
  @Get(':id/status')
  @ApiOperation({ summary: 'Look up public inquiry status by reference ID and email' })
  async getInquiryStatus(@Param('id') id: string, @Query('email') email = '') {
    return this.marketingService.getInquiryStatus(id, email);
  }

  @Public()
  @Post(':id/request-otp')
  @ApiOperation({ summary: 'Send verification OTP to inquiry email before viewing status' })
  async requestInquiryOtp(
    @Param('id') id: string,
    @Body() dto: RequestInquiryOtpDto,
    @Req() request: FastifyRequest,
  ) {
    const forwardedFor = request.headers['x-forwarded-for'];
    const sourceIp =
      typeof forwardedFor === 'string' ? forwardedFor.split(',')[0]?.trim() : request.ip;
    return this.marketingService.requestInquiryStatusOtp(id, dto.email, sourceIp);
  }

  @Public()
  @Post(':id/verify-otp')
  @ApiOperation({ summary: 'Verify OTP and return public inquiry status' })
  async verifyInquiryOtp(@Param('id') id: string, @Body() dto: VerifyInquiryOtpDto) {
    return this.marketingService.verifyInquiryStatusOtp(id, dto.email, dto.otp);
  }
}

@ApiTags('Public Marketing')
@Controller('public/plans')
export class PublicPlansController {
  constructor(private readonly marketingService: MarketingService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List active SaaS subscription plans for the public pricing page' })
  async listPlans() {
    return this.marketingService.listPublicPlans();
  }
}
