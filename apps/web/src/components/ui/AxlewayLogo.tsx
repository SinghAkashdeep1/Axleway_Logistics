interface AxlewayLogoProps {
  /** 'light' renders dark navy text for light backgrounds; 'dark' renders white text for dark backgrounds. */
  variant?: 'light' | 'dark';
  /** Show only the Y-junction icon mark without the wordmark. */
  iconOnly?: boolean;
  /** Optional suffix after "Axleway" (e.g. "Logistics" or "Portal"). */
  suffix?: string;
  /** Height class for the logo mark/wordmark SVG. */
  className?: string;
}

/**
 * Brand logo for Axleway featuring the orange-red Y-merge mark and
 * two-tone wordmark (stylized orange-red "A" + dark navy/white "xleway").
 */
export function AxlewayLogo({
  variant = 'light',
  iconOnly = false,
  suffix,
  className = 'h-7',
}: AxlewayLogoProps) {
  const textColor = variant === 'dark' ? '#FFFFFF' : '#0F1629';
  const accentColor = '#F32C0A';

  if (iconOnly) {
    return (
      <svg
        viewBox="0 0 44 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M4.5 3.5L18.5 13.5H41V22.5H18.5L4.5 32.5L0.5 25.5L11.2 18L0.5 10.5L4.5 3.5Z"
          fill={accentColor}
        />
      </svg>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg
        viewBox="0 0 218 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-auto"
        role="img"
        aria-label={suffix ? `Axleway ${suffix}` : 'Axleway'}
      >
        {/* Left Y-merge / junction mark */}
        <path
          d="M5 5.5L19.5 15.5H39.5V24.5H19.5L5 34.5L0.8 27.6L11.8 20L0.8 12.4L5 5.5Z"
          fill={accentColor}
        />

        {/* Stylized "A" with notched crossbar */}
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M61.8 6H68.6L79.6 34H72.9L70.7 27.8H59.7L57.5 34H50.8L61.8 6ZM61.5 22.4H68.9L66.8 16.4L65.2 11.4L63.6 16.4L61.5 22.4Z"
          fill={accentColor}
        />
        {/* Subtle forward-cut notch on the A crossbar */}
        <path d="M68.2 22.4L71.2 24.4H67.4L68.2 22.4Z" fill={variant === 'dark' ? '#141312' : '#FFFFFF'} />

        {/* "xleway" wordmark */}
        <text
          x="81"
          y="34"
          fill={textColor}
          fontFamily="'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif"
          fontSize="37"
          fontWeight="700"
          letterSpacing="-0.03em"
        >
          xleway
        </text>
      </svg>

      {suffix && (
        <span
          className={`text-sm font-semibold tracking-tight ${
            variant === 'dark' ? 'text-slate-300' : 'text-[#0F1629]'
          }`}
        >
          {suffix}
        </span>
      )}
    </span>
  );
}

