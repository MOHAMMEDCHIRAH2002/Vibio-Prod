CREATE TABLE "site_content" (
  "id" TEXT NOT NULL DEFAULT 'storefront',
  "values" JSONB NOT NULL DEFAULT '{}',
  "revision" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "site_content_pkey" PRIMARY KEY ("id")
);
