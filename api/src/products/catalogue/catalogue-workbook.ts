import { BadRequestException } from "@nestjs/common";
import { Workbook } from "exceljs";
import { inflateRawSync } from "zlib";

export type ImportMode = "catalogue" | "stock";
export const MAX_ROWS = 10000;
export const MAX_BYTES = 10 * 1024 * 1024;
// Stable, documented headers shared by exports, templates and imports.
export const COLUMNS = {
  productId: "Product ID",
  slug: "Product Slug",
  variantId: "Variant ID",
  sku: "SKU",
  name: "Nom",
  name_ar: "Nom AR",
  description: "Description",
  description_ar: "Description AR",
  shortDesc: "Description courte",
  shortDesc_ar: "Description courte AR",
  categoryId: "Category ID",
  categoryPath: "Categorie (chemin)",
  categorySlug: "Category Slug",
  categoryName_ar: "Categorie AR",
  images: "Images (URLs JSON)",
  tags: "Tags (JSON)",
  basePrice: "Prix produit (MAD)",
  comparePrice: "Prix compare (MAD)",
  variantName: "Attribut",
  variantName_ar: "Attribut AR",
  variantValue: "Valeur",
  variantValue_ar: "Valeur AR",
  price: "Prix variante (MAD)",
  stock: "Stock",
  weight: "Poids (g)",
  isActive: "Actif",
  isFeatured: "Mis en avant",
  metaTitle: "Titre SEO",
  metaTitle_ar: "Titre SEO AR",
  metaDesc: "Description SEO",
  metaDesc_ar: "Description SEO AR",
} as const;
export type Key = keyof typeof COLUMNS;
export type Values = Partial<
  Record<
    Key,
    | string
    | number
    | boolean
    | string[]
    | { name: string; slug: string; name_ar?: string }[]
  >
>;
export interface InputRow {
  row: number;
  values: Values;
  errors: string[];
}
export const STOCK_KEYS: Key[] = [
  "productId",
  "variantId",
  "sku",
  "price",
  "stock",
  "comparePrice",
];
const numeric = new Set<Key>([
  "basePrice",
  "comparePrice",
  "price",
  "stock",
  "weight",
]);
export const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

function validateZip(buffer: Buffer) {
  // Bound actual decompressed data before the workbook parser sees it (including
  // forged central-directory sizes). Never extract uploaded archives to disk.
  let end = -1;
  for (
    let i = buffer.length - 22;
    i >= Math.max(0, buffer.length - 65557);
    i--
  ) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0 || buffer.readUInt16LE(end + 4) || buffer.readUInt16LE(end + 6))
    throw new Error();
  const entries = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16),
    total = 0;
  if (!entries || entries > 2000) throw new Error();
  const names = new Set<string>();
  for (let i = 0; i < entries; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error();
    const flags = buffer.readUInt16LE(offset + 8),
      method = buffer.readUInt16LE(offset + 10);
    const compressed = buffer.readUInt32LE(offset + 20),
      size = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28),
      extra = buffer.readUInt16LE(offset + 30),
      comment = buffer.readUInt16LE(offset + 32);
    const name = buffer
      .subarray(offset + 46, offset + 46 + nameLength)
      .toString("utf8");
    if (
      flags & 1 ||
      ![0, 8].includes(method) ||
      /vbaProject|externalLinks/i.test(name) ||
      names.has(name)
    )
      throw new Error();
    names.add(name);
    const local = buffer.readUInt32LE(offset + 42);
    if (buffer.readUInt32LE(local) !== 0x04034b50) throw new Error();
    const start =
      local +
      30 +
      buffer.readUInt16LE(local + 26) +
      buffer.readUInt16LE(local + 28);
    if (
      start + compressed > offset &&
      start + compressed > buffer.readUInt32LE(end + 16)
    )
      throw new Error();
    if (size > 80 * 1024 * 1024 - total) throw new Error();
    const data = buffer.subarray(start, start + compressed);
    const actual =
      method === 8
        ? inflateRawSync(data, {
            maxOutputLength: Math.max(1, 80 * 1024 * 1024 - total),
          }).length
        : data.length;
    if (actual !== size) throw new Error();
    total += actual;
    offset += 46 + nameLength + extra + comment;
  }
  if (!names.has("xl/workbook.xml") || !names.has("[Content_Types].xml"))
    throw new Error();
}

export function imageUrls(input: string): string[] {
  const urls = input.startsWith("[")
    ? JSON.parse(input)
    : input.split("|").map((s) => s.trim());
  if (
    !Array.isArray(urls) ||
    !urls.length ||
    urls.length > 30 ||
    urls.some((url) => {
      if (typeof url !== "string") return true;
      // Existing uploads are URL references (Cloudinary or local public assets).
      // No remote fetch: avoids SSRF and unnecessary re-uploads on reimport.
      if (/^\/(?!\/)/.test(url))
        return /[\x00-\x1f\\]/.test(url) || url.includes("..");
      try {
        const u = new URL(url);
        return (
          !["https:", "http:"].includes(u.protocol) ||
          !!u.username ||
          !!u.password
        );
      } catch {
        return true;
      }
    })
  )
    throw new Error(
      "Images : utilisez des URLs http(s) ou des chemins publics /..., en JSON ou separes par |.",
    );
  return [...new Set(urls)];
}

export async function parseWorkbook(
  buffer: Buffer,
  mode: ImportMode,
): Promise<InputRow[]> {
  if (!buffer?.length || buffer.length > MAX_BYTES)
    throw new BadRequestException(
      "Fichier vide ou trop volumineux (10 Mo maximum).",
    );
  const workbook = new Workbook();
  try {
    validateZip(buffer);
    await workbook.xlsx.load(buffer as any);
  } catch {
    throw new BadRequestException(
      "Fichier .xlsx invalide, chiffre ou trop volumineux apres decompression.",
    );
  }
  const sheet =
    mode === "stock"
      ? workbook.getWorksheet("Stock") || workbook.getWorksheet("Catalogue")
      : workbook.getWorksheet("Catalogue");
  if (!sheet)
    throw new BadRequestException(
      `Onglet ${mode === "stock" ? "Stock ou Catalogue" : "Catalogue"} introuvable. Utilisez le modele VIBIO.`,
    );
  if (sheet.rowCount > MAX_ROWS + 1 || sheet.columnCount > 100)
    throw new BadRequestException(
      "Maximum 10 000 lignes et 100 colonnes par fichier.",
    );
  const headers = new Map<number, Key>(),
    used = new Set<string>();
  sheet.getRow(1).eachCell((cell, col) => {
    const text = cell.text.trim();
    const key = (Object.keys(COLUMNS) as Key[]).find(
      (k) => COLUMNS[k] === text,
    );
    if (!key || used.has(text))
      throw new BadRequestException(`Colonne inconnue ou repetee : ${text}`);
    used.add(text);
    headers.set(col, key);
  });
  if (
    ![...headers.values()].some((k) =>
      ["sku", "variantId", "productId", "slug"].includes(k),
    )
  )
    throw new BadRequestException(
      "Ajoutez une colonne SKU ou identifiant du modele.",
    );
  const rows: InputRow[] = [];
  for (let number = 2; number <= sheet.rowCount; number++) {
    const row = sheet.getRow(number),
      result: InputRow = { row: number, values: {}, errors: [] };
    if (!row.hasValues) continue;
    for (const [col, key] of headers) {
      if (mode === "stock" && !STOCK_KEYS.includes(key)) continue;
      const cell = row.getCell(col);
      if (
        cell.value == null ||
        (typeof cell.value === "string" && cell.value.trim() === "")
      )
        continue;
      try {
        if (
          cell.isMerged ||
          cell.type === 6 ||
          cell.type === 10 ||
          cell.value instanceof Date ||
          (typeof cell.value === "object" &&
            ("formula" in cell.value ||
              "sharedFormula" in cell.value ||
              "error" in cell.value))
        )
          throw new Error(
            "Formules, dates, erreurs et cellules fusionnees non acceptees. Collez des valeurs.",
          );
        const value = cell.text.trim();
        if (numeric.has(key)) {
          const clean = value.replace(/[\s\u00a0]/g, "").replace(",", ".");
          if (!/^\d+(\.\d+)?$/.test(clean))
            throw new Error("Nombre positif attendu (sans devise).");
          const n = Number(clean);
          if (
            !Number.isFinite(n) ||
            n < 0 ||
            (key === "stock" && (!Number.isInteger(n) || n > 2147483647)) ||
            (["price", "basePrice"].includes(key) && n <= 0) ||
            (key !== "weight" &&
              key !== "stock" &&
              (n > 99999999.99 || !/^\d+(\.\d{1,2})?$/.test(clean)))
          )
            throw new Error(
              "Valeur hors limites : stock entier positif, prix a deux decimales maximum.",
            );
          result.values[key] = n;
        } else if (["isActive", "isFeatured"].includes(key)) {
          if (!/^(true|false|oui|non|1|0)$/i.test(value))
            throw new Error("Utilisez oui/non ou true/false.");
          result.values[key] = /^(true|oui|1)$/i.test(value);
        } else if (key === "images") result.values.images = imageUrls(value);
        else if (key === "tags") {
          const tags = value.startsWith("[")
            ? JSON.parse(value)
            : value
                .split("|")
                .map((name) => ({
                  name: name.trim(),
                  slug: slugify(name.trim()),
                }));
          if (!Array.isArray(tags) || !tags.length || tags.length > 50)
            throw new Error("Liste de tags JSON ou separes par | attendue.");
          const normalized = tags.map((t) =>
            typeof t === "string" ? { name: t, slug: slugify(t) } : t,
          );
          if (
            normalized.some(
              (t) =>
                !t ||
                typeof t.name !== "string" ||
                typeof t.slug !== "string" ||
                !t.name.trim() ||
                !t.slug.trim() ||
                (t.name_ar != null && typeof t.name_ar !== "string"),
            ) ||
            new Set(normalized.map((t) => t.slug)).size !== normalized.length
          )
            throw new Error("Tags invalides ou repetes.");
          result.values.tags = normalized.map((t) => ({
            name: t.name.trim(),
            slug: t.slug.trim(),
            ...(t.name_ar ? { name_ar: t.name_ar } : {}),
          }));
        } else {
          if (key === "sku" && typeof cell.value === "number")
            throw new Error(
              "SKU : formatez la cellule en texte pour conserver les zeros.",
            );
          if (value.length > 32767) throw new Error("Texte trop long.");
          result.values[key] = value;
        }
      } catch (error) {
        result.errors.push(
          `${COLUMNS[key]} : ${error instanceof Error ? error.message : "Valeur invalide."}`,
        );
      }
    }
    if (Object.keys(result.values).length || result.errors.length)
      rows.push(result);
  }
  if (!rows.length)
    throw new BadRequestException(
      "Aucune ligne a importer. Les onglets Instructions et Exemples ne sont jamais importes.",
    );
  return rows;
}

export function makeWorkbook(
  mode: ImportMode,
  rows: Values[] = [],
  examples = false,
) {
  const book = new Workbook();
  book.creator = "VIBIO";
  const keys = mode === "stock" ? STOCK_KEYS : (Object.keys(COLUMNS) as Key[]);
  const addDataSheet = (name: string, data: Values[]) => {
    const sheet = book.addWorksheet(name, {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    sheet.columns = keys.map((key) => ({
      header: COLUMNS[key],
      key,
      width: ["description", "images", "tags"].includes(key) ? 45 : 24,
    }));
    for (const values of data) {
      const record: any = {};
      for (const key of keys) {
        const value = values[key];
        record[key] = Array.isArray(value)
          ? value.length
            ? JSON.stringify(value)
            : null
          : (value ?? null);
      }
      sheet.addRow(record);
    }
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1F4D33" },
    };
    sheet.getRow(1).height = 32;
    sheet.autoFilter = {
      from: "A1",
      to: { row: Math.max(1, sheet.rowCount), column: keys.length },
    };
    keys.forEach((key, i) => {
      sheet.getColumn(i + 1).numFmt = numeric.has(key)
        ? key === "stock"
          ? "0"
          : "0.00"
        : "@";
    });
    return sheet;
  };
  addDataSheet(mode === "stock" ? "Stock" : "Catalogue", rows);
  const guide = book.addWorksheet("Instructions");
  guide.columns = [{ width: 32 }, { width: 110 }];
  [
    [
      "VIBIO — Import / Export",
      "Une ligne par variante. Gardez les en-tetes et identifiants du modele.",
    ],
    [
      "Mode catalogue",
      "Cree ou met a jour les produits et variantes. Aucun produit/variante absent du fichier ne sera supprime.",
    ],
    [
      "Mode stock",
      "Met a jour uniquement Stock, Prix variante et Prix compare sur des variantes existantes. Aucune creation.",
    ],
    [
      "Cellules vides",
      "Sur un produit existant : aucune modification. 0 remet le stock a zero. Aucun effacement implicite.",
    ],
    [
      "Identification",
      "Conservez Product ID et Variant ID apres export. Sinon utilisez le SKU exact (sensible a la casse). Product Slug identifie le produit.",
    ],
    [
      "Nouveau produit",
      "Nom, Description, SKU et prix sont requis. Product Slug est conseille, sinon genere depuis Nom. Attribut/Valeur : Format/Standard par defaut. Stock : 0 par defaut.",
    ],
    [
      "Plusieurs variantes",
      "Repetez Product Slug et les informations produit identiques. Un SKU different par ligne. Pas de SKU/Variant ID repete.",
    ],
    [
      "Prix produit",
      "Calcule depuis le prix minimum des variantes lorsque leurs prix changent. Pour changer un prix de vente, modifiez Prix variante.",
    ],
    [
      "Categorie",
      "Une categorie par produit, selon le modele actuel. Chemin : Epicerie > Miels. Les categories manquantes sont creees. Les Category ID/Slug exportes sont conserves.",
    ],
    [
      "Images",
      'JSON ["https://.../image.jpg"] ou URLs separees par |. URLs Cloudinary et autres hotes deja autorises conservees. Autres images copiees vers Cloudinary a la confirmation (configuration requise). Liste remplie = nouvelle liste, vide = conserver.',
    ],
    [
      "Tags",
      'JSON [{"name":"Bio","slug":"bio","name_ar":"عضوي"}] ou Bio|Naturel. Liste remplie remplace les liens, vide conserve.',
    ],
    [
      "Attributs",
      "Le modele existant supporte Attribut + Valeur par variante, et leurs traductions AR. Pas de champs arbitraires.",
    ],
    [
      "Export et reimport",
      "Exportez, modifiez Stock/Prix variante, chargez le meme fichier, verifiez l apercu et confirmez. Les identifiants evitent les doublons.",
    ],
    [
      "Validation",
      "Aucune ecriture pendant l apercu. Les produits avec erreurs sont ignores en entier. Les autres sont importes apres confirmation.",
    ],
    [
      "Concurrence",
      "Apercu valable 15 minutes. Si les donnees changent entre apercu et confirmation, recommencez. Chaque produit est importe dans une transaction.",
    ],
    [
      "Limites",
      "10 Mo et 10 000 lignes par import. Pas de formules, cellules fusionnees ou macros. Les SKU doivent etre des cellules texte.",
    ],
    [
      "Exemples",
      "Les lignes du feuillet Exemples ne sont PAS importees. Copiez/adaptez les exemples dans Catalogue ou Stock.",
    ],
    [
      "Champs facultatifs",
      "Traductions AR, descriptions courtes, SEO, poids, Actif et Mis en avant correspondent aux champs existants du produit.",
    ],
  ].forEach((row) => guide.addRow(row));
  guide.eachRow((row) => {
    row.alignment = { vertical: "top", wrapText: true };
    row.height = 45;
  });
  guide.getRow(1).font = { bold: true, color: { argb: "FF1F4D33" } };
  if (examples)
    addDataSheet(
      "Exemples",
      mode === "stock"
        ? [
            {
              sku: "REMPLACER-PAR-SKU-EXISTANT",
              stock: 25,
              price: 89,
              comparePrice: 99,
            },
          ]
        : [
            {
              slug: "exemple-miel",
              name: "EXEMPLE — Miel naturel",
              description: "Remplacez cet exemple par votre description.",
              categoryPath: "Epicerie > Miels",
              sku: "EXEMPLE-MIEL-250",
              variantName: "Poids",
              variantValue: "250g",
              price: 89,
              stock: 20,
              isActive: false,
              images: ["https://example.com/remplacer-image.jpg"],
            },
            {
              slug: "exemple-miel",
              name: "EXEMPLE — Miel naturel",
              description: "Remplacez cet exemple par votre description.",
              categoryPath: "Epicerie > Miels",
              sku: "EXEMPLE-MIEL-500",
              variantName: "Poids",
              variantValue: "500g",
              price: 149,
              stock: 10,
              isActive: false,
            },
          ],
    );
  return book;
}
