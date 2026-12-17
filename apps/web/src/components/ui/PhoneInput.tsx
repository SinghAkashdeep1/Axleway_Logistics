import { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatPhoneAsYouType,
  getCountryOptions,
  getDialCode,
  getPhonePlaceholder,
  isValidInternationalPhone,
  splitPhoneByCountry,
  type CountryCode,
} from '@logistics/validation';
import * as FlagIcons from 'country-flag-icons/react/3x2';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface PhoneInputProps {
  value?: string | null;
  onChange: (value: string) => void;
  defaultCountry?: CountryCode;
  id?: string;
  ariaLabel?: string;
  placeholderPrefix?: string;
  required?: boolean;
  disabled?: boolean;
  hasError?: boolean;
  compact?: boolean;
  className?: string;
}

type FlagComponent = React.ComponentType<React.SVGProps<SVGSVGElement>>;

function CountryFlag({ code, className = '' }: { code: CountryCode; className?: string }) {
  const Flag = (FlagIcons as Record<string, FlagComponent | undefined>)[code];
  if (!Flag) {
    return (
      <span
        className={`inline-flex h-3.5 w-5 items-center justify-center rounded-[2px] bg-slate-200 text-[9px] font-bold text-slate-600 ${className}`}
      >
        {code}
      </span>
    );
  }
  return (
    <Flag
      aria-hidden="true"
      className={`h-3.5 w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-black/10 ${className}`}
    />
  );
}

/**
 * International phone input with flag icons, searchable country code dropdown,
 * and dynamic per-country placeholder.
 * Emits a combined international string (e.g. "+91 9876543210" or "+1 2125550140"),
 * or "" when the national number input is empty.
 */
export function PhoneInput({
  value,
  onChange,
  defaultCountry = 'US',
  id,
  ariaLabel = 'Phone number',
  placeholderPrefix,
  required = false,
  disabled = false,
  hasError = false,
  compact = false,
  className = '',
}: PhoneInputProps) {
  const countries = useMemo(() => getCountryOptions(), []);

  const safeValue = typeof value === 'string' ? value : '';
  const initial = splitPhoneByCountry(safeValue, defaultCountry);
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>(initial.country);
  const [nationalInput, setNationalInput] = useState<string>(() =>
    formatPhoneAsYouType(initial.nationalNumber, initial.country),
  );
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const trimmed = safeValue.trim();
    if (!trimmed) {
      setNationalInput('');
      return;
    }
    const parsed = splitPhoneByCountry(trimmed, selectedCountry);
    setSelectedCountry(parsed.country);
    const formatted = formatPhoneAsYouType(parsed.nationalNumber, parsed.country);
    setNationalInput((prev) => {
      const prevDigits = prev.replace(/\D/g, '');
      const nextDigits = parsed.nationalNumber.replace(/\D/g, '');
      return prevDigits === nextDigits && prev ? prev : formatted;
    });
  }, [safeValue]);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setSearch('');
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    const focusTimer = window.setTimeout(() => searchInputRef.current?.focus(), 0);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.dialCode.toLowerCase().includes(q),
    );
  }, [countries, search]);

  const handleCountrySelect = (newCountry: CountryCode) => {
    setSelectedCountry(newCountry);
    setOpen(false);
    setSearch('');
    const formatted = formatPhoneAsYouType(nationalInput, newCountry);
    setNationalInput(formatted);
    const digits = formatted.replace(/\D/g, '');
    if (digits) {
      onChange(`${getDialCode(newCountry)} ${formatted}`);
    }
  };

  const handleNumberChange = (raw: string) => {
    if (raw.trim().startsWith('+')) {
      const parsed = splitPhoneByCountry(raw, selectedCountry);
      const formatted = formatPhoneAsYouType(parsed.nationalNumber, parsed.country);
      setSelectedCountry(parsed.country);
      setNationalInput(formatted);
      const digits = formatted.replace(/\D/g, '');
      onChange(digits ? `${getDialCode(parsed.country)} ${formatted}` : '');
      return;
    }

    const formatted = formatPhoneAsYouType(raw, selectedCountry);
    setNationalInput(formatted);
    const digits = formatted.replace(/\D/g, '');
    onChange(digits ? `${getDialCode(selectedCountry)} ${formatted}` : '');
  };

  const examplePlaceholder = getPhonePlaceholder(selectedCountry);
  const effectivePlaceholder = placeholderPrefix
    ? `${placeholderPrefix} (${examplePlaceholder})`
    : `e.g. ${examplePlaceholder}`;

  const currentDialCode = getDialCode(selectedCountry);
  const digitsEntered = nationalInput.replace(/\D/g, '');
  const isPhoneValid =
    digitsEntered.length > 0 &&
    isValidInternationalPhone(`${currentDialCode} ${nationalInput}`, selectedCountry);
  const showLiveError =
    !hasError && digitsEntered.length > 0 && !isPhoneValid && (touched || digitsEntered.length >= 6);

  const wrapperStateClass =
    hasError || showLiveError
      ? 'border-rose-400 bg-rose-50/20 focus-within:border-rose-500 focus-within:ring-2 focus-within:ring-rose-500/15'
      : isPhoneValid
        ? 'border-emerald-400 bg-white focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15'
        : 'border-[#EAE7E1] bg-white focus-within:border-[#E8501C] focus-within:ring-2 focus-within:ring-[#E8501C]/15';

  const buttonPadding = compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm';
  const inputPadding = compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm';

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div
        className={`flex w-full items-stretch overflow-hidden rounded-lg border transition-all ${wrapperStateClass}`}
      >
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`Selected country ${selectedCountry} (${currentDialCode})`}
          onClick={() => !disabled && setOpen((prev) => !prev)}
          className={`inline-flex shrink-0 items-center gap-1.5 border-r border-[#EAE7E1] bg-slate-50/80 font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${buttonPadding}`}
        >
          <CountryFlag code={selectedCountry} />
          <span className="tabular-nums text-slate-800">{currentDialCode}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>

        <input
          id={id}
          type="tel"
          inputMode="tel"
          required={required}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-invalid={hasError || showLiveError}
          value={nationalInput}
          onChange={(e) => handleNumberChange(e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder={effectivePlaceholder}
          className={`min-w-0 flex-1 bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${inputPadding}`}
        />
      </div>

      {showLiveError && (
        <p className="mt-1 text-[11px] text-rose-600">
          Enter a valid {selectedCountry} phone number (e.g. {examplePlaceholder}).
        </p>
      )}

      {open && (
        <div
          role="listbox"
          aria-label="Select country code"
          className="absolute left-0 z-50 mt-1.5 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="border-b border-slate-100 p-2">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 focus-within:border-[#E8501C] focus-within:bg-white">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search country or +code..."
                className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filteredCountries.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500">No matching country</p>
            ) : (
              filteredCountries.map((c) => {
                const isSelected = c.code === selectedCountry;
                return (
                  <button
                    key={c.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleCountrySelect(c.code)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-orange-50/80 font-semibold text-[#111827]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <CountryFlag code={c.code} />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-500">
                      {c.dialCode}
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#E8501C]" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
