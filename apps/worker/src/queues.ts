export const QUEUE_NAMES = {
  NOTIFICATIONS: 'logistics.notifications',
  EXPORTS: 'logistics.exports',
  AUDIT_ARCHIVE: 'logistics.audit-archive',
  BULK_IMPORTS: 'logistics.bulk-imports',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];
