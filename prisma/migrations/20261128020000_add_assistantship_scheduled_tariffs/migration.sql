CREATE TYPE "AssistantshipTariffBasis" AS ENUM (
  'LEGACY_MONTHLY_WEEKLY_HOUR',
  'SCHEDULED_HOURLY',
  'SCHEDULED_MONTHLY_REFERENCE'
);

ALTER TABLE "AssistantshipTariff"
  ADD COLUMN "basis" "AssistantshipTariffBasis" NOT NULL DEFAULT 'LEGACY_MONTHLY_WEEKLY_HOUR',
  ADD COLUMN "referenceMonthlyHours" DECIMAL(8, 2),
  ADD CONSTRAINT "AssistantshipTariff_valid_reference_hours_check"
    CHECK (
      ("basis" = 'SCHEDULED_MONTHLY_REFERENCE' AND "referenceMonthlyHours" IS NOT NULL AND "referenceMonthlyHours" > 0)
      OR ("basis" <> 'SCHEDULED_MONTHLY_REFERENCE' AND "referenceMonthlyHours" IS NULL)
    );

ALTER TABLE "Assistantship"
  ADD COLUMN "tariffBasis" "AssistantshipTariffBasis" NOT NULL DEFAULT 'LEGACY_MONTHLY_WEEKLY_HOUR',
  ADD COLUMN "tariffReferenceMonthlyHours" DECIMAL(8, 2),
  ADD CONSTRAINT "Assistantship_valid_tariff_reference_hours_check"
    CHECK (
      ("tariffBasis" = 'SCHEDULED_MONTHLY_REFERENCE' AND "tariffReferenceMonthlyHours" IS NOT NULL AND "tariffReferenceMonthlyHours" > 0)
      OR ("tariffBasis" <> 'SCHEDULED_MONTHLY_REFERENCE' AND "tariffReferenceMonthlyHours" IS NULL)
    );
