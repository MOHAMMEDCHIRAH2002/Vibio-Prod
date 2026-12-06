ALTER TABLE "categories"
  ADD COLUMN "name_ar" TEXT,
  ADD COLUMN "description_ar" TEXT;

ALTER TABLE "products"
  ADD COLUMN "name_ar" TEXT,
  ADD COLUMN "description_ar" TEXT,
  ADD COLUMN "shortDesc_ar" TEXT,
  ADD COLUMN "metaTitle_ar" TEXT,
  ADD COLUMN "metaDesc_ar" TEXT;

ALTER TABLE "variants"
  ADD COLUMN "name_ar" TEXT,
  ADD COLUMN "value_ar" TEXT;

ALTER TABLE "tags"
  ADD COLUMN "name_ar" TEXT;

ALTER TABLE "order_items"
  ADD COLUMN "name_ar" TEXT,
  ADD COLUMN "variantName_ar" TEXT;

ALTER TABLE "reviews"
  ADD COLUMN "title_ar" TEXT,
  ADD COLUMN "body_ar" TEXT,
  ADD COLUMN "reviewerName_ar" TEXT;

ALTER TABLE "banners"
  ADD COLUMN "title_ar" TEXT,
  ADD COLUMN "subtitle_ar" TEXT,
  ADD COLUMN "ctaText_ar" TEXT;

ALTER TABLE "blog_posts"
  ADD COLUMN "title_ar" TEXT,
  ADD COLUMN "excerpt_ar" TEXT,
  ADD COLUMN "content_ar" TEXT,
  ADD COLUMN "metaTitle_ar" TEXT,
  ADD COLUMN "metaDesc_ar" TEXT;
