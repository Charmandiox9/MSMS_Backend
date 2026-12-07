CREATE TABLE "ResearchOutputAttachment" (
  "id" TEXT NOT NULL,
  "outputId" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "originalName" VARCHAR(255) NOT NULL,
  "contentType" VARCHAR(128) NOT NULL,
  "size" INTEGER NOT NULL,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ResearchOutputAttachment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ResearchOutputAttachment_storageKey_key"
  ON "ResearchOutputAttachment"("storageKey");
CREATE INDEX "ResearchOutputAttachment_outputId_createdAt_idx"
  ON "ResearchOutputAttachment"("outputId", "createdAt");
CREATE INDEX "ResearchOutputAttachment_createdById_idx"
  ON "ResearchOutputAttachment"("createdById");

ALTER TABLE "ResearchOutputAttachment"
  ADD CONSTRAINT "ResearchOutputAttachment_outputId_fkey"
  FOREIGN KEY ("outputId") REFERENCES "ResearchOutput"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ResearchOutputAttachment"
  ADD CONSTRAINT "ResearchOutputAttachment_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
