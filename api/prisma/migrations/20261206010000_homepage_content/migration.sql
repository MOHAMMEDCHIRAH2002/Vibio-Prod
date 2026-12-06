CREATE TABLE "homepage_content" (
  "id" TEXT NOT NULL DEFAULT 'home',
  "content" JSONB NOT NULL DEFAULT '{}',
  CONSTRAINT "homepage_content_pkey" PRIMARY KEY ("id")
);
