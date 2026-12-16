import type {
  CreateInquiryPayload,
  CreateInquiryResult,
  PublicTrackingResult,
} from '@logistics/shared-types';
import { ApiClientError, apiRequest } from '@/lib/apiClient';

export async function submitPublicInquiry(
  payload: CreateInquiryPayload,
): Promise<CreateInquiryResult> {
  const res = await apiRequest<CreateInquiryResult>('/public/inquiries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}

export interface PublicInquiryStatusResult {
  id: string;
  referenceId?: string;
  inquiryType: 'DEMO_REQUEST' | 'ENTERPRISE_QUOTE' | 'GENERAL_CONTACT';
  status: 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CLOSED';
  fullName: string;
  companyName: string;
  createdAt: string;
}

export interface RequestInquiryOtpResult {
  sent: boolean;
  emailSent: boolean;
  devHint: boolean;
}

export async function requestPublicInquiryOtp(
  id: string,
  email: string,
): Promise<RequestInquiryOtpResult> {
  const trimmedId = id.trim();
  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedId || !trimmedEmail) {
    throw new ApiClientError(
      'VALIDATION_ERROR',
      'Reference ID and submission email are required.',
      400,
    );
  }
  const encodedId = encodeURIComponent(trimmedId);
  const res = await apiRequest<RequestInquiryOtpResult>(
    `/public/inquiries/${encodedId}/request-otp`,
    {
      method: 'POST',
      body: JSON.stringify({ email: trimmedEmail }),
    },
  );
  return res.data;
}

export async function verifyPublicInquiryOtp(
  id: string,
  email: string,
  otp: string,
): Promise<PublicInquiryStatusResult> {
  const trimmedId = id.trim();
  const trimmedEmail = email.trim().toLowerCase();
  const trimmedOtp = otp.trim();
  if (!trimmedId || !trimmedEmail || !trimmedOtp) {
    throw new ApiClientError(
      'VALIDATION_ERROR',
      'Reference ID, submission email, and OTP are required.',
      400,
    );
  }
  const encodedId = encodeURIComponent(trimmedId);
  const res = await apiRequest<PublicInquiryStatusResult>(
    `/public/inquiries/${encodedId}/verify-otp`,
    {
      method: 'POST',
      body: JSON.stringify({ email: trimmedEmail, otp: trimmedOtp }),
    },
  );
  return res.data;
}

export async function lookupPublicInquiryStatus(
  id: string,
  email: string,
): Promise<PublicInquiryStatusResult> {
  const trimmedId = id.trim();
  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedId || !trimmedEmail) {
    throw new ApiClientError(
      'VALIDATION_ERROR',
      'Reference ID and submission email are required.',
      400,
    );
  }
  const encodedId = encodeURIComponent(trimmedId);
  const encodedEmail = encodeURIComponent(trimmedEmail);
  const res = await apiRequest<PublicInquiryStatusResult>(
    `/public/inquiries/${encodedId}/status?email=${encodedEmail}`,
  );
  return res.data;
}

export async function lookupPublicTracking(trackingNumber: string): Promise<PublicTrackingResult> {
  const encoded = encodeURIComponent(trackingNumber.trim().toUpperCase());
  const res = await apiRequest<PublicTrackingResult>(`/public/tracking/${encoded}`);
  return res.data;
}

export interface PublicSubscriptionPlan {
  id: string;
  code: string;
  name: string;
  monthlyPriceUsd: string | number;
  annualPriceUsd: string | number;
  monthlyShipmentLimit: number;
  maxBranches: number;
  maxUsers: number;
  features: string[];
  trialDays: number;
}

export async function fetchPublicPlans(): Promise<PublicSubscriptionPlan[]> {
  const res = await apiRequest<PublicSubscriptionPlan[]>('/public/plans');
  return res.data;
}
