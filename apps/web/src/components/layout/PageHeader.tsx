import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  backTo?: { label: string; to: string };
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, breadcrumbs, backTo, actions }: PageHeaderProps) {
  return (
    <div className="space-y-1.5 pb-1">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[11px] text-[#8A8F98] lg:hidden">
          {breadcrumbs.map((crumb, idx) => (
            <span key={crumb.label} className="inline-flex items-center gap-1.5">
              {idx > 0 && <ChevronRight className="h-3 w-3 text-[#B0B5BD]" />}
              {crumb.to ? (
                <Link to={crumb.to} className="hover:text-[#111827] hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span className="font-medium text-[#4B5563]">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {backTo && (
            <Link
              to={backTo.to}
              className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-[#E8501C] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backTo.label}
            </Link>
          )}
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[#111827] sm:text-[32px]">
            {title}
          </h1>
          {subtitle && <p className="mt-1 text-[13px] text-[#7A808B]">{subtitle}</p>}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>
    </div>
  );
}
