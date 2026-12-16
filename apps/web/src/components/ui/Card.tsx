import type { ReactNode } from 'react';

interface CardProps {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Card({ title, subtitle, actions, children, className = '' }: CardProps) {
  return (
    <section
      className={`rounded-[18px] border border-[#EAE7E1] bg-white shadow-[0_1px_3px_rgba(17,24,39,0.03)] ${className}`.trim()}
    >
      {(title || actions) && (
        <header className="flex items-start justify-between gap-4 px-5 pt-5 pb-2">
          <div>
            {title && (
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#111827]">
                {title}
              </h2>
            )}
            {subtitle && <p className="mt-0.5 text-xs text-[#8A8F98]">{subtitle}</p>}
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </header>
      )}
      <div className="p-5 pt-3">{children}</div>
    </section>
  );
}
