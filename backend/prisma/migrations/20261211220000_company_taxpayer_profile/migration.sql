ALTER TABLE "companies"
ADD COLUMN "taxpayer_type" VARCHAR(120),
ADD COLUMN "retention_agent" VARCHAR(20),
ADD COLUMN "perception_agent" VARCHAR(20),
ADD COLUMN "fuel_perception_agent" VARCHAR(40),
ADD COLUMN "good_taxpayer" VARCHAR(20);
