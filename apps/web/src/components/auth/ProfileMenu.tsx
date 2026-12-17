import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AuthUserProfile } from '@logistics/shared-types';
import { LogOut, Shield, UserCheck } from 'lucide-react';

interface ProfileMenuProps {
  user: AuthUserProfile | null;
  initials: string;
  onSignOut: () => void;
  securityHref?: string;
}

export function ProfileMenu({
  user,
  initials,
  onSignOut,
  securityHref,
}: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const fullName = user
    ? `${user.firstName} ${user.lastName}`.trim() || user.email
    : 'Account';
  const roleLabel =
    user?.roles?.[0]?.name ??
    (user?.isPlatformAdmin ? 'Platform Administrator' : 'Team Member');

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Open profile menu"
        title={`${fullName} (${roleLabel})`}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#F05A24] to-[#BD370E] text-[11px] font-bold text-white shadow-xs transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#F05A24]/40"
      >
        {initials}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-[#EAE7E1] bg-white shadow-xl"
        >
          <div className="border-b border-[#F0EDE6] bg-[#FAF9F7] px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F05A24] to-[#BD370E] text-xs font-bold text-white">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#111827]">{fullName}</p>
                <p className="truncate font-mono text-[11px] font-semibold text-[#E8501C]">
                  {user?.employeeId}
                </p>
                <p className="truncate text-xs text-[#6B7280]">{user?.email}</p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#E8501C]">
                <UserCheck className="h-3 w-3" />
                {roleLabel}
              </span>
              {user?.tenantName && (
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#4B5563] ring-1 ring-[#EAE7E1]">
                  {user.tenantName}
                </span>
              )}
            </div>
          </div>

          <div className="p-1.5">
            {securityHref && (
              <Link
                to={securityHref}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#374151] transition-colors hover:bg-[#FAF9F7] hover:text-[#111827]"
              >
                <Shield className="h-4 w-4 text-[#6B7280]" />
                <span>Security & Active Sessions</span>
              </Link>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

