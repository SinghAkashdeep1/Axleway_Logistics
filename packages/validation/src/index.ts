import { z } from 'zod';
import { optionalInternationalPhoneSchema } from './phone';

export * from './phone';

export const businessTypeSchema = z.enum(['COURIER', 'BROKER', 'FORWARDER']);

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  search: z.string().trim().max(120).optional(),
});

export const usZipCodeSchema = z
  .string()
  .regex(/^\d{5}(-\d{4})?$/, 'US ZIP code must be 5 digits or ZIP+4 (e.g. 10001)');

export const usPhoneSchema = z
  .string()
  .regex(
    /^(\+1[-.\s]?)?(\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}$/,
    'Must be a valid US phone number (e.g. +1 (555) 123-4567)',
  );

export const inquiryTypeSchema = z.enum(['DEMO_REQUEST', 'GENERAL_CONTACT']);

export const createInquirySchema = z.object({
  inquiryType: inquiryTypeSchema,
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid work email is required').max(160),
  companyName: z.string().trim().min(2, 'Company name is required').max(160),
  phone: optionalInternationalPhoneSchema,
  businessType: businessTypeSchema.optional(),
  monthlyVolume: z.string().trim().max(64).optional().or(z.literal('')),
  interestedPlan: z.string().trim().max(64).optional().or(z.literal('')),
  message: z.string().trim().min(10, 'Please provide at least 10 characters').max(2000),
  website: z.string().max(200).optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type CreateInquiryInput = z.infer<typeof createInquirySchema>;
