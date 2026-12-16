import { NotFoundException } from '@nestjs/common';
import {
  InAppNotificationSeverity,
  NotificationChannel,
  NotificationStatus,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { SequenceService } from '../../database/sequence.service';
import { SupportService } from '../support/support.service';
import {
  EmailNotificationAdapter,
  SmsNotificationAdapter,
  WhatsappNotificationAdapter,
} from './notification-adapters';
import { NotificationsService } from './notifications.service';

describe('Phase 9: Support Tickets & Asynchronous Notifications', () => {
  const tenantA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  function createMockPrisma(txOverrides: Record<string, unknown>) {
    return {
      withTenant: jest.fn(async (_tenantId: string, fn: (tx: unknown) => Promise<unknown>) =>
        fn(txOverrides),
      ),
    } as unknown as PrismaService;
  }

  describe('SupportService', () => {
    it('creates a ticket with TKT sequence, assigns it, and records history', async () => {
      const tx = {
        supportTicket: {
          create: jest.fn().mockResolvedValue({
            id: 'tkt-1',
            tenantId: tenantA,
            ticketRef: 'TKT-2026-000001',
            status: TicketStatus.OPEN,
          }),
          findFirst: jest.fn().mockResolvedValue({
            id: 'tkt-1',
            tenantId: tenantA,
            status: TicketStatus.OPEN,
          }),
          update: jest.fn().mockResolvedValue({
            id: 'tkt-1',
            assignedToUserId: 'user-2',
            status: TicketStatus.IN_PROGRESS,
          }),
        },
        user: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'user-2',
            firstName: 'Carlo',
            lastName: 'Reyes',
          }),
        },
        supportTicketHistory: {
          create: jest.fn().mockResolvedValue({ id: 'hist-1' }),
        },
      };
      const sequences = {
        nextSequence: jest.fn().mockResolvedValue(1),
        formatTicketRef: jest.fn().mockReturnValue('TKT-2026-000001'),
      } as unknown as SequenceService;

      const support = new SupportService(createMockPrisma(tx), sequences);

      const created = await support.createTicket(tenantA, 'user-1', {
        category: TicketCategory.DAMAGED_SHIPMENT,
        priority: TicketPriority.HIGH,
        subject: 'Damaged box on arrival',
        description: 'Outer carton crushed at Cebu hub',
      });
      expect(created.ticketRef).toBe('TKT-2026-000001');

      const assigned = await support.assignTicket(tenantA, 'tkt-1', 'user-1', {
        assignedToUserId: 'user-2',
      });
      expect(assigned.status).toBe(TicketStatus.IN_PROGRESS);
      expect(tx.supportTicketHistory.create).toHaveBeenCalledTimes(2);
    });

    it('enforces tenant isolation on ticket lookup', async () => {
      const tx = {
        supportTicket: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const support = new SupportService(createMockPrisma(tx), {} as SequenceService);
      await expect(support.getTicket('tenant-b', 'tkt-from-a')).rejects.toThrow(NotFoundException);
    });
  });

  describe('NotificationsService', () => {
    function createService(tx: Record<string, unknown>) {
      return new NotificationsService(
        createMockPrisma(tx),
        new EmailNotificationAdapter(),
        new SmsNotificationAdapter(),
        new WhatsappNotificationAdapter(),
      );
    }

    it('renders templates, prevents duplicates via idempotencyKey, and enqueues to BullMQ with exponential backoff', async () => {
      const queueAddMock = jest.fn().mockResolvedValue({ id: 'job-1' });
      const tx = {
        notificationTemplate: {
          findFirst: jest.fn().mockResolvedValue({
            code: 'SHIPMENT_CREATED',
            subject: 'Tracking {{trackingNumber}}',
            bodyTemplate: 'Shipment {{trackingNumber}} bound for {{destinationCity}}',
          }),
        },
        notificationLog: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({
            id: 'log-1',
            tenantId: tenantA,
            event: 'SHIPMENT_CREATED',
            channel: NotificationChannel.EMAIL,
            recipient: 'client@makatiretail.ph',
            renderedBody: 'Shipment LKF-PH-2026-000001 bound for Cebu',
            status: NotificationStatus.QUEUED,
          }),
        },
      };

      const service = createService(tx);
      // Stub internal BullMQ Queue
      (service as unknown as { queue: { add: jest.Mock; close: jest.Mock } }).queue = {
        add: queueAddMock,
        close: jest.fn(),
      };

      const res = await service.enqueueNotification(tenantA, {
        event: 'SHIPMENT_CREATED',
        channel: NotificationChannel.EMAIL,
        recipient: 'client@makatiretail.ph',
        variables: { trackingNumber: 'LKF-PH-2026-000001', destinationCity: 'Cebu' },
        idempotencyKey: 'idem-notif-1',
      });

      expect(res.deduplicated).toBe(false);
      expect(queueAddMock).toHaveBeenCalledWith(
        'SHIPMENT_CREATED',
        { logId: 'log-1', tenantId: tenantA },
        expect.objectContaining({
          attempts: 5,
          backoff: { type: 'exponential', delay: 2000 },
          jobId: 'idem-notif-1',
        }),
      );

      // Duplicate replay
      tx.notificationLog.findFirst.mockResolvedValueOnce(res.log);
      const dup = await service.enqueueNotification(tenantA, {
        event: 'SHIPMENT_CREATED',
        channel: NotificationChannel.EMAIL,
        recipient: 'client@makatiretail.ph',
        idempotencyKey: 'idem-notif-1',
      });
      expect(dup.deduplicated).toBe(true);
      expect(queueAddMock).toHaveBeenCalledTimes(1);
    });

    it('marks FAILED on transient provider failure and DEAD_LETTER on final attempt', async () => {
      const tx = {
        notificationLog: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'log-2',
            tenantId: tenantA,
            channel: NotificationChannel.EMAIL,
            recipient: 'bad-email-without-at',
            subject: 'Test',
            renderedBody: 'Body',
            maxAttempts: 5,
          }),
          update: jest.fn().mockResolvedValue({}),
        },
      };

      const service = createService(tx);

      await expect(service.processDeliveryAttempt(tenantA, 'log-2', 1)).rejects.toThrow(
        'Invalid email recipient',
      );
      expect(tx.notificationLog.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: NotificationStatus.FAILED,
            attempt: 1,
          }),
        }),
      );

      await expect(service.processDeliveryAttempt(tenantA, 'log-2', 5)).rejects.toThrow(
        'Invalid email recipient',
      );
      expect(tx.notificationLog.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: NotificationStatus.DEAD_LETTER,
            attempt: 5,
          }),
        }),
      );
    });

    it('records in-app activity notifications and lists/marks them read per tenant', async () => {
      const tx = {
        inAppNotification: {
          create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'notif-1',
              event: 'SHIPMENT_CREATED',
              title: 'Shipment Created',
              message: 'Created SHP-1',
              severity: InAppNotificationSeverity.SUCCESS,
              isRead: false,
            },
          ]),
          count: jest.fn().mockResolvedValue(1),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
      };

      const service = createService(tx);
      await service.recordActivity({
        tenantId: tenantA,
        event: 'shipment_created',
        title: 'Shipment Created',
        message: 'Created SHP-1',
        severity: InAppNotificationSeverity.SUCCESS,
      });

      expect(tx.inAppNotification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: tenantA,
            event: 'SHIPMENT_CREATED',
            severity: InAppNotificationSeverity.SUCCESS,
          }),
        }),
      );

      const user = {
        id: 'user-1',
        tenantId: tenantA,
        email: 'ops@tenant.test',
        firstName: 'Ops',
        lastName: 'User',
        isPlatformAdmin: false,
        roles: [],
        permissions: [],
        locationAssignments: [],
      } as unknown as Parameters<typeof service.listInAppNotifications>[0];

      const listRes = await service.listInAppNotifications(user, {});
      expect(listRes.unreadCount).toBe(1);
      expect(listRes.items).toHaveLength(1);

      const markAllRes = await service.markAllInAppAsRead(user);
      expect(markAllRes).toEqual({ updatedCount: 1 });
    });
  });
});
