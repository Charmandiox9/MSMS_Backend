ALTER TABLE "AssistantshipApplication"
ADD COLUMN "inductionCertificateFileId" TEXT;

ALTER TABLE "Assistantship"
ADD COLUMN "hasInductionCertificate" BOOLEAN NOT NULL DEFAULT false;
