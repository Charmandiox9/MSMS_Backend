BEGIN;

CREATE TYPE "AssistantshipLoadEmailState" AS ENUM ('READY', 'SENDING', 'SENT', 'FAILED', 'UNKNOWN');

CREATE TABLE "AssistantshipLoadConfirmation" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "confirmedById" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshot" JSONB NOT NULL,
    "sendState" "AssistantshipLoadEmailState" NOT NULL DEFAULT 'READY',
    "sendAttemptAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    CONSTRAINT "AssistantshipLoadConfirmation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AssistantshipLoadConfirmation_studentId_semesterId_key" ON "AssistantshipLoadConfirmation"("studentId", "semesterId");
CREATE INDEX "AssistantshipLoadConfirmation_semesterId_idx" ON "AssistantshipLoadConfirmation"("semesterId");
CREATE INDEX "AssistantshipLoadConfirmation_confirmedById_idx" ON "AssistantshipLoadConfirmation"("confirmedById");

ALTER TABLE "AssistantshipLoadConfirmation" ADD CONSTRAINT "AssistantshipLoadConfirmation_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssistantshipLoadConfirmation" ADD CONSTRAINT "AssistantshipLoadConfirmation_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "AcademicSemester"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssistantshipLoadConfirmation" ADD CONSTRAINT "AssistantshipLoadConfirmation_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
