import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';
import { parsePhoneNumberFromString } from 'libphonenumber-js';

export interface InternationalPhoneOptions extends ValidationOptions {
  /** Allow empty strings on optional fields (default: false). */
  allowEmpty?: boolean;
}

/**
 * Validates that a string is a valid international phone number according to its country code
 * (e.g. "+1 212 555 0140", "+91 98765 43210", "+44 7911 123456").
 */
export function IsInternationalPhone(options?: InternationalPhoneOptions) {
  const { allowEmpty = false, ...validationOptions } = options ?? {};

  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isInternationalPhone',
      target: object.constructor,
      propertyName,
      options: {
        message:
          '$property must be a valid phone number with country code (e.g. +1 212 555 0140 or +91 98765 43210)',
        ...validationOptions,
      },
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string') return false;
          const trimmed = value.trim();
          if (!trimmed) return allowEmpty;
          const parsed = parsePhoneNumberFromString(trimmed);
          return Boolean(parsed && parsed.isValid());
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} must be a valid phone number for its country code`;
        },
      },
    });
  };
}

