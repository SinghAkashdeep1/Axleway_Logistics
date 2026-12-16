import { useCallback, useEffect, useRef, useState } from 'react';

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

export interface UseBackendPaginationResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  loading: boolean;
  error: string | null;
  setPage: (page: number) => void;
  setLimit: (limit: number) => void;
  reload: () => Promise<void>;
}

/**
 * Standard backend-driven pagination hook (`page` & `limit` query params).
 */
export function useBackendPagination<T>(
  fetcher: (page: number, limit: number) => Promise<PaginatedResponse<T>>,
  deps: ReadonlyArray<unknown> = [],
  initialLimit = 15,
): UseBackendPaginationResult<T> {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimitState] = useState(initialLimit);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const seqRef = useRef(0);

  // Reset to page 1 when filter/search dependencies change
  const depsKey = JSON.stringify(deps);
  const prevDepsKeyRef = useRef(depsKey);
  useEffect(() => {
    if (prevDepsKeyRef.current !== depsKey) {
      prevDepsKeyRef.current = depsKey;
      setPage(1);
    }
  }, [depsKey]);

  const load = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetcherRef.current(page, limit);
      if (seq !== seqRef.current) return;
      const safeItems = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
      const safeTotal = typeof res?.total === 'number' ? res.total : safeItems.length;
      setItems(safeItems);
      setTotal(safeTotal);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load records');
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, depsKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const setLimit = useCallback((nextLimit: number) => {
    setLimitState(nextLimit);
    setPage(1);
  }, []);

  return {
    items,
    total,
    page,
    limit,
    loading,
    error,
    setPage,
    setLimit,
    reload: load,
  };
}

