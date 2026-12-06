CREATE TYPE "CurationKind" AS ENUM ('SELECTION', 'RITUAL');
CREATE TABLE "curated_groups" (
  "id" TEXT NOT NULL, "kind" "CurationKind" NOT NULL, "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL, "title_ar" TEXT NOT NULL DEFAULT '',
  "description" TEXT NOT NULL DEFAULT '', "description_ar" TEXT NOT NULL DEFAULT '',
  "image" TEXT NOT NULL DEFAULT '', "isActive" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "curated_groups_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "curated_groups_kind_slug_key" ON "curated_groups"("kind", "slug");
CREATE INDEX "curated_groups_kind_isActive_sortOrder_idx" ON "curated_groups"("kind", "isActive", "sortOrder");
CREATE TABLE "curated_group_products" (
  "groupId" TEXT NOT NULL, "productId" TEXT NOT NULL, "position" INTEGER NOT NULL,
  CONSTRAINT "curated_group_products_pkey" PRIMARY KEY ("groupId", "productId"),
  CONSTRAINT "curated_group_products_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "curated_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "curated_group_products_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "curated_group_products_groupId_position_idx" ON "curated_group_products"("groupId", "position");
CREATE INDEX "curated_group_products_productId_idx" ON "curated_group_products"("productId");

-- One-time preservation of the existing cards. Category membership is copied
-- once into explicit product assignments; there is no subsequent category sync.
DO $$
DECLARE
  config JSONB; section_name TEXT; kind_value "CurationKind"; defaults JSONB;
  cards JSONB; card JSONB; i INTEGER; category_slug TEXT; category_pattern TEXT;
  image_value TEXT; group_id TEXT; slug_value TEXT; target_href TEXT;
BEGIN
  SELECT content INTO config FROM "homepage_content" WHERE id = 'home';
  FOR section_name, kind_value, defaults IN SELECT * FROM (VALUES
    ('selections', 'SELECTION'::"CurationKind", '[{"title":"Notre sélection Thés d’exception","title_ar":"مختاراتنا من الشاي الاستثنائي","image":"/cat1.png","slug":"thes-exception","pattern":"tea|the|infusion"},{"title":"Cafés d’exception","title_ar":"قهوة استثنائية","slug":"cafes-exception","pattern":"coffee|cafe"},{"title":"Coffrets cadeaux","title_ar":"علب الهدايا","image":"/cat2.png","slug":"coffrets-cadeaux","pattern":"gift|coffret|cadeau"}]'::jsonb),
    ('rituals', 'RITUAL'::"CurationKind", '[{"title":"Le rituel du matin","title_ar":"طقوس الصباح","image":"/cat3.png","slug":"rituel-du-matin","pattern":"tea|the|infusion"},{"title":"La pause douceur","title_ar":"استراحة حلوة","slug":"pause-douceur","pattern":"coffee|cafe"},{"title":"Recevoir & partager","title_ar":"الضيافة والمشاركة","image":"/cat4.png","slug":"recevoir-partager","pattern":"date|sweet|fruit|gourmand"},{"title":"À offrir","title_ar":"لإهداء مميز","image":"/cat5.png","slug":"a-offrir","pattern":"gift|coffret|cadeau"}]'::jsonb)
  ) AS seed(section_name, kind_value, defaults)
  LOOP
    cards := COALESCE(config -> section_name -> 'items', defaults);
    IF jsonb_typeof(cards) <> 'array' THEN cards := defaults; END IF;
    i := 0;
    FOR card IN SELECT value FROM jsonb_array_elements(cards) LOOP
      category_pattern := defaults -> i ->> 'pattern';
      target_href := NULLIF(card ->> 'href', '');
      category_slug := NULL;
      IF target_href LIKE '/shop/%' THEN
        SELECT slug INTO category_slug FROM "categories" WHERE '/shop/' || slug = target_href LIMIT 1;
      ELSIF target_href IS NULL THEN
        SELECT slug INTO category_slug FROM "categories" WHERE slug ~ COALESCE(category_pattern, '(?!)') ORDER BY "sortOrder", id LIMIT 1;
      END IF;
      image_value := COALESCE(NULLIF(card ->> 'image', ''), defaults -> i ->> 'image');
      IF image_value IS NULL THEN
        SELECT image INTO image_value FROM "categories" WHERE slug ~ 'coffee|cafe' ORDER BY "sortOrder", id LIMIT 1;
        image_value := COALESCE(NULLIF(image_value, ''), '/about/productssim.png');
      END IF;
      slug_value := COALESCE(defaults -> i ->> 'slug', 'selection-' || (i + 1)::text);
      group_id := 'migrated-' || section_name || '-' || (i + 1)::text;
      INSERT INTO "curated_groups" (id, kind, slug, title, title_ar, image, "isActive", "sortOrder", "updatedAt")
      VALUES (group_id, kind_value, slug_value, COALESCE(NULLIF(card ->> 'title', ''), defaults -> i ->> 'title', slug_value), COALESCE(card ->> 'title_ar', defaults -> i ->> 'title_ar', ''), image_value, COALESCE((card ->> 'enabled')::boolean, true), i, CURRENT_TIMESTAMP);
      INSERT INTO "curated_group_products" ("groupId", "productId", position)
      SELECT group_id, id, (row_number() OVER (ORDER BY "createdAt" DESC, id) - 1)::integer FROM "products"
      WHERE "categoryId" IN (SELECT id FROM "categories" WHERE slug = category_slug) AND "deletedAt" IS NULL;
      i := i + 1;
    END LOOP;
  END LOOP;
END $$;
