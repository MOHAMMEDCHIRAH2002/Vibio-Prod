import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { randomUUID } from 'crypto';
import { BrandDto, DeliveryDto, PaymentsDto } from './commerce.dto';

@Injectable()
export class CommerceService {
  constructor(private prisma: PrismaService) {}

  brands() {
    return this.prisma.brand.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { products: { where: { deletedAt: null, isActive: true } } },
        },
      },
    });
  }
  async saveBrand(data: BrandDto, id?: string) {
    const name = data.name.trim();
    if (!name) throw new BadRequestException('Brand name is required');
    const duplicate = await this.prisma.brand.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(id ? { id: { not: id } } : {}),
      },
    });
    if (duplicate)
      throw new ConflictException('A brand with this name already exists');
    try {
      return id
        ? await this.prisma.brand.update({
            where: { id },
            data: { ...data, name },
          })
        : await this.prisma.brand.create({ data: { ...data, name } });
    } catch (error) {
      if (error.code === 'P2002')
        throw new ConflictException('Brand already exists');
      if (error.code === 'P2025')
        throw new NotFoundException('Brand not found');
      throw error;
    }
  }
  async deleteBrand(id: string) {
    // Reject even archived associations: deleting a brand must never silently alter products.
    if (await this.prisma.product.count({ where: { brandId: id } }))
      throw new ConflictException(
        'Reassign products before deleting this brand',
      );
    try {
      return await this.prisma.brand.delete({ where: { id } });
    } catch (error) {
      if (error.code === 'P2003')
        throw new ConflictException('Brand is in use');
      if (error.code === 'P2025')
        throw new NotFoundException('Brand not found');
      throw error;
    }
  }

  async settings(admin = false) {
    const [delivery, payments] = await Promise.all([
      this.prisma.deliveryMethod.findMany({
        where: admin ? {} : { enabled: true },
        orderBy: { id: 'asc' },
      }),
      this.prisma.commerceSettings.findUnique({ where: { id: 'store' } }),
    ]);
    // No card provider exists in this application. Never advertise a simulated checkout.
    return {
      delivery,
      payments: {
        codEnabled: payments?.codEnabled ?? false,
        cardEnabled: payments?.cardEnabled ?? false,
        cardReady: false,
      },
      paymentMethods: payments?.codEnabled ? ['cod'] : [],
    };
  }
  async saveDelivery(data: DeliveryDto, id?: string) {
    if (!data.name.trim() || data.maxDays < data.minDays)
      throw new BadRequestException('Invalid delivery name or delivery time');
    const cities = data.zones.flatMap((zone) =>
      zone.cities.map((city) => this.normalizeCity(city)),
    );
    if (cities.some((city) => !city) || new Set(cities).size !== cities.length)
      throw new BadRequestException(
        'Delivery cities must be nonempty and unique across zones',
      );
    const fields = {
      ...data,
      name: data.name.trim(),
      freeAbove: data.freeAbove ?? null,
      zones: data.zones.map((zone) => ({
        name: zone.name.trim(),
        cities: zone.cities.map((city) => city.trim()),
        fee: zone.fee,
      })),
    };
    return id
      ? this.prisma.deliveryMethod.update({ where: { id }, data: fields })
      : this.prisma.deliveryMethod.create({
          data: { ...fields, id: randomUUID() },
        });
  }
  async savePayments(data: PaymentsDto) {
    if (data.cardEnabled) {
      throw new BadRequestException('Only cash on delivery is supported');
    }
    return this.prisma.commerceSettings.upsert({
      where: { id: 'store' },
      create: { id: 'store', ...data },
      update: data,
    });
  }
  normalizeCity(city: string) {
    return city.trim().normalize('NFKC').toLocaleLowerCase('fr');
  }
  async quote(methodId: string | undefined, subtotal: number, city?: string) {
    const method = methodId
      ? await this.prisma.deliveryMethod.findUnique({ where: { id: methodId } })
      : await this.prisma.deliveryMethod.findFirst({
          where: { enabled: true },
          orderBy: { id: 'asc' },
        });
    if (!method?.enabled)
      throw new BadRequestException(
        'Delivery method is unavailable. Please review checkout.',
      );
    const zones = method.zones as unknown as DeliveryDto['zones'];
    const zone =
      city &&
      zones.find((zone) =>
        zone.cities.some(
          (value) => this.normalizeCity(value) === this.normalizeCity(city),
        ),
      );
    const fee =
      method.freeAbove !== null && subtotal >= Number(method.freeAbove)
        ? 0
        : zone
          ? zone.fee
          : Number(method.fee);
    return {
      methodId: method.id,
      fee,
      minDays: method.minDays,
      maxDays: method.maxDays,
    };
  }
  async assertPayment(method: string) {
    const settings = await this.settings();
    if (!settings.paymentMethods.includes(method))
      throw new BadRequestException('Payment method is unavailable');
  }
}
