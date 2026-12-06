CREATE TABLE "brands" ("id" TEXT NOT NULL, "name" TEXT NOT NULL, "name_ar" TEXT, CONSTRAINT "brands_pkey" PRIMARY KEY ("id"));
ALTER TABLE "orders" ADD COLUMN "shippingMethodId" TEXT;
CREATE UNIQUE INDEX "brands_name_key" ON "brands"("name");
ALTER TABLE "products" ADD COLUMN "brandId" TEXT, ADD COLUMN "origin" TEXT, ADD COLUMN "origin_ar" TEXT,
 ADD COLUMN "characteristics" TEXT, ADD COLUMN "characteristics_ar" TEXT,
 ADD COLUMN "usageInstructions" TEXT, ADD COLUMN "usageInstructions_ar" TEXT;
CREATE INDEX "products_brandId_idx" ON "products"("brandId");
ALTER TABLE "products" ADD CONSTRAINT "products_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE TABLE "_RelatedProducts" ("A" TEXT NOT NULL, "B" TEXT NOT NULL);
CREATE UNIQUE INDEX "_RelatedProducts_AB_unique" ON "_RelatedProducts"("A", "B");
CREATE INDEX "_RelatedProducts_B_index" ON "_RelatedProducts"("B");
ALTER TABLE "_RelatedProducts" ADD CONSTRAINT "_RelatedProducts_A_fkey" FOREIGN KEY ("A") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_RelatedProducts" ADD CONSTRAINT "_RelatedProducts_B_fkey" FOREIGN KEY ("B") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "delivery_methods" ("id" TEXT NOT NULL, "name" TEXT NOT NULL, "name_ar" TEXT, "enabled" BOOLEAN NOT NULL DEFAULT true,
 "fee" DECIMAL(10,2) NOT NULL, "minDays" INTEGER NOT NULL, "maxDays" INTEGER NOT NULL,
 "freeAbove" DECIMAL(10,2), "zones" JSONB NOT NULL DEFAULT '[]', CONSTRAINT "delivery_methods_pkey" PRIMARY KEY ("id"));
CREATE TABLE "commerce_settings" ("id" TEXT NOT NULL DEFAULT 'store', "codEnabled" BOOLEAN NOT NULL DEFAULT true,
 "cardEnabled" BOOLEAN NOT NULL DEFAULT false, CONSTRAINT "commerce_settings_pkey" PRIMARY KEY ("id"));
INSERT INTO "commerce_settings" ("id") VALUES ('store');
-- Preserve existing standard delivery pricing; express is disabled until the store configures it.
INSERT INTO "delivery_methods" ("id", "name", "name_ar", "enabled", "fee", "minDays", "maxDays", "freeAbove")
 VALUES ('standard', 'Livraison standard', 'التوصيل العادي', true, 50, 2, 5, 500);
