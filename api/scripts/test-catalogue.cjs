// Integration tests ONLY against the explicitly isolated PostgreSQL cluster.
// Never reads DATABASE_URL or the project's .env files.
require("reflect-metadata");
const assert = require("node:assert/strict");
const { Test } = require("@nestjs/testing");
const { ValidationPipe } = require("@nestjs/common");
const { ConfigService } = require("@nestjs/config");
const { PassportModule } = require("@nestjs/passport");
const { CACHE_MANAGER } = require("@nestjs/cache-manager");
const { PrismaClient } = require("@prisma/client");
const { JwtService } = require("@nestjs/jwt");
const { Workbook } = require("exceljs");
const {
  CatalogueController,
} = require("../dist/src/products/catalogue/catalogue.controller");
const {
  CatalogueService,
} = require("../dist/src/products/catalogue/catalogue.service");
const {
  ProductsController,
} = require("../dist/src/products/products.controller");
const { ProductsService } = require("../dist/src/products/products.service");
const { PrismaService } = require("../dist/src/common/prisma/prisma.service");
const { JwtStrategy } = require("../dist/src/auth/strategies/jwt.strategy");
const { UploadService } = require("../dist/src/upload/upload.service");
const {
  COLUMNS,
  makeWorkbook,
} = require("../dist/src/products/catalogue/catalogue-workbook");
const fs = require("node:fs");
const path = require("node:path");
const URL_TEST = "postgresql://vibio_test@127.0.0.1:55439/vibio_catalogue_test";
const SECRET = "vibio-isolated-catalogue-test-only";
const prisma = new PrismaClient({ datasources: { db: { url: URL_TEST } } });
const base = "http://127.0.0.1:3005/api/admin/catalogue";
const tests = [];
const transferredImages = [];
let token, admin;
async function check(name, run) {
  await run();
  tests.push({ name, pass: true });
  console.log("PASS", name);
}
async function xlsx(rows, mode = "catalogue") {
  return Buffer.from(await makeWorkbook(mode, rows).xlsx.writeBuffer());
}
async function upload(
  endpoint,
  buffer,
  mode = "catalogue",
  confirmation,
  auth = token,
) {
  const form = new FormData();
  form.append("file", new Blob([buffer]), "test.xlsx");
  form.append("mode", mode);
  if (confirmation) form.append("token", confirmation);
  const response = await fetch(`${base}/${endpoint}`, {
    method: "POST",
    body: form,
    headers: auth ? { Authorization: `Bearer ${auth}` } : {},
  });
  return { status: response.status, body: await response.json() };
}
async function preview(buffer, mode = "catalogue") {
  const result = await upload("preview", buffer, mode);
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return result.body;
}
async function apply(buffer, mode = "catalogue") {
  const p = await preview(buffer, mode);
  const r = await upload("import", buffer, mode, p.token);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
}
async function download(mode = "catalogue") {
  const r = await fetch(`${base}/export?mode=${mode}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(r.status, 200);
  return Buffer.from(await r.arrayBuffer());
}
async function main() {
  const module = await Test.createTestingModule({
    imports: [PassportModule],
    controllers: [CatalogueController, ProductsController],
    providers: [
      CatalogueService,
      ProductsService,
      JwtStrategy,
      { provide: PrismaService, useValue: prisma },
      {
        provide: CACHE_MANAGER,
        useValue: { del: async () => {}, get: async () => undefined },
      },
      {
        provide: ConfigService,
        useValue: {
          get: (key) =>
            ({
              JWT_SECRET: SECRET,
              CLOUDINARY_CLOUD_NAME: "catalogue-test",
              CLOUDINARY_API_KEY: "test-only",
              CLOUDINARY_API_SECRET: "test-only",
            })[key],
        },
      },
      {
        provide: UploadService,
        useValue: {
          uploadFile: async () => {
            throw new Error("External writes forbidden in tests");
          },
          uploadCatalogueUrl: async (url, publicId) => {
            if (url.includes("unavailable"))
              throw new Error("Simulated remote failure");
            transferredImages.push({ url, publicId });
          },
        },
      },
    ],
  }).compile();
  const app = module.createNestApplication();
  app.enableCors({ origin: 'http://localhost:3000', credentials: true });
  app.setGlobalPrefix("api");
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.listen(3005, "127.0.0.1");
  try {
    if (process.argv.includes("--reset"))
      await prisma.$executeRawUnsafe(
        "TRUNCATE TABLE users, products, categories, tags CASCADE",
      );
    // Refuse to reuse a nonempty database. Each run has a fresh isolated DB.
    assert.equal(
      await prisma.product.count(),
      0,
      "Expected a fresh test database",
    );
    admin = await prisma.user.create({
      data: {
        email: "admin@catalogue.example.test",
        name: "Catalogue Test Admin",
        role: "ADMIN",
      },
    });
    const customer = await prisma.user.create({
      data: { email: "customer@catalogue.example.test", role: "CUSTOMER" },
    });
    token = new JwtService().sign(
      { sub: admin.id },
      { secret: SECRET, expiresIn: "2h" },
    );
    const customerToken = new JwtService().sign(
      { sub: customer.id },
      { secret: SECRET, expiresIn: "1h" },
    );
    const initialRows = [
      {
        slug: "test-miel",
        name: "Miel test",
        name_ar: "عسل",
        description: "Description test",
        description_ar: "وصف",
        shortDesc: "Court",
        shortDesc_ar: "مختصر",
        categoryPath: "Test epicerie > Miels",
        images: [
          "https://res.cloudinary.com/example/image/upload/test.jpg",
          "/about/interieur.png",
        ],
        tags: [{ name: "Test bio", slug: "test-bio", name_ar: "عضوي" }],
        sku: "TEST-MIEL-250",
        variantName: "Poids",
        variantName_ar: "وزن",
        variantValue: "250g",
        variantValue_ar: "٢٥٠غ",
        price: 89,
        stock: 12,
        comparePrice: 120,
        isActive: false,
        isFeatured: true,
        weight: 250,
        metaTitle: "SEO test",
        metaTitle_ar: "عنوان",
        metaDesc: "SEO description",
        metaDesc_ar: "وصف البحث",
      },
      {
        slug: "test-miel",
        name: "Miel test",
        description: "Description test",
        sku: "TEST-MIEL-500",
        variantName: "Poids",
        variantValue: "500g",
        price: 149,
        stock: 7,
      },
    ];
    const initial = await xlsx(initialRows);
    await check(
      "Admin authentication and role protect preview/export/import/templates",
      async () => {
        assert.equal(
          (await upload("preview", initial, "catalogue", undefined, null))
            .status,
          401,
        );
        const denied = await upload(
          "preview",
          initial,
          "catalogue",
          undefined,
          customerToken,
        );
        assert.equal(denied.status, 403, JSON.stringify(denied.body));
        for (const endpoint of ["export", "template"])
          assert.equal((await fetch(`${base}/${endpoint}`)).status, 401);
        assert.equal(
          (await upload("import", initial, "catalogue")).status,
          400,
        );
      },
    );
    await check(
      "Preview performs no writes and shows one product / two variants",
      async () => {
        const p = await preview(initial);
        assert.equal(p.summary.created, 1);
        assert.equal(p.summary.failed, 0);
        assert.equal(p.products[0].changes.variants.length, 2);
        assert.equal(await prisma.product.count(), 0);
        assert.equal(await prisma.category.count(), 0);
      },
    );
    await check(
      "Full import creates hierarchy, tags, translations, images and both variants",
      async () => {
        const r = await apply(initial);
        assert.equal(r.summary.created, 1, JSON.stringify(r));
        const p = await prisma.product.findUnique({
          where: { slug: "test-miel" },
          include: {
            variants: true,
            category: { include: { parent: true } },
            tags: true,
          },
        });
        assert.equal(p.variants.length, 2);
        assert.equal(Number(p.basePrice), 89);
        assert.equal(p.category.parent.name, "Test epicerie");
        assert.equal(p.name_ar, "عسل");
        assert.equal(p.tags[0].name_ar, "عضوي");
        assert.deepEqual(p.images, initialRows[0].images);
      },
    );
    await check(
      "Same workbook reimport is idempotent and creates no duplicates",
      async () => {
        const r = await apply(initial);
        assert.equal(r.summary.skipped, 1, JSON.stringify(r));
        assert.equal(await prisma.variant.count(), 2);
        assert.equal(await prisma.category.count(), 2);
      },
    );
    const before = await prisma.product.findUnique({
      where: { slug: "test-miel" },
      include: { variants: true },
    });
    const variant = before.variants.find((v) => v.sku === "TEST-MIEL-250");
    const order = await prisma.order.create({
      data: {
        orderNumber: "CATALOGUE-TEST-ORDER",
        userId: customer.id,
        shippingAddress: {},
        subtotal: 89,
        shippingCost: 0,
        total: 89,
        items: {
          create: {
            productId: before.id,
            variantId: variant.id,
            name: before.name,
            price: 89,
            quantity: 1,
          },
        },
      },
    });
    let exported;
    await check(
      "Export includes inactive products, actual DB stock, IDs, all variants and fields",
      async () => {
        exported = await download();
        const book = new Workbook();
        await book.xlsx.load(exported);
        const sheet = book.getWorksheet("Catalogue");
        assert.equal(sheet.rowCount, 3);
        const keys = Object.keys(COLUMNS);
        assert.equal(sheet.getRow(1).cellCount, keys.length);
        const index = keys.indexOf("variantId") + 1;
        const row = [sheet.getRow(2), sheet.getRow(3)].find(
          (r) => r.getCell(index).text === variant.id,
        );
        assert.equal(row.getCell(keys.indexOf("stock") + 1).value, 12);
        row.getCell(keys.indexOf("stock") + 1).value = 0;
        row.getCell(keys.indexOf("price") + 1).value = 99.5;
        exported = Buffer.from(await book.xlsx.writeBuffer());
      },
    );
    await check(
      "Export → edit → reimport updates current stock/prices and preserves IDs/order links",
      async () => {
        const r = await apply(exported);
        assert.equal(r.summary.updated, 1, JSON.stringify(r));
        const v = await prisma.variant.findUnique({
          where: { id: variant.id },
        });
        assert.equal(v.stock, 0);
        assert.equal(Number(v.price), 99.5);
        assert.equal(
          Number(
            (await prisma.product.findUnique({ where: { id: before.id } }))
              .basePrice,
          ),
          99.5,
        );
        assert.equal(
          (await prisma.orderItem.findFirst({ where: { orderId: order.id } }))
            .variantId,
          variant.id,
        );
        assert.equal((await preview(await download())).summary.skipped, 1);
      },
    );
    await check(
      "Stock mode ignores even invalid metadata/images and preserves unmentioned variants",
      async () => {
        const input = await xlsx([
          {
            variantId: variant.id,
            sku: variant.sku,
            stock: 25,
            price: 79,
            name: "DO NOT APPLY",
            description: "DO NOT APPLY",
            images: ["javascript:bad"],
            categoryPath: "DO NOT CREATE",
          },
        ]);
        const r = await apply(input, "stock");
        assert.equal(r.summary.updated, 1, JSON.stringify(r));
        const p = await prisma.product.findUnique({
          where: { id: before.id },
          include: { variants: true },
        });
        assert.equal(p.name, before.name);
        assert.deepEqual(p.images, before.images);
        assert.equal(p.categoryId, before.categoryId);
        assert.equal(p.variants.length, 2);
        assert.equal(p.variants.find((v) => v.id !== variant.id).stock, 7);
      },
    );
    await check(
      "Blank cells preserve metadata, SKU, stock and images",
      async () => {
        const r = await apply(
          await xlsx([
            {
              productId: before.id,
              variantId: variant.id,
              name: "",
              images: undefined,
              stock: undefined,
            },
          ]),
        );
        assert.equal(r.summary.skipped, 1, JSON.stringify(r));
        assert.equal(
          (await prisma.variant.findUnique({ where: { id: variant.id } }))
            .stock,
          25,
        );
      },
    );
    await check(
      "Duplicate SKU and duplicate target through different IDs reject the whole product",
      async () => {
        const p = await preview(
          await xlsx([
            { sku: variant.sku, stock: 1 },
            { variantId: variant.id, stock: 2 },
          ]),
        );
        assert.equal(p.summary.failed, 1);
        const r = await apply(
          await xlsx([
            { sku: variant.sku, stock: 1 },
            { sku: variant.sku, stock: 2 },
          ]),
        );
        assert.equal(r.summary.failed, 1);
        assert.equal(
          (await prisma.variant.findUnique({ where: { id: variant.id } }))
            .stock,
          25,
        );
      },
    );
    await check(
      "Validation detects negative/fractional stock, malformed images, formulas and unknown columns",
      async () => {
        for (const bad of [
          { sku: variant.sku, stock: -1 },
          { sku: variant.sku, stock: 1.5 },
          { sku: variant.sku, images: ["javascript:bad"] },
        ])
          assert.equal((await preview(await xlsx([bad]))).summary.failed, 1);
        const b = makeWorkbook("stock", [{ sku: variant.sku, stock: 2 }]);
        b.getWorksheet("Stock").getCell("E2").value = {
          formula: "1+1",
          result: 2,
        };
        assert.equal(
          (await preview(Buffer.from(await b.xlsx.writeBuffer()), "stock"))
            .summary.failed,
          1,
        );
        b.getWorksheet("Stock").getCell("A1").value = "TYPO";
        assert.equal(
          (
            await upload(
              "preview",
              Buffer.from(await b.xlsx.writeBuffer()),
              "stock",
            )
          ).status,
          400,
        );
        assert.equal(
          (await upload("preview", Buffer.from("not an xlsx"))).status,
          400,
        );
      },
    );
    await check(
      "No missing variants are created in stock mode; unknown/deleted IDs are errors",
      async () => {
        assert.equal(
          (
            await preview(
              await xlsx([{ sku: "MISSING", stock: 10 }], "stock"),
              "stock",
            )
          ).summary.failed,
          1,
        );
        assert.equal(
          (
            await preview(
              await xlsx([
                { productId: "unknown", sku: variant.sku, stock: 1 },
              ]),
            )
          ).summary.failed,
          1,
        );
      },
    );
    await check(
      "Changed file, user, mode and tampered/expired confirmations cannot apply",
      async () => {
        const b = await xlsx([{ sku: variant.sku, stock: 44 }], "stock"),
          p = await preview(b, "stock");
        assert.equal(
          (
            await upload(
              "import",
              await xlsx([{ sku: variant.sku, stock: 45 }], "stock"),
              "stock",
              p.token,
            )
          ).status,
          400,
        );
        assert.equal(
          (await upload("import", b, "catalogue", p.token)).status,
          400,
        );
        assert.equal(
          (await upload("import", b, "stock", p.token + "x")).status,
          400,
        );
        const other = await prisma.user.create({
          data: { email: "other-admin@catalogue.example.test", role: "ADMIN" },
        });
        const otherToken = new JwtService().sign(
          { sub: other.id },
          { secret: SECRET, expiresIn: "1h" },
        );
        assert.equal(
          (await upload("import", b, "stock", p.token, otherToken)).status,
          400,
        );
        const payload = JSON.parse(
          Buffer.from(p.token.split(".")[0], "base64url").toString(),
        );
        payload.exp = Date.now() - 1;
        const encoded = Buffer.from(JSON.stringify(payload)).toString(
          "base64url",
        );
        const expired =
          encoded +
          "." +
          require("node:crypto")
            .createHmac("sha256", SECRET)
            .update("vibio-catalogue:" + encoded)
            .digest("base64url");
        assert.equal((await upload("import", b, "stock", expired)).status, 400);
      },
    );
    await check(
      "Stock change after preview rejects confirmation without overwriting a sale",
      async () => {
        const b = await xlsx([{ sku: variant.sku, stock: 44 }], "stock"),
          p = await preview(b, "stock");
        await prisma.variant.update({
          where: { id: variant.id },
          data: { stock: 24 },
        });
        assert.equal((await upload("import", b, "stock", p.token)).status, 409);
        assert.equal(
          (await prisma.variant.findUnique({ where: { id: variant.id } }))
            .stock,
          24,
        );
      },
    );
    await check(
      "Valid and invalid products produce independent created/failed results",
      async () => {
        const r = await apply(
          await xlsx([
            {
              slug: "test-valid",
              name: "Valid",
              description: "Valid",
              sku: "TEST-VALID",
              price: 20,
            },
            {
              slug: "test-invalid",
              name: "Invalid",
              sku: "TEST-INVALID",
              price: 20,
            },
          ]),
        );
        assert.equal(r.summary.created, 1);
        assert.equal(r.summary.failed, 1);
        assert.equal(
          await prisma.product.count({ where: { slug: "test-invalid" } }),
          0,
        );
      },
    );
    await check(
      "Soft-deleted products cannot be recreated by their SKU",
      async () => {
        const p = await prisma.product.create({
          data: {
            slug: "test-deleted",
            name: "Deleted",
            description: "Deleted",
            basePrice: 10,
            deletedAt: new Date(),
            variants: {
              create: {
                sku: "TEST-DELETED",
                name: "Format",
                value: "Standard",
                price: 10,
              },
            },
          },
        });
        assert.equal(
          (await preview(await xlsx([{ sku: "TEST-DELETED", stock: 2 }])))
            .summary.failed,
          1,
        );
        assert.ok(
          (await prisma.product.findUnique({ where: { id: p.id } })).deletedAt,
        );
      },
    );
    await check(
      "External image transfer is deferred until confirmation and idempotent (Cloudinary mocked)",
      async () => {
        const b = await xlsx([
          {
            slug: "test-external",
            name: "External",
            description: "External",
            sku: "TEST-EXTERNAL",
            price: 10,
            images: ["https://assets.example.test/photo.jpg"],
          },
        ]);
        await preview(b);
        assert.equal(transferredImages.length, 0);
        const r = await apply(b);
        assert.equal(r.summary.created, 1, JSON.stringify(r));
        assert.equal(transferredImages.length, 1);
        assert.match(
          (
            await prisma.product.findUnique({
              where: { slug: "test-external" },
            })
          ).images[0],
          /^https:\/\/res.cloudinary.com\/catalogue-test\/image\/upload\/vibio\/catalogue\//,
        );
        assert.equal((await apply(b)).summary.skipped, 1);
        assert.equal(transferredImages.length, 1);
        const bad = await apply(
          await xlsx([
            {
              slug: "test-image-failed",
              name: "Bad image",
              description: "Test",
              categoryPath: "No orphan image category",
              sku: "TEST-IMAGE-FAILED",
              price: 10,
              images: ["https://assets.example.test/unavailable.jpg"],
            },
          ]),
        );
        assert.equal(bad.summary.failed, 1);
        assert.equal(
          await prisma.product.count({ where: { slug: "test-image-failed" } }),
          0,
        );
        assert.equal(
          await prisma.category.count({
            where: { name: "No orphan image category" },
          }),
          0,
        );
      },
    );
    await check(
      "A failed product transaction rolls back its new category and preserves existing catalogue",
      async () => {
        const r = await apply(
          await xlsx([
            {
              slug: "test-rollback",
              name: "Rollback",
              description: "Test",
              categoryPath: "No orphan category",
              sku: "TEST-ROLLBACK",
              price: 10,
              tags: [{ name: "Test bio", slug: "conflicting-name-slug" }],
            },
          ]),
        );
        assert.equal(r.summary.failed, 1);
        assert.equal(
          await prisma.product.count({ where: { slug: "test-rollback" } }),
          0,
        );
        assert.equal(
          await prisma.category.count({
            where: { name: "No orphan category" },
          }),
          0,
        );
      },
    );
    await check(
      "A stock write between confirmation validation and commit is not overwritten",
      async () => {
        const b = await xlsx([{ sku: variant.sku, stock: 500 }], "stock");
        const p = await preview(b, "stock");
        const transaction = prisma.$transaction.bind(prisma);
        let raced = false;
        prisma.$transaction = async (...args) => {
          if (!raced && args[1]?.isolationLevel === "Serializable") {
            raced = true;
            await prisma.variant.update({
              where: { id: variant.id },
              data: { stock: 23 },
            });
          }
          return transaction(...args);
        };
        try {
          const r = await upload("import", b, "stock", p.token);
          assert.equal(r.status, 201);
          assert.equal(r.body.summary.failed, 1, JSON.stringify(r.body));
          assert.equal(
            (await prisma.variant.findUnique({ where: { id: variant.id } }))
              .stock,
            23,
          );
        } finally {
          prisma.$transaction = transaction;
        }
      },
    );
    await check('Name-derived slug collisions cannot silently merge products; explicit SKU matching keeps the existing URL', async () => {
      await apply(await xlsx([{ slug: 'collision-name', name: 'Collision Name', description: 'Other product', sku: 'COLLISION-1', price: 10 }]));
      const blocked = await preview(await xlsx([{ name: 'Collision Name', description: 'Do not overwrite', sku: 'COLLISION-NEW', price: 11 }]));
      assert.equal(blocked.summary.failed, 1);
      const renamed = await apply(await xlsx([{ sku: variant.sku, name: 'Collision Name' }]));
      assert.equal(renamed.summary.updated, 1, JSON.stringify(renamed));
      assert.equal((await prisma.product.findUnique({ where: { id: before.id } })).slug, 'test-miel');
      assert.equal((await prisma.product.findUnique({ where: { slug: 'collision-name' } })).description, 'Other product');
      assert.equal(await prisma.variant.count({ where: { sku: 'COLLISION-NEW' } }), 0);
    });
    await check(
      "Both real templates contain instructions/examples and a blank data sheet",
      async () => {
        for (const mode of ["catalogue", "stock"]) {
          const r = await fetch(`${base}/template?mode=${mode}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          assert.equal(r.status, 200);
          const b = new Workbook();
          await b.xlsx.load(Buffer.from(await r.arrayBuffer()));
          assert.ok(b.getWorksheet("Instructions"));
          assert.ok(b.getWorksheet("Exemples"));
          assert.equal(
            b.getWorksheet(mode === "stock" ? "Stock" : "Catalogue").rowCount,
            1,
          );
        }
      },
    );
    fs.mkdirSync(path.resolve(__dirname, "../../performance/results"), {
      recursive: true,
    });
    fs.writeFileSync(
      path.resolve(
        __dirname,
        "../../performance/results/catalogue-integration.json",
      ),
      JSON.stringify(
        {
          isolatedDatabase: "127.0.0.1:55439/vibio_catalogue_test",
          tests,
          passed: tests.length,
        },
        null,
        2,
      ),
    );
    console.log(
      `${tests.length} integration checks passed; production database never connected.`,
    );
    if (process.argv.includes("--serve")) {
      fs.writeFileSync(
        path.join(process.env.TEMP, "vibio-catalogue-test-session.json"),
        JSON.stringify({
          token,
          user: {
            id: admin.id,
            name: admin.name,
            email: admin.email,
            role: admin.role,
          },
        }),
      );
      console.log("Isolated API retained on port 3005 for browser testing.");
      return;
    }
  } finally {
    if (!process.argv.includes("--serve") || tests.length < 15) {
      await app.close();
      await prisma.$disconnect();
    }
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
