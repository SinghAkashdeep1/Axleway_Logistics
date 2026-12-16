import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  limit: number;
  total: number;
  onPageChange: (nextPage: number) => void;
  onLimitChange?: (nextLimit: number) => void;
  itemLabel?: string;
}

export function Pagination({
  page,
  limit,
  total,
  onPageChange,
  onLimitChange,
  itemLabel = 'items',
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, limit)));
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  const pageNumbers: Array<number | 'ellipsis'> = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pageNumbers.push(i);
  } else {
    pageNumbers.push(1);
    if (page > 3) pageNumbers.push('ellipsis');
    const minMid = Math.max(2, page - 1);
    const maxMid = Math.min(totalPages - 1, page + 1);
    for (let i = minMid; i <= maxMid; i++) pageNumbers.push(i);
    if (page < totalPages - 2) pageNumbers.push('ellipsis');
    pageNumbers.push(totalPages);
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0EDE6] pt-3 text-xs text-slate-600">
      <div className="flex items-center gap-3">
        <span>
          Showing <strong className="font-semibold text-[#111827]">{start}</strong>–
          <strong className="font-semibold text-[#111827]">{end}</strong> of{' '}
          <strong className="font-semibold text-[#111827]">{total}</strong> {itemLabel}
        </span>
        {onLimitChange && (
          <select
            aria-label={`Rows per page for ${itemLabel}`}
            value={limit}
            onChange={(e) => onLimitChange(Number(e.target.value))}
            className="rounded-md border border-[#EAE7E1] bg-white px-2 py-1 text-xs text-[#111827]"
          >
            <option value={10}>10 / page</option>
            <option value={15}>15 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
          </select>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-md border border-[#EAE7E1] bg-white px-2.5 py-1 font-medium text-[#111827] transition-colors hover:bg-[#FAF9F7] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>

        {pageNumbers.map((num, idx) =>
          num === 'ellipsis' ? (
            <span key={`e-${idx}`} className="px-1.5 text-slate-400">
              ...
            </span>
          ) : (
            <button
              key={num}
              type="button"
              onClick={() => onPageChange(num)}
              aria-current={num === page ? 'page' : undefined}
              className={`min-w-[28px] rounded-md border px-2 py-1 font-medium transition-colors ${
                num === page
                  ? 'border-[#111827] bg-[#111827] text-white'
                  : 'border-[#EAE7E1] bg-white text-[#111827] hover:bg-[#FAF9F7]'
              }`}
            >
              {num}
            </button>
          ),
        )}

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-md border border-[#EAE7E1] bg-white px-2.5 py-1 font-medium text-[#111827] transition-colors hover:bg-[#FAF9F7] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

