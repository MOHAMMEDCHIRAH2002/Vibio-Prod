import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Module,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AdminGuard } from '../auth/guards/admin.guard';
import { PrismaService } from '../common/prisma/prisma.service';
import { HomepageContentDto } from './content.dto';
import { SiteContentService } from './site-content.service';
import { SaveSiteContentDto } from './site-content.dto';

@Controller()
export class SiteContentController {
  constructor(private content: SiteContentService) {}
  @Get('content/site') read() { return this.content.read(); }
  @Get('admin/content/site') @UseGuards(AdminGuard)
  adminRead() { return this.content.adminRead(); }
  @Put('admin/content/site') @UseGuards(AdminGuard)
  save(@Body() dto: SaveSiteContentDto) { return this.content.save(dto); }
}

@Controller()
export class ContentController {
  constructor(private prisma: PrismaService) {}

  @Get('content/homepage')
  async read() {
    const record = await this.prisma.homepageContent.findUnique({
      where: { id: 'home' },
    });
    return record?.content ?? {};
  }

  @Put('admin/content/homepage')
  @UseGuards(AdminGuard)
  async save(@Body() data: HomepageContentDto) {
    if (
      data.announcement.items.length !== 3
    ) {
      throw new BadRequestException(
        'Expected 3 announcement items.',
      );
    }
    const content = data as unknown as Prisma.InputJsonValue;
    const record = await this.prisma.homepageContent.upsert({
      where: { id: 'home' },
      create: { id: 'home', content },
      update: { content },
    });
    return record.content;
  }
}

@Module({ controllers: [ContentController, SiteContentController], providers: [SiteContentService] })
export class ContentModule {}
