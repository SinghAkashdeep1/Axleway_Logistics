import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateCustomerAddressDto,
  CreateCustomerDto,
  ListCustomersQueryDto,
  UpdateCustomerDto,
} from './dto/customer.dto';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string, query: ListCustomersQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CustomerWhereInput = {
      tenantId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerType ? { customerType: query.customerType } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { customerCode: { contains: query.search, mode: 'insensitive' } },
              { contactName: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [items, total] = await Promise.all([
        tx.customer.findMany({
          where,
          include: {
            addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] },
            _count: { select: { shipments: true, invoices: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        tx.customer.count({ where }),
      ]);

      return {
        items,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    });
  }

  async getById(tenantId: string, id: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id, tenantId },
        include: {
          addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] },
          shipments: {
            orderBy: { createdAt: 'desc' },
            take: 25,
            select: {
              id: true,
              shipmentRef: true,
              trackingNumber: true,
              status: true,
              selectedService: true,
              paymentType: true,
              receiverName: true,
              destinationCity: true,
              createdAt: true,
            },
          },
          invoices: {
            orderBy: { issuedAt: 'desc' },
            take: 20,
          },
        },
      });
      if (!customer) {
        throw new NotFoundException('Customer not found');
      }
      return customer;
    });
  }

  async create(tenantId: string, dto: CreateCustomerDto) {
    const code = dto.customerCode.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.customer.findFirst({
        where: { tenantId, customerCode: code },
      });
      if (existing) {
        throw new ConflictException(`Customer code ${code} already exists`);
      }

      return tx.customer.create({
        data: {
          tenantId,
          customerCode: code,
          customerType: dto.customerType,
          name: dto.name.trim(),
          legalName: dto.legalName?.trim() || null,
          taxId: dto.taxId?.trim() || null,
          contactName: dto.contactName.trim(),
          email: dto.email?.trim().toLowerCase() || null,
          phone: dto.phone.trim(),
        },
        include: { addresses: true },
      });
    });
  }

  async update(tenantId: string, id: string, dto: UpdateCustomerDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.customer.findFirst({ where: { id, tenantId } });
      if (!existing) {
        throw new NotFoundException('Customer not found');
      }

      return tx.customer.update({
        where: { id },
        data: {
          ...(dto.customerType !== undefined ? { customerType: dto.customerType } : {}),
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.legalName !== undefined ? { legalName: dto.legalName.trim() || null } : {}),
          ...(dto.taxId !== undefined ? { taxId: dto.taxId.trim() || null } : {}),
          ...(dto.contactName !== undefined ? { contactName: dto.contactName.trim() } : {}),
          ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() || null } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
        include: { addresses: true },
      });
    });
  }

  async addAddress(tenantId: string, customerId: string, dto: CreateCustomerAddressDto) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: customerId, tenantId },
      });
      if (!customer) {
        throw new NotFoundException('Customer not found');
      }

      if (dto.isDefault) {
        await tx.customerAddress.updateMany({
          where: { tenantId, customerId },
          data: { isDefault: false },
        });
      }

      return tx.customerAddress.create({
        data: {
          tenantId,
          customerId,
          label: dto.label.trim(),
          addressLine1: dto.addressLine1.trim(),
          city: dto.city.trim(),
          state: dto.state.trim(),
          postalCode: dto.postalCode.trim(),
          isDefault: Boolean(dto.isDefault),
        },
      });
    });
  }
}
