import {
  BadRequestException,
  ConflictException,
  Injectable,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import { ProductsService } from "../products.service";
import { UploadService } from "../../upload/upload.service";
import {
  COLUMNS,
  ImportMode,
  InputRow,
  makeWorkbook,
  parseWorkbook,
  slugify,
  Values,
} from "./catalogue-workbook";

type CategoryStep = {
  id?: string;
  slug: string;
  name: string;
  name_ar?: string;
  parentSlug?: string;
};
type Plan = {
  key: string;
  product: any;
  rows: InputRow[];
  errors: string[];
  warnings: string[];
  data: any;
  variants: { id?: string; data: any; row: number }[];
  category?: CategoryStep[];
  tags?: any[];
  action: "created" | "updated" | "skipped";
  before: string;
  imageImports?: { source: string; publicId: string }[];
};
const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const include = {
  variants: { orderBy: { id: "asc" as const } },
  tags: { orderBy: { slug: "asc" as const } },
};
const fields = [
  "slug",
  "name",
  "name_ar",
  "description",
  "description_ar",
  "shortDesc",
  "shortDesc_ar",
  "comparePrice",
  "weight",
  "isActive",
  "isFeatured",
  "metaTitle",
  "metaTitle_ar",
  "metaDesc",
  "metaDesc_ar",
  "images",
] as const;
const variantFields = {
  variantName: "name",
  variantName_ar: "name_ar",
  variantValue: "value",
  variantValue_ar: "value_ar",
  price: "price",
  stock: "stock",
  sku: "sku",
} as const;

@Injectable()
export class CatalogueService {
  constructor(
    private prisma: PrismaService,
    private products: ProductsService,
    private config: ConfigService,
    private upload: UploadService,
  ) {}

  private normalizeImages(urls: string[]) {
    const uploads: { source: string; publicId: string }[] = [];
    const images = urls.map((url) => {
      if (url.startsWith("/")) return url;
      const parsed = new URL(url);
      if (
        parsed.protocol === "https:" &&
        [
          "res.cloudinary.com",
          "images.unsplash.com",
          "lh3.googleusercontent.com",
          "placehold.co",
        ].includes(parsed.hostname)
      )
        return url;
      const cloud = this.config.get<string>("CLOUDINARY_CLOUD_NAME");
      if (
        !cloud ||
        !this.config.get("CLOUDINARY_API_KEY") ||
        !this.config.get("CLOUDINARY_API_SECRET")
      )
        throw new Error(
          "Images externes : configurez Cloudinary ou utilisez une URL HTTPS deja hebergee sur Cloudinary.",
        );
      if (!/^[a-zA-Z0-9_-]+$/.test(cloud))
        throw new Error("Configuration Cloudinary invalide.");
      const publicId =
        "vibio/catalogue/" + createHash("sha256").update(url).digest("hex");
      uploads.push({ source: url, publicId });
      return `https://res.cloudinary.com/${cloud}/image/upload/${publicId}`;
    });
    return { images, uploads };
  }

  private signature(payload: string) {
    const secret = this.config.get<string>("JWT_SECRET");
    if (!secret)
      throw new BadRequestException(
        "La signature des apercus est indisponible (JWT_SECRET).",
      );
    return createHmac("sha256", secret)
      .update("vibio-catalogue:" + payload)
      .digest("base64url");
  }

  private fingerprint(product: any) {
    return digest(product ? JSON.parse(JSON.stringify(product)) : null);
  }

  private categoryPath(
    category: any,
    categories: any[],
    visited = new Set<string>(),
  ): string {
    if (!category) return "";
    if (visited.has(category.id))
      throw new BadRequestException("Hierarchie de categories cyclique.");
    visited.add(category.id);
    const parent = categories.find((c) => c.id === category.parentId);
    return (
      (parent ? this.categoryPath(parent, categories, visited) + " > " : "") +
      category.name
    );
  }

  private resolveCategory(
    values: any,
    categories: any[],
    aliases: any[],
  ): CategoryStep[] | undefined {
    if (!values.categoryId && !values.categoryPath && !values.categorySlug)
      return;
    let existing = values.categoryId
      ? categories.find((c) => c.id === values.categoryId)
      : undefined;
    if (values.categoryId && !existing)
      throw new Error(
        "Category ID inconnu. Retirez cet ID pour creer une nouvelle categorie.",
      );
    if (values.categorySlug) {
      const bySlug =
        categories.find((c) => c.slug === values.categorySlug) ||
        categories.find(
          (c) =>
            c.id ===
            aliases.find((a) => a.slug === values.categorySlug)?.categoryId,
        );
      if (existing && bySlug?.id !== existing.id)
        throw new Error("Category ID et Category Slug ne correspondent pas.");
      existing ||= bySlug;
    }
    if (existing) {
      if (
        values.categoryPath &&
        this.categoryPath(existing, categories) !==
          values.categoryPath
            .split(">")
            .map((s) => s.trim())
            .join(" > ")
      )
        throw new Error(
          "Categorie (chemin) et identifiant differents. Pour changer de categorie, retirez Category ID et Category Slug.",
        );
      return [{ id: existing.id, slug: existing.slug, name: existing.name }];
    }
    if (!values.categoryPath)
      throw new Error("Categorie (chemin) requise pour creer une categorie.");
    const names = values.categoryPath.split(">").map((s) => s.trim());
    if (names.some((s) => !s) || names.length > 10)
      throw new Error("Chemin de categorie invalide (10 niveaux maximum).");
    const steps: CategoryStep[] = [];
    let parentId: string | null = null,
      parentSlug: string | undefined;
    names.forEach((name, i) => {
      const matches = categories.filter(
        (c) => c.name === name && c.parentId === parentId,
      );
      if (matches.length > 1)
        throw new Error("Nom de categorie ambigu. Utilisez Category ID.");
      const found = matches[0];
      let slug =
        found?.slug ||
        (i === names.length - 1 && values.categorySlug
          ? values.categorySlug
          : slugify(name));
      if (!slug) throw new Error("Nom/slug de categorie invalide.");
      const collision = categories.find((c) => c.slug === slug);
      if (!found && collision) slug = `${parentSlug || "categorie"}-${slug}`;
      if (
        !found &&
        (categories.some((c) => c.slug === slug) ||
          aliases.some((a) => a.slug === slug))
      )
        throw new Error(
          "Slug de categorie reserve. Precisez un Category Slug unique.",
        );
      steps.push({
        ...(found ? { id: found.id } : {}),
        slug,
        name,
        ...(i === names.length - 1 && values.categoryName_ar
          ? { name_ar: values.categoryName_ar }
          : {}),
        ...(parentSlug ? { parentSlug } : {}),
      });
      parentSlug = slug;
      parentId = found?.id || `new:${slug}`;
    });
    return steps;
  }

  private async plan(buffer: Buffer, mode: ImportMode): Promise<Plan[]> {
    const rows = await parseWorkbook(buffer, mode);
    const strings = (key: string) =>
      rows.flatMap((r) =>
        typeof r.values[key] === "string" ? [r.values[key] as string] : [],
      );
    const [products, categories, aliases] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          OR: [
            { id: { in: strings("productId") } },
            {
              slug: {
                in: strings("slug").concat(
                  rows
                    .filter((r) => r.values.name)
                    .map((r) => slugify(String(r.values.name))),
                ),
              },
            },
            {
              variants: {
                some: {
                  OR: [
                    { sku: { in: strings("sku") } },
                    { id: { in: strings("variantId") } },
                  ],
                },
              },
            },
          ],
        },
        include,
      }),
      this.prisma.category.findMany(),
      this.prisma.categorySlugAlias.findMany(),
    ]);
    const groups = new Map<string, Plan>();
    const seen = new Map<string, InputRow>();
    for (const row of rows) {
      const v: any = row.values;
      const byId = v.productId
        ? products.find((p) => p.id === v.productId)
        : null;
      const byVariant = v.variantId
        ? products.find((p) => p.variants.some((x) => x.id === v.variantId))
        : null;
      const bySku = v.sku
        ? products.find((p) => p.variants.some((x) => x.sku === v.sku))
        : null;
      const slug = v.slug || (v.name ? slugify(v.name) : "");
      // A name-derived slug is only a creation default, never an implicit
      // instruction to merge into an existing product with a different SKU.
      const bySlug = v.slug ? products.find((p) => p.slug === v.slug) : null;
      const candidates = [
        ...new Set(
          [byId, byVariant, bySku, bySlug].filter(Boolean).map((p) => p.id),
        ),
      ];
      if (v.productId && !byId) row.errors.push("Product ID inconnu.");
      if (v.variantId && !byVariant) row.errors.push("Variant ID inconnu.");
      if (candidates.length > 1)
        row.errors.push(
          "Les identifiants/SKU/slug correspondent a des produits differents.",
        );
      const product = byId || byVariant || bySku || bySlug || null;
      if (!product && !v.slug && slug && products.some((p) => p.slug === slug)) {
        row.errors.push('Le slug genere depuis le nom existe deja. Indiquez Product ID/Slug pour ajouter une variante, ou un nouveau Product Slug pour creer un produit distinct.');
      }
      if (product?.deletedAt)
        row.errors.push(
          "Produit supprime : restauration manuelle requise, aucune recreation.",
        );
      if (!product && mode === "stock")
        row.errors.push(
          "SKU/variante introuvable : aucune creation en mode stock.",
        );
      if (!product && !slug)
        row.errors.push("Nom ou Product Slug requis pour un nouveau produit.");
      const variantById = product?.variants.find((x) => x.id === v.variantId);
      const variantBySku = product?.variants.find(
        (x) => x.sku === v.sku && !!v.sku,
      );
      if (variantById && v.sku && variantById.sku !== v.sku)
        row.errors.push(
          "SKU et Variant ID differents. Un import ne renomme pas les SKU existants.",
        );
      const variant = variantById || variantBySku;
      if (mode === "stock" && !variant)
        row.errors.push("Stock : SKU ou Variant ID existant requis.");
      if (
        mode === "stock" &&
        !["price", "stock", "comparePrice"].some((k) => v[k] !== undefined)
      )
        row.errors.push("Aucun stock ou prix a mettre a jour.");
      if (!variant && (v.sku || !product)) {
        if (!v.sku)
          row.errors.push("SKU texte requis pour une nouvelle variante.");
        if (v.price === undefined && v.basePrice === undefined)
          row.errors.push("Prix variante requis pour une nouvelle variante.");
      }
      if (
        mode === "catalogue" &&
        !variant &&
        !v.sku &&
        ["price", "stock", "variantName", "variantValue"].some(
          (k) => v[k] !== undefined,
        )
      )
        row.errors.push(
          "Indiquez SKU ou Variant ID pour modifier une variante.",
        );
      for (const identity of [
        v.sku ? `sku:${v.sku}` : "",
        v.variantId ? `variant:${v.variantId}` : "",
        variant ? `target:${variant.id}` : "",
      ].filter(Boolean)) {
        const previous = seen.get(identity);
        if (previous) {
          const message = `Doublon ${identity} (lignes ${previous.row} et ${row.row}).`;
          previous.errors.push(message);
          row.errors.push(message);
        } else seen.set(identity, row);
      }
      const key = product ? product.id : `new:${slug || row.row}`;
      let plan = groups.get(key);
      if (!plan) {
        plan = {
          key,
          product,
          rows: [],
          errors: [],
          warnings: [],
          data: {},
          variants: [],
          action: product ? "skipped" : "created",
          before: this.fingerprint(product),
        };
        groups.set(key, plan);
      }
      plan.rows.push(row);
      const merge = (key: string, value: any) => {
        if (value === undefined) return;
        if (plan.data[key] !== undefined && !equal(plan.data[key], value))
          row.errors.push(`Informations produit contradictoires : ${key}.`);
        else plan.data[key] = value;
      };
      if (mode === "catalogue") {
        for (const key of fields) merge(key, v[key]);
        if (!product) merge("slug", slug);
        for (const key of [
          "categoryId",
          "categoryPath",
          "categorySlug",
          "categoryName_ar",
          "tags",
          "basePrice",
        ])
          merge(key, v[key]);
      } else merge("comparePrice", v.comparePrice);
      if (variant || v.sku) {
        const data: any = {};
        for (const [source, target] of Object.entries(variantFields)) {
          if (mode === "stock" && !["price", "stock"].includes(source))
            continue;
          if (
            v[source] !== undefined &&
            (!variant || String(variant[target] ?? "") !== String(v[source]))
          )
            data[target] = v[source];
        }
        if (!variant)
          Object.assign(data, {
            name: data.name || "Format",
            value: data.value || "Standard",
            price: data.price ?? v.basePrice,
            stock: data.stock ?? 0,
          });
        if (Object.keys(data).length)
          plan.variants.push({
            ...(variant ? { id: variant.id } : {}),
            data,
            row: row.row,
          });
      }
    }
    const plans = [...groups.values()];
    // Detect different new/existing groups claiming the same final product URL.
    const slugs = new Map<string, Plan>();
    for (const plan of plans) {
      const slug = plan.data.slug || plan.product?.slug;
      if (slug && slugs.has(slug)) {
        plan.errors.push("Product Slug repete pour plusieurs produits.");
        slugs
          .get(slug)
          .errors.push("Product Slug repete pour plusieurs produits.");
      } else if (slug) slugs.set(slug, plan);
      if (!plan.product && (!plan.data.name || !plan.data.description))
        plan.errors.push("Nom et Description requis pour creer un produit.");
      if (
        plan.data.slug &&
        (!/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(plan.data.slug) ||
          plan.data.slug.length > 200)
      )
        plan.errors.push(
          "Product Slug invalide : lettres/chiffres et tirets, 200 caracteres maximum.",
        );
      try {
        plan.category = this.resolveCategory(plan.data, categories, aliases);
      } catch (e) {
        plan.errors.push(e.message);
      }
      plan.tags = plan.data.tags;
      if (plan.data.images) {
        try {
          const normalized = this.normalizeImages(plan.data.images);
          plan.data.images = normalized.images;
          plan.imageImports = normalized.uploads;
          if (normalized.uploads.length)
            plan.warnings.push(
              "Images externes copiees vers Cloudinary a la confirmation (aucun transfert pendant l apercu).",
            );
        } catch (error) {
          plan.errors.push(error.message);
        }
      }
      for (const key of [
        "categoryId",
        "categoryPath",
        "categorySlug",
        "categoryName_ar",
        "tags",
      ])
        delete plan.data[key];
      if (plan.category) {
        const leaf = plan.category[plan.category.length - 1];
        if (plan.product && leaf.id && leaf.id === plan.product.categoryId)
          plan.category = undefined;
      }
      if (
        plan.tags &&
        equal(
          plan.tags.map((t) => t.slug).sort(),
          (plan.product?.tags || []).map((t) => t.slug).sort(),
        )
      )
        plan.tags = undefined;
      const pricesChanged =
        !plan.product || plan.variants.some((v) => v.data.price !== undefined);
      if (pricesChanged) {
        const prices = (plan.product?.variants || [])
          .map((v) =>
            Number(
              plan.variants.find((op) => op.id === v.id)?.data.price ?? v.price,
            ),
          )
          .concat(
            plan.variants.filter((v) => !v.id).map((v) => Number(v.data.price)),
          );
        if (prices.length) {
          const min = Math.min(...prices);
          if (
            plan.data.basePrice !== undefined &&
            Number(plan.data.basePrice) !== min
          )
            plan.warnings.push(
              "Prix produit recalcule depuis la variante la moins chere.",
            );
          plan.data.basePrice = min;
        }
      } else if (
        plan.data.basePrice !== undefined &&
        plan.product?.variants.length &&
        Number(plan.product.basePrice) !== plan.data.basePrice
      ) {
        plan.errors.push(
          "Pour changer le prix produit, modifiez Prix variante.",
        );
      }
      if (plan.product)
        for (const [key, value] of Object.entries(plan.data)) {
          const current =
            ["basePrice", "comparePrice"].includes(key) &&
            plan.product[key] != null
              ? Number(plan.product[key])
              : plan.product[key];
          if (equal(current, value)) delete plan.data[key];
        }
      plan.errors.push(
        ...plan.rows.flatMap((r) =>
          r.errors.map((e) => `Ligne ${r.row} : ${e}`),
        ),
      );
      if (
        plan.product &&
        (Object.keys(plan.data).length ||
          plan.variants.length ||
          plan.category ||
          plan.tags)
      )
        plan.action = "updated";
    }
    return plans;
  }

  private planDigest(plans: Plan[]) {
    return digest(
      plans.map(
        ({
          key,
          before,
          data,
          variants,
          category,
          tags,
          imageImports,
          errors,
        }) => ({
          key,
          before,
          data,
          variants,
          category,
          tags,
          imageImports,
          errors,
        }),
      ),
    );
  }

  async preview(buffer: Buffer, mode: ImportMode, userId: string) {
    const plans = await this.plan(buffer, mode);
    const exp = Date.now() + 15 * 60 * 1000;
    const payload = Buffer.from(
      JSON.stringify({
        userId,
        mode,
        file: digest(buffer.toString("base64")),
        plan: this.planDigest(plans),
        exp,
      }),
    ).toString("base64url");
    return {
      token: `${payload}.${this.signature(payload)}`,
      expiresAt: new Date(exp).toISOString(),
      mode,
      summary: this.summary(
        plans.map((p) => ({ status: p.errors.length ? "failed" : p.action })),
      ),
      products: plans.map((p) => ({
        key: p.key,
        productId: p.product?.id,
        name: p.data.name || p.product?.name || "",
        rows: p.rows.map((r) => r.row),
        status: p.errors.length ? "failed" : p.action,
        errors: p.errors,
        warnings: p.warnings,
        changes: {
          product: p.data,
          variants: p.variants.map((op) => ({
            row: op.row,
            variantId: op.id,
            before: op.id
              ? p.product.variants.find((v) => v.id === op.id)
              : null,
            after: op.data,
          })),
          categories: p.category,
          tags: p.tags,
        },
      })),
    };
  }

  private summary(items: { status: string }[]) {
    return Object.fromEntries(
      ["created", "updated", "skipped", "failed"].map((status) => [
        status,
        items.filter((p) => p.status === status).length,
      ]),
    );
  }

  async apply(buffer: Buffer, mode: ImportMode, token: string, userId: string) {
    let signed: any;
    try {
      const [payload, signature, extra] = (token || "").split(".");
      const expected = Buffer.from(this.signature(payload));
      const received = Buffer.from(signature || "");
      if (
        extra ||
        expected.length !== received.length ||
        !timingSafeEqual(expected, received)
      )
        throw new Error();
      signed = JSON.parse(Buffer.from(payload, "base64url").toString());
      if (
        signed.userId !== userId ||
        signed.mode !== mode ||
        signed.file !== digest(buffer.toString("base64")) ||
        signed.exp < Date.now()
      )
        throw new Error();
    } catch {
      throw new BadRequestException(
        "Confirmation invalide ou expiree. Relancez l apercu avec le meme fichier.",
      );
    }
    const plans = await this.plan(buffer, mode);
    if (signed.plan !== this.planDigest(plans))
      throw new ConflictException(
        "Le catalogue a change depuis l apercu (stock, prix ou categories). Relancez l apercu.",
      );
    const results: any[] = [];
    for (const plan of plans) {
      const base = {
        name: plan.data.name || plan.product?.name || "",
        rows: plan.rows.map((r) => r.row),
        productId: plan.product?.id,
      };
      if (plan.errors.length || plan.action === "skipped") {
        results.push({
          ...base,
          status: plan.errors.length ? "failed" : "skipped",
          errors: plan.errors,
        });
        continue;
      }
      try {
        // Transfer before taking stock locks. A failed upload leaves the DB
        // untouched. Existing assets are never overwritten or deleted.
        try {
          if (plan.data.images)
            for (const image of plan.imageImports || [])
              await this.upload.uploadCatalogueUrl(
                image.source,
                image.publicId,
              );
        } catch {
          throw new BadRequestException(
            "Image externe inaccessible ou refusee par Cloudinary : aucune modification du produit.",
          );
        }
        const product = await this.prisma.$transaction(
          async (tx) => {
            if (plan.product) {
              // Orders write variant stock. Row locks plus a fresh fingerprint
              // prevent a confirmed spreadsheet overwriting a sale in progress.
              await tx.$queryRaw(
                Prisma.sql`SELECT id FROM products WHERE id = ${plan.product.id} FOR UPDATE`,
              );
              await tx.$queryRaw(
                Prisma.sql`SELECT id FROM variants WHERE "productId" = ${plan.product.id} ORDER BY id FOR UPDATE`,
              );
              const fresh = await tx.product.findUnique({
                where: { id: plan.product.id },
                include,
              });
              if (this.fingerprint(fresh) !== plan.before)
                throw new ConflictException(
                  "Produit modifie pendant l import. Relancez l apercu.",
                );
            }
            const data = { ...plan.data };
            if (plan.category) {
              let parentId: string | null = null;
              for (const step of plan.category) {
                const found = step.id
                  ? await tx.category.findUnique({ where: { id: step.id } })
                  : await tx.category.findUnique({
                      where: { slug: step.slug },
                    });
                if (
                  found &&
                  !step.id &&
                  (found.name !== step.name || found.parentId !== parentId)
                )
                  throw new ConflictException(
                    "Categorie concurrente : relancez l apercu.",
                  );
                const category =
                  found ||
                  (await tx.category.create({
                    data: {
                      slug: step.slug,
                      name: step.name,
                      name_ar: step.name_ar,
                      parentId,
                    },
                  }));
                parentId = category.id;
              }
              data.categoryId = parentId;
            }
            if (plan.tags)
              data.tags = {
                ...(plan.product ? { set: [] } : {}),
                connectOrCreate: plan.tags.map((t) => ({
                  where: { slug: t.slug },
                  create: t,
                })),
              };
            const product = plan.product
              ? await tx.product.update({
                  where: { id: plan.product.id },
                  data,
                })
              : await tx.product.create({ data });
            for (const op of plan.variants) {
              if (op.id)
                await tx.variant.update({
                  where: { id: op.id },
                  data: op.data,
                });
              else
                await tx.variant.create({
                  data: { ...op.data, productId: product.id },
                });
            }
            return product;
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
            maxWait: 10000,
            timeout: 20000,
          },
        );
        await this.products.invalidateProductCaches(
          plan.product?.slug,
          product.slug,
        );
        results.push({
          ...base,
          productId: product.id,
          status: plan.action,
          errors: [],
          warnings: plan.warnings,
        });
      } catch (error) {
        const message =
          error instanceof ConflictException ||
          error instanceof BadRequestException
            ? error.message
            : error.code === "P2002"
              ? "Identifiant, SKU, tag ou slug deja utilise. Relancez l apercu."
              : error.code === "P2034"
                ? "Modification concurrente. Relancez l apercu."
                : "Echec de la transaction : aucune modification de ce produit. Verifiez ses donnees puis reessayez.";
        results.push({ ...base, status: "failed", errors: [message] });
      }
    }
    return { summary: this.summary(results), products: results };
  }

  async export(mode: ImportMode): Promise<Buffer> {
    // No Redis stock snapshot: read product/variant values consistently from DB.
    const { products, categories } = await this.prisma.$transaction(
      async (tx) => ({
        products: await tx.product.findMany({
          where: { deletedAt: null },
          include,
          orderBy: { id: "asc" },
        }),
        categories: await tx.category.findMany(),
      }),
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: 30000,
      },
    );
    const rows: Values[] = [];
    for (const p of products) {
      const category = categories.find((c) => c.id === p.categoryId);
      for (const v of p.variants.length ? p.variants : [null]) {
        if (mode === "stock" && !v) continue;
        const row: any = {
          productId: p.id,
          slug: p.slug,
          variantId: v?.id,
          sku: v?.sku,
          basePrice: Number(p.basePrice),
          comparePrice:
            p.comparePrice == null ? undefined : Number(p.comparePrice),
          categoryId: category?.id,
          categoryPath: this.categoryPath(category, categories),
          categorySlug: category?.slug,
          categoryName_ar: category?.name_ar,
          tags: p.tags.map((t) => ({
            name: t.name,
            slug: t.slug,
            ...(t.name_ar ? { name_ar: t.name_ar } : {}),
          })),
        };
        for (const key of fields) row[key] = p[key] ?? undefined;
        row.comparePrice =
          p.comparePrice == null ? undefined : Number(p.comparePrice);
        row.basePrice = Number(p.basePrice);
        for (const [target, source] of Object.entries(variantFields))
          if (v)
            row[target] = ["stock", "price"].includes(source)
              ? Number(v[source])
              : (v[source] ?? undefined);
        rows.push(row);
      }
    }
    return Buffer.from(await makeWorkbook(mode, rows).xlsx.writeBuffer());
  }
}
