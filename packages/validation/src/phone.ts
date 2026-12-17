import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  getExampleNumber,
  parsePhoneNumberFromString,
  validatePhoneNumberLength,
  type CountryCode,
  type Examples,
} from 'libphonenumber-js';
import examples from 'libphonenumber-js/examples.mobile.json' with { type: 'json' };
import { z } from 'zod';

export type { CountryCode };

export interface CountryOption {
  code: CountryCode;
  name: string;
  dialCode: string;
}

const regionDisplayNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

const POPULAR_COUNTRIES: CountryCode[] = ['US', 'CA', 'GB', 'IN', 'AU', 'AE', 'SG', 'DE', 'FR'];

let cachedCountries: CountryOption[] | null = null;

/** Returns all supported countries with dial codes, prioritizing popular ones first. */
export function getCountryOptions(): CountryOption[] {
  if (cachedCountries) return cachedCountries;

  const all = getCountries().map((code) => ({
    code,
    name: regionDisplayNames?.of(code) ?? code,
    dialCode: `+${getCountryCallingCode(code)}`,
  }));

  const popularRank = new Map(POPULAR_COUNTRIES.map((c, idx) => [c, idx]));

  all.sort((a, b) => {
    const rankA = popularRank.get(a.code);
    const rankB = popularRank.get(b.code);
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return a.name.localeCompare(b.name);
  });

  cachedCountries = all;
  return all;
}

/** Returns the dial code prefix (e.g. "+1") for a given ISO country code. */
export function getDialCode(country: CountryCode): string {
  return `+${getCountryCallingCode(country)}`;
}

/** Returns a national-format example placeholder for the selected country (without dial code). */
export function getPhonePlaceholder(country: CountryCode): string {
  try {
    const example = getExampleNumber(country, examples as Examples);
    if (example?.nationalNumber) {
      return new AsYouType(country).input(example.nationalNumber) || example.nationalNumber;
    }
  } catch {
    // Fallback below if country has no mobile example
  }
  return 'Phone number';
}

/**
 * Validates that a phone number is valid for its country.
 * If the value starts with '+', the country is inferred from the dialing code.
 * Otherwise `defaultCountry` is used as the expected country.
 */
export function isValidInternationalPhone(
  value: string | null | undefined,
  defaultCountry?: CountryCode,
): boolean {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return false;
  const parsed = parsePhoneNumberFromString(trimmed, defaultCountry);
  return Boolean(parsed && parsed.isValid());
}

/**
 * Formats a national phone input as the user types for the selected country,
 * clamping digits so it cannot exceed the country's maximum valid length.
 */
export function formatPhoneAsYouType(raw: string, country: CountryCode): string {
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';

  let maxLen = 15;
  try {
    const example = getExampleNumber(country, examples as Examples);
    if (example?.nationalNumber) {
      maxLen = example.nationalNumber.length;
    }
  } catch {
    // fallback to E.164 max 15
  }

  if (digits.length > maxLen) {
    digits = digits.slice(0, maxLen);
  }
  while (digits.length > 1 && validatePhoneNumberLength(digits, country) === 'TOO_LONG') {
    digits = digits.slice(0, -1);
  }

  return new AsYouType(country).input(digits);
}

/**
 * Formats a valid phone number into international format (e.g. "+91 98765 43210").
 * Returns the trimmed input if it cannot be parsed.
 */
export function formatInternationalPhone(
  value: string | null | undefined,
  defaultCountry?: CountryCode,
): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return '';
  const parsed = parsePhoneNumberFromString(trimmed, defaultCountry);
  if (parsed && parsed.isValid()) {
    return parsed.formatInternational();
  }
  return trimmed;
}

/**
 * Splits a stored phone string into its detected country and national number.
 * Falls back to `fallbackCountry` when no country prefix is present.
 */
export function splitPhoneByCountry(
  value: string | null | undefined,
  fallbackCountry: CountryCode = 'US',
): { country: CountryCode; nationalNumber: string } {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) {
    return { country: fallbackCountry, nationalNumber: '' };
  }

  const parsed = parsePhoneNumberFromString(trimmed, fallbackCountry);
  if (parsed?.country) {
    return {
      country: parsed.country,
      nationalNumber: parsed.nationalNumber,
    };
  }

  // If the string starts with a known dial code (even if incomplete), match longest prefix
  if (trimmed.startsWith('+')) {
    const digits = trimmed.slice(1).replace(/\D/g, '');
    const options = getCountryOptions();
    let bestMatch: CountryOption | null = null;
    for (const opt of options) {
      const codeDigits = opt.dialCode.slice(1);
      if (digits.startsWith(codeDigits)) {
        if (!bestMatch || codeDigits.length > bestMatch.dialCode.length - 1) {
          bestMatch = opt;
        }
      }
    }
    if (bestMatch) {
      return {
        country: bestMatch.code,
        nationalNumber: digits.slice(bestMatch.dialCode.length - 1),
      };
    }
  }

  return {
    country: fallbackCountry,
    nationalNumber: trimmed,
  };
}

export const internationalPhoneSchema = z
  .string()
  .trim()
  .min(1, 'Phone number is required')
  .max(32, 'Phone number is too long')
  .refine((val) => isValidInternationalPhone(val), {
    message: 'Enter a valid phone number with country code (e.g. +1 212 555 0140 or +91 98765 43210)',
  });

export const optionalInternationalPhoneSchema = z
  .string()
  .trim()
  .max(32, 'Phone number is too long')
  .optional()
  .or(z.literal(''))
  .refine((val) => !val || isValidInternationalPhone(val), {
    message: 'Enter a valid phone number with country code (e.g. +1 212 555 0140 or +91 98765 43210)',
  });

