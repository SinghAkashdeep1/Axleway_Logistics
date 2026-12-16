export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function hasPaginationQuery(page?: string, limit?: string): boolean {
  return page !== undefined || limit !== undefined;
}

export function parsePaginationParams(
  page?: string | number,
  limit?: string | number,
  defaultLimit = 15,
  maxLimit = 100,
): { page: number; limit: number; skip: number } {
  const parsedPage = Math.max(1, Math.floor(Number(page) || 1));
  const parsedLimit = Math.min(maxLimit, Math.max(1, Math.floor(Number(limit) || defaultLimit)));
  return {
    page: parsedPage,
    limit: parsedLimit,
    skip: (parsedPage - 1) * parsedLimit,
  };
}

export function toPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResult<T> {
  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export function paginateArray<T>(
  allItems: T[],
  page?: string | number,
  limit?: string | number,
  defaultLimit = 15,
): PaginatedResult<T> {
  const parsed = parsePaginationParams(page, limit, defaultLimit);
  const sliced = allItems.slice(parsed.skip, parsed.skip + parsed.limit);
  return toPaginatedResult(sliced, allItems.length, parsed.page, parsed.limit);
}

