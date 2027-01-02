-- Imagen opcional adjunta a una alerta de WhatsApp.
ALTER TABLE "customer_reminder_rules"
  ADD COLUMN "attach_image" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "image_storage_key" VARCHAR(255),
  ADD COLUMN "image_original_name" VARCHAR(255),
  ADD COLUMN "image_mime_type" VARCHAR(80),
  ADD COLUMN "image_size_bytes" INTEGER;
