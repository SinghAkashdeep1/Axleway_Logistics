import { describe, expect, it } from 'vitest';
import { QUEUE_NAMES } from './queues';

describe('QUEUE_NAMES', () => {
  it('defines distinct namespaced BullMQ queue names', () => {
    const values = Object.values(QUEUE_NAMES);
    expect(values.length).toBeGreaterThanOrEqual(3);
    expect(new Set(values).size).toBe(values.length);
    for (const name of values) {
      expect(name.startsWith('logistics.')).toBe(true);
    }
  });
});
