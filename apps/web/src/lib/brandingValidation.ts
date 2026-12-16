export const BRANDING_DISPLAY_NAME_MAX_LENGTH = 40;
export const BRANDING_DISPLAY_NAME_REGEX = /^[a-zA-Z0-9\s&.\-'/]+$/;
export const LOGO_URL_MAX_LENGTH = 500;

export function validateBrandingDisplayName(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 2) {
    return 'Display name must be at least 2 characters.';
  }
  if (trimmed.length > BRANDING_DISPLAY_NAME_MAX_LENGTH) {
    return `Display name must be ${BRANDING_DISPLAY_NAME_MAX_LENGTH} characters or fewer.`;
  }
  if (!BRANDING_DISPLAY_NAME_REGEX.test(trimmed)) {
    return "Use letters, numbers, spaces, and (& . - ' /) characters only.";
  }
  return null;
}

export function validateLogoUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > LOGO_URL_MAX_LENGTH) {
    return `Logo URL must be ${LOGO_URL_MAX_LENGTH} characters or fewer.`;
  }
  if (!/^(https?:\/\/|data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,)/i.test(trimmed)) {
    return 'Enter a valid https://, http://, or base64 image URL.';
  }
  return null;
}

