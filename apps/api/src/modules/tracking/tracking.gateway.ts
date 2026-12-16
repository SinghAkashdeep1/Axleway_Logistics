import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import * as jwt from 'jsonwebtoken';
import type { Server, Socket } from 'socket.io';
import { ACCESS_COOKIE } from '../auth/auth.controller';
import { type AccessTokenPayload, AuthService } from '../auth/auth.service';

export interface LifecycleBroadcastPayload {
  eventId: string;
  shipmentId: string;
  trackingNumber: string;
  previousStatus: string;
  newStatus: string;
  location: string;
  description: string;
  occurredAt: string;
}

@Injectable()
@WebSocketGateway({
  namespace: '/ws/tracking',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class TrackingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(TrackingGateway.name);

  @WebSocketServer()
  server?: Server;

  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const cookieHeader = client.handshake.headers.cookie ?? '';
      const accessCookie = cookieHeader
        .split('; ')
        .find((c) => c.startsWith(`${ACCESS_COOKIE}=`))
        ?.split('=')
        .slice(1)
        .join('=');

      if (!accessCookie) {
        client.disconnect(true);
        return;
      }

      const decoded = jwt.verify(
        decodeURIComponent(accessCookie),
        this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      ) as AccessTokenPayload;

      const user = await this.authService.validateAccessSession(decoded);
      await client.join(`tenant:${user.tenantId}`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.logger.debug(`WebSocket disconnected: ${client.id}`);
  }

  broadcastLifecycleUpdate(tenantId: string, payload: LifecycleBroadcastPayload): void {
    if (!this.server) return;
    this.server.to(`tenant:${tenantId}`).emit('shipment.lifecycle.updated', payload);
  }
}
