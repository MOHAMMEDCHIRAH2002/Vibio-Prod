import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CurationKind, Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma/prisma.service';
import { CreateCurationDto, UpdateCurationDto } from './curations.dto';

export function curationKind(value: string): CurationKind {
  if (value === 'selections') return CurationKind.SELECTION;
  if (value === 'rituels') return CurationKind.RITUAL;
  throw new NotFoundException('Unknown collection type');
}
const publicSelect = {
  id: true,
  kind: true,
  slug: true,
  title: true,
  title_ar: true,
  description: true,
  description_ar: true,
  image: true,
  sortOrder: true,
  updatedAt: true,
} satisfies Prisma.CuratedGroupSelect;

@Injectable()
export class CurationsService {
  constructor(private prisma: PrismaService) {}

  list(kind: CurationKind, admin = false) {
    if (admin)
      return this.prisma.curatedGroup.findMany({
        where: { kind },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        include: { _count: { select: { products: true } } },
      });
    return this.prisma.curatedGroup.findMany({
      where: { kind, ...(admin ? {} : { isActive: true }) },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: publicSelect,
    });
  }
  async publicDetail(kind: CurationKind, slug: string) {
    const group = await this.prisma.curatedGroup.findFirst({
      where: { kind, slug, isActive: true },
      select: publicSelect,
    });
    if (!group) throw new NotFoundException('Collection not found');
    return group;
  }
  async detail(kind: CurationKind, id: string) {
    const group = await this.prisma.curatedGroup.findFirst({
      where: { kind, id },
      include: {
        products: {
          orderBy: [{ position: 'asc' }, { productId: 'asc' }],
          include: {
            product: {
              select: {
                id: true,
                name: true,
                name_ar: true,
                isActive: true,
                deletedAt: true,
              },
            },
          },
        },
      },
    });
    if (!group) throw new NotFoundException('Collection not found');
    return group;
  }
  async save(
    kind: CurationKind,
    dto: CreateCurationDto | UpdateCurationDto,
    id?: string,
  ) {
    if (Object.values(dto).some(value => value === null)) throw new BadRequestException('Fields cannot be null; use an empty string or array to clear optional content');
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const current = id
            ? await tx.curatedGroup.findFirst({ where: { id, kind } })
            : null;
          if (id && !current)
            throw new NotFoundException('Collection not found');
          const { productIds, ...fields } = dto;
          if (
            (fields.isActive ?? current?.isActive) &&
            !(fields.image ?? current?.image)?.trim()
          )
            throw new BadRequestException(
              'An image is required before publishing',
            );
          if (productIds !== undefined) {
            const count = await tx.product.count({
              where: { id: { in: productIds }, deletedAt: null },
            });
            if (count !== productIds.length)
              throw new BadRequestException(
                'One or more selected products no longer exist',
              );
          }
          const group = current
            ? await tx.curatedGroup.update({ where: { id }, data: fields })
            : await tx.curatedGroup.create({
                data: {
                  ...(fields as CreateCurationDto),
                  kind,
                  sortOrder:
                    ((
                      await tx.curatedGroup.aggregate({
                        where: { kind },
                        _max: { sortOrder: true },
                      })
                    )._max.sortOrder ?? -1) + 1,
                },
              });
          if (productIds !== undefined) {
            await tx.curatedGroupProduct.deleteMany({
              where: { groupId: group.id },
            });
            if (productIds.length)
              await tx.curatedGroupProduct.createMany({
                data: productIds.map((productId, position) => ({
                  groupId: group.id,
                  productId,
                  position,
                })),
              });
          }
          return group;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error?.code === 'P2002')
        throw new ConflictException(
          'This URL slug is already used in this section',
        );
      if (error?.code === 'P2034')
        throw new ConflictException(
          'The catalogue changed. Please reload and try again.',
        );
      throw error;
    }
  }
  async reorder(kind: CurationKind, ids: string[]) {
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.curatedGroup.findMany({
          where: { kind },
          select: { id: true },
        });
        if (
          rows.length !== ids.length ||
          rows.some((row) => !ids.includes(row.id))
        )
          throw new BadRequestException(
            'Reload the complete list before reordering',
          );
        for (const [sortOrder, id] of ids.entries())
          await tx.curatedGroup.update({ where: { id }, data: { sortOrder } });
        return { success: true };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
  async remove(kind: CurationKind, id: string) {
    const result = await this.prisma.curatedGroup.deleteMany({
      where: { kind, id },
    });
    if (!result.count) throw new NotFoundException('Collection not found');
    return { success: true };
  }
}
