import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma/prisma.service';
import { SaveSiteContentDto } from './site-content.dto';
import catalogue from './storefront-catalog.json';

export interface ContentEntry {
  key: string;
  fr: string;
  ar: string;
  kind?: string;
  shared?: boolean;
}
export const storefrontCatalogue = catalogue as ContentEntry[];
const definitions = new Map(
  storefrontCatalogue.map((entry) => [entry.key, entry]),
);
type Values = Record<string, { fr?: string; ar?: string }>;
const placeholders = (text: string) =>
  [...new Set(text.match(/\{\{[^{}]+\}\}/g) || [])].sort().join('|');

@Injectable()
export class SiteContentService {
  constructor(private prisma: PrismaService) {}
  async read() {
    const record = await this.prisma.siteContent.findUnique({
      where: { id: 'storefront' },
    });
    return this.publicValue(
      (record?.values as Values) || {},
      record?.revision || 0,
    );
  }
  private publicValue(values: Values, revision: number) {
    const translations: {
      fr: Record<string, string>;
      ar: Record<string, string>;
    } = { fr: {}, ar: {} };
    for (const [key, value] of Object.entries(values))
      if (definitions.has(key)) {
        for (const lang of ['fr', 'ar'] as const)
          if (typeof value[lang] === 'string')
            translations[lang][key] = value[lang]!;
      }
    return { revision, translations };
  }
  async adminRead() {
    return { ...(await this.read()), entries: storefrontCatalogue };
  }
  private validate(entry: ContentEntry, lang: 'fr' | 'ar', value: string) {
    if (!value.trim())
      throw new BadRequestException(
        'Empty text is not allowed; restore the default instead',
      );
    if (placeholders(value) !== placeholders(entry[lang]))
      throw new BadRequestException(
        `Keep the variables in ${entry.key} (${lang})`,
      );
    if (
      entry.kind === 'image' &&
      !/^(?:\/(?!\/)[^\s\\]*|https?:\/\/[^\s]+)$/.test(value)
    )
      throw new BadRequestException('Invalid image path or URL');
    if (entry.kind === 'url') {
      try {
        const url = new URL(value);
        if (url.protocol !== 'https:') throw Error();
      } catch {
        throw new BadRequestException('A valid HTTPS URL is required');
      }
      if (entry.key === 'siteInfo.mapEmbedUrl') {
        const url = new URL(value);
        if (
          ![
            'www.google.com',
            'maps.google.com',
            'google.com',
            'www.google.ma',
          ].includes(url.hostname)
        )
          throw new BadRequestException('Use a Google Maps embed URL');
      }
    }
    if (entry.kind === 'phone' && !/^\+?[0-9 ()\-]{6,35}$/.test(value))
      throw new BadRequestException('Invalid telephone number');
    if (entry.kind === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
      throw new BadRequestException('Invalid email address');
    if (entry.kind === 'time' && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))
      throw new BadRequestException('Use HH:MM');
    if (entry.kind === 'closed' && !['true', 'false'].includes(value))
      throw new BadRequestException('Invalid opening-hours status');
  }
  async save(dto: SaveSiteContentDto) {
    if (
      new Set(dto.changes.map((change) => change.key)).size !==
      dto.changes.length
    )
      throw new BadRequestException('Duplicate text keys');
    for (const change of dto.changes) {
      const entry = definitions.get(change.key);
      if (!entry)
        throw new BadRequestException('This content field is not editable');
      if (change.fr === undefined && change.ar === undefined)
        throw new BadRequestException('No changes supplied');
      if (entry.shared && change.ar !== undefined)
        throw new BadRequestException(
          'Edit shared fields in the French column',
        );
      for (const lang of ['fr', 'ar'] as const)
        if (typeof change[lang] === 'string')
          this.validate(entry, lang, change[lang]!);
    }
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const current = await tx.siteContent.findUnique({
            where: { id: 'storefront' },
          });
          if ((current?.revision || 0) !== dto.revision)
            throw new ConflictException(
              'Content was changed by another administrator. Reload before saving.',
            );
          const values: Values = structuredClone(
            (current?.values as Values) || {},
          );
          for (const change of dto.changes) {
            const next = { ...values[change.key] };
            const entry = definitions.get(change.key)!;
            for (const lang of ['fr', 'ar'] as const) {
              const value = entry.shared ? change.fr : change[lang];
              if (value === null) delete next[lang];
              else if (value !== undefined) next[lang] = value;
            }
            if (Object.keys(next).length) values[change.key] = next;
            else delete values[change.key];
          }
          const record = await tx.siteContent.upsert({
            where: { id: 'storefront' },
            create: { values: values as Prisma.InputJsonValue, revision: 1 },
            update: {
              values: values as Prisma.InputJsonValue,
              revision: { increment: 1 },
            },
          });
          return this.publicValue(values, record.revision);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (['P2034', 'P2002'].includes(error?.code))
        throw new ConflictException(
          'Another administrator saved content. Reload and try again.',
        );
      throw error;
    }
  }
}
