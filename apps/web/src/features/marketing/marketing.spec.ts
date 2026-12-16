import { describe, expect, it } from 'vitest';
import { createInquirySchema } from '@logistics/validation';
import {
  BUSINESS_MODELS,
  DEMONSTRATION_PRICING_TIERS,
  PRODUCT_MODULES,
} from './data/marketingData';

describe('Marketing Website Data & Inquiry Validation', () => {
  it('defines all 10 required product modules', () => {
    expect(PRODUCT_MODULES).toHaveLength(10);
  });

  it('defines Courier, Broker, and Forwarder business models', () => {
    expect(BUSINESS_MODELS.map((m) => m.id)).toEqual(['COURIER', 'BROKER', 'FORWARDER']);
  });

  it('provides demonstration pricing tiers in USD', () => {
    expect(DEMONSTRATION_PRICING_TIERS.length).toBeGreaterThanOrEqual(3);
    expect(DEMONSTRATION_PRICING_TIERS[0]?.monthlyUsd).toBeGreaterThan(0);
  });

  it('validates demo inquiry payloads via shared Zod schema', () => {
    const valid = createInquirySchema.safeParse({
      inquiryType: 'DEMO_REQUEST',
      fullName: 'Juan Dela Cruz',
      email: 'john@metroexpress.us',
      companyName: 'MetroExpress Courier Inc.',
      message: 'Interested in multi-hub courier dispatch and COD reconciliation.',
    });
    expect(valid.success).toBe(true);

    const invalid = createInquirySchema.safeParse({
      inquiryType: 'DEMO_REQUEST',
      fullName: 'J',
      email: 'invalid-email',
      companyName: '',
      message: 'short',
    });
    expect(invalid.success).toBe(false);
  });
});
