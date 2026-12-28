ALTER TABLE "users" ADD COLUMN "photo_path" TEXT;
ALTER TABLE "users" ADD COLUMN "photo_file_name" VARCHAR(255);
ALTER TABLE "users" ADD COLUMN "photo_mime_type" VARCHAR(100);
ALTER TABLE "users" ADD COLUMN "photo_size_bytes" BIGINT;
ALTER TABLE "users" ADD COLUMN "photo_updated_at" TIMESTAMPTZ(6);
