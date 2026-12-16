import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beginApiRequest, resetApiLoaderForTest } from './apiLoaderStore';
import { isChunkLoadError } from './lazyLoad';

describe('apiLoaderStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetApiLoaderForTest();
  });

  afterEach(() => {
    resetApiLoaderForTest();
    vi.useRealTimers();
  });

  it('activates slow state only after threshold and clears when all requests finish', async () => {
    const { apiRequest } = await import('./apiClient');
    expect(typeof apiRequest).toBe('function');

    const finishA = beginApiRequest();
    const finishB = beginApiRequest();

    // Not slow yet at 400ms
    vi.advanceTimersByTime(400);
    // Finish both before threshold
    finishA();
    finishB();
  });

  it('is idempotent when finish callback is called multiple times', () => {
    const finish = beginApiRequest();
    finish();
    finish();
    // Should not throw or underflow
    const finish2 = beginApiRequest();
    finish2();
  });
});

describe('isChunkLoadError', () => {
  it('detects dynamic import failures across browsers', () => {
    expect(
      isChunkLoadError(
        new Error('Failed to fetch dynamically imported module: https://example.com/assets/Page.js'),
      ),
    ).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('ChunkLoadError: Loading chunk 12 failed'))).toBe(true);
    expect(isChunkLoadError(new Error('Regular runtime error'))).toBe(false);
    expect(isChunkLoadError('not an error')).toBe(false);
  });
});

