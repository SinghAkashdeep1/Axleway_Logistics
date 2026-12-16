export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  className?: string;
  showDot?: boolean;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-[#F4F3F0] text-[#5C6470] border-[#E7E4DD]',
  info: 'bg-[#EFF5FD] text-[#2B6CB0] border-[#D8E7FA]',
  success: 'bg-[#ECFDF5] text-[#15803D] border-[#D1FAE5]',
  warning: 'bg-[#FEF3EB] text-[#D95B26] border-[#FADAC6]',
  danger: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-[#64748B]',
  info: 'bg-[#3B82F6]',
  success: 'bg-[#16A34A]',
  warning: 'bg-[#E8501C]',
  danger: 'bg-[#DC2626]',
};

export function StatusBadge({
  label,
  tone = 'neutral',
  className = '',
  showDot = true,
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {showDot && (
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`} />
      )}
      {label}
    </span>
  );
}
