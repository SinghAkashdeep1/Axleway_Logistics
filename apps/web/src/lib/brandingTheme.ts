export const DEFAULT_BRAND_PRIMARY = '#111827';
export const DEFAULT_BRAND_ACCENT = '#E8501C';

export function applyBrandTheme(
  primaryColor?: string | null,
  accentColor?: string | null,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const primary = primaryColor && /^#[0-9a-fA-F]{6}$/.test(primaryColor.trim())
    ? primaryColor.trim()
    : DEFAULT_BRAND_PRIMARY;
  const accent = accentColor && /^#[0-9a-fA-F]{6}$/.test(accentColor.trim())
    ? accentColor.trim()
    : DEFAULT_BRAND_ACCENT;

  root.style.setProperty('--brand-primary', primary);
  root.style.setProperty('--brand-accent', accent);
}

