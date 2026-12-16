import { describe, expect, it } from 'vitest';
import { ApiClientError } from './apiClient';

describe('ApiClientError', () => {
  it('captures status, code, and correlationId', () => {
    const err = new ApiClientError('NOT_FOUND', 'Resource missing', 404, 'corr-123');
    expect(err.name).toBe('ApiClientError');
    expect(err.code).toBe('NOT_FOUND');
    expect(err.status).toBe(404);
    expect(err.correlationId).toBe('corr-123');
    expect(err.message).toBe('Resource missing');
  });
});
