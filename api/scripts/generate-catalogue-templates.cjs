const fs = require("node:fs");
const path = require("node:path");
const {
  makeWorkbook,
} = require("../dist/src/products/catalogue/catalogue-workbook");
(async () => {
  const destination = path.resolve(__dirname, "../../web/public/templates");
  fs.mkdirSync(destination, { recursive: true });
  for (const mode of ["catalogue", "stock"]) {
    const filename =
      mode === "stock"
        ? "VIBIO_Stock_Update_Template.xlsx"
        : "VIBIO_Catalogue_Template.xlsx";
    await makeWorkbook(mode, [], true).xlsx.writeFile(
      path.join(destination, filename),
    );
    console.log(filename);
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
