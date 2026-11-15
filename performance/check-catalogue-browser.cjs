// Browser-only test session; every API call is intercepted and routed to the
// isolated test API (3005). No production catalogue writes or cloud uploads.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require(
  path.join(
    process.env.TEMP,
    "vibio-performance-tools/node_modules/playwright",
  ),
);
const { encode } = require("../web/node_modules/next-auth/jwt");
const { parse } = require("../api/node_modules/dotenv");
const { Workbook } = require("../api/node_modules/exceljs");
const {
  makeWorkbook,
} = require("../api/dist/src/products/catalogue/catalogue-workbook");
const isolated = JSON.parse(
  fs.readFileSync(
    path.join(process.env.TEMP, "vibio-catalogue-test-session.json"),
    "utf8",
  ),
);
const out = path.join(process.env.TEMP, "vibio-catalogue-ui");
const results = { checks: [], errors: [], isolatedApi: "127.0.0.1:3005" };
const check = (name, pass) => {
  assert.ok(pass, name);
  results.checks.push({ name, pass: true });
  console.log("PASS", name);
};

async function run() {
  fs.mkdirSync(out, { recursive: true });
  const env = parse(fs.readFileSync(path.resolve("web/.env.local")));
  assert.ok(
    env.NEXTAUTH_SECRET,
    "Local frontend session secret must be configured",
  );
  const cookie = await encode({
    secret: env.NEXTAUTH_SECRET,
    token: {
      sub: isolated.user.id,
      id: isolated.user.id,
      role: "ADMIN",
      name: isolated.user.name,
      email: isolated.user.email,
    },
    maxAge: 3600,
  });
  const browser = await chromium.launch({
    executablePath:
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    headless: true,
  });
  let currentPage;
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      acceptDownloads: true,
    });
    await context.addCookies([
      {
        name: "next-auth.session-token",
        value: cookie,
        url: "http://localhost:3000",
      },
    ]);
    await context.route("**/api/**", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (req.method() === "OPTIONS")
        return route.fulfill({
          status: 204,
          headers: {
            "access-control-allow-origin": "http://localhost:3000",
            "access-control-allow-credentials": "true",
            "access-control-allow-methods": "GET, POST, OPTIONS",
            "access-control-allow-headers":
              "authorization, content-type, accept-language, x-session-id",
          },
        });
      if (url.pathname === "/api/auth/session")
        return route.fulfill({
          json: {
            user: isolated.user,
            expires: new Date(Date.now() + 3600000).toISOString(),
            accessToken: isolated.token,
            accessTokenExpires: Date.now() + 3600000,
          },
        });
      if (url.pathname.startsWith("/api/admin/catalogue/")) {
        assert.equal(
          await req.headerValue("authorization"),
          `Bearer ${isolated.token}`,
          "Existing frontend auth header must be sent",
        );
        // Continue the native browser upload rather than replaying postData:
        // Chromium's intercepted postData can omit file-backed multipart bytes.
        return route.continue({
          url: "http://127.0.0.1:3005" + url.pathname + url.search,
        });
      }
      // Other admin read-only prefetches stay inside this test browser.
      return route.fulfill({
        json: { products: [], items: [], total: 0, pages: 1 },
      });
    });
    const page = await context.newPage();
    currentPage = page;
    page.on("pageerror", (e) => results.errors.push(e.message));
    await page.goto("http://localhost:3000/admin/products/catalogue", {
      waitUntil: "networkidle",
      timeout: 90000,
    });
    await page
      .getByRole("heading", { name: "Catalogue Excel", exact: true })
      .waitFor();
    const reject = page.getByRole("button", {
      name: "Tout refuser",
      exact: true,
    });
    if (await reject.isVisible()) await reject.click();
    check(
      "Admin feature route renders under the existing dashboard",
      page.url().endsWith("/admin/products/catalogue"),
    );
    const download = async (name) => {
      const waiting = page.waitForEvent("download");
      await page.getByRole("button", { name, exact: true }).click();
      const file = await waiting;
      return {
        filename: file.suggestedFilename(),
        buffer: fs.readFileSync(await file.path()),
      };
    };
    for (const [button, filename] of [
      ["Modèle catalogue .xlsx", "VIBIO_Catalogue_Template.xlsx"],
      ["Modèle stock .xlsx", "VIBIO_Stock_Update_Template.xlsx"],
    ]) {
      const file = await download(button);
      const book = new Workbook();
      await book.xlsx.load(file.buffer);
      check(
        `Real download: ${filename}`,
        file.filename === filename && book.worksheets.length === 3,
      );
    }
    const exported = await download("Exporter le catalogue");
    const book = new Workbook();
    await book.xlsx.load(exported.buffer);
    check(
      "Catalogue export download contains real variant rows",
      book.getWorksheet("Catalogue").rowCount >= 3,
    );
    const filePath = path.join(out, "stock-update.xlsx");
    await makeWorkbook("stock", [
      { sku: "TEST-MIEL-250", stock: 31, price: 82.5 },
    ]).xlsx.writeFile(filePath);
    await page.getByLabel("Mode d’import").selectOption("stock");
    await page.locator('input[type="file"]').setInputFiles(filePath);
    await page
      .getByRole("button", { name: "Vérifier et prévisualiser", exact: true })
      .click();
    await page
      .getByRole("heading", {
        name: "Aperçu — aucune modification enregistrée",
        exact: true,
      })
      .waitFor();
    const confirm = page.getByRole("button", {
      name: "Confirmer et importer",
      exact: true,
    });
    check("Preview requires explicit confirmation", await confirm.isDisabled());
    await page
      .getByText("Voir les changements", { exact: true })
      .first()
      .click();
    check(
      "Preview shows stock/price changes",
      (await page.getByText(/Stock:.*→ 31/).count()) > 0,
    );
    await page.screenshot({
      path: path.join(out, "preview-desktop.png"),
      fullPage: true,
    });
    await page.getByRole("checkbox").check();
    await confirm.click();
    await page
      .getByRole("heading", { name: "Rapport d’import", exact: true })
      .waitFor();
    const report = await download("Télécharger le rapport");
    check(
      "Confirmation returns downloadable updated-product report",
      JSON.parse(report.buffer).summary.updated === 1,
    );
    const stockExport = await download("Exporter les stocks");
    const stockBook = new Workbook();
    await stockBook.xlsx.load(stockExport.buffer);
    const stockSheet = stockBook.getWorksheet("Stock");
    const row = [...Array(stockSheet.rowCount - 1)]
      .map((_, i) => stockSheet.getRow(i + 2))
      .find((r) => r.getCell(3).text === "TEST-MIEL-250");
    check(
      "Export after UI import contains updated DB stock/price",
      row.getCell(5).value === 31 && row.getCell(4).value === 82.5,
    );
    await page
      .getByRole("button", { name: "Vérifier et prévisualiser", exact: true })
      .click();
    await page
      .getByRole("heading", {
        name: "Aperçu — aucune modification enregistrée",
        exact: true,
      })
      .waitFor();
    check(
      "Same file is unchanged on a fresh preview",
      await confirm.isDisabled(),
    );
    const duplicate = path.join(out, "duplicate-stock.xlsx");
    await makeWorkbook("stock", [
      { sku: "TEST-MIEL-250", stock: 10 },
      { sku: "TEST-MIEL-250", stock: 11 },
    ]).xlsx.writeFile(duplicate);
    await page.locator('input[type="file"]').setInputFiles(duplicate);
    await page
      .getByRole("button", { name: "Vérifier et prévisualiser", exact: true })
      .click();
    await page
      .getByRole("heading", {
        name: "Aperçu — aucune modification enregistrée",
        exact: true,
      })
      .waitFor();
    await page
      .getByText(/Doublon/)
      .first()
      .waitFor();
    check(
      "Duplicate errors are visible and cannot be confirmed",
      await confirm.isDisabled(),
    );
    await page.setViewportSize({ width: 375, height: 844 });
    check(
      "Mobile page has no document horizontal overflow",
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await page.screenshot({
      path: path.join(out, "validation-mobile.png"),
      fullPage: true,
    });
    await page.locator('button[lang="ar"]:visible').first().click();
    await page
      .getByRole("heading", { name: "كتالوج Excel", exact: true })
      .waitFor();
    check(
      "Arabic admin UI and RTL direction work",
      await page.evaluate(() => document.documentElement.dir === "rtl"),
    );
    check("No uncaught browser errors", results.errors.length === 0);
  } catch (error) {
    if (currentPage) {
      results.failure = { message: error.message, alerts: await currentPage.getByRole('alert').allTextContents() };
      await currentPage.screenshot({ path: path.join(out, 'failure.png'), fullPage: true });
      console.error('Visible alerts:', results.failure.alerts);
    }
    throw error;
  } finally {
    await browser.close();
    fs.writeFileSync(
      path.resolve("performance/results/catalogue-browser.json"),
      JSON.stringify(results, null, 2),
    );
  }
}
run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
