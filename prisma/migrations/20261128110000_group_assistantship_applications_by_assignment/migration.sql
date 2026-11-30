BEGIN;

ALTER TABLE "AssistantshipApplication"
    ADD COLUMN "semesterId" TEXT,
    ADD COLUMN "teachingAssignmentId" TEXT,
    ADD COLUMN "selectionTeacherId" TEXT;

UPDATE "AssistantshipApplication" AS application
SET "semesterId" = assistantship."semesterId",
    "teachingAssignmentId" = assignment."id"
FROM "Assistantship" AS assistantship
LEFT JOIN "TeachingAssignment" AS assignment
    ON assignment."id" = assistantship."teachingAssignmentId"
    AND assignment."semesterId" = assistantship."semesterId"
WHERE application."assistantshipId" = assistantship."id";

ALTER TABLE "AssistantshipApplication"
    ADD CONSTRAINT "AssistantshipApplication_assignment_semester_check"
        CHECK ("teachingAssignmentId" IS NULL OR "semesterId" IS NOT NULL),
    ADD CONSTRAINT "AssistantshipApplication_semesterId_fkey"
        FOREIGN KEY ("semesterId") REFERENCES "AcademicSemester"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "AssistantshipApplication_teachingAssignmentId_semesterId_fkey"
        FOREIGN KEY ("teachingAssignmentId", "semesterId") REFERENCES "TeachingAssignment"("id", "semesterId") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "AssistantshipApplication_selectionTeacherId_fkey"
        FOREIGN KEY ("selectionTeacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "AssistantshipApplication_semesterId_status_submittedAt_id_idx"
    ON "AssistantshipApplication" ("semesterId", "status", "submittedAt", "id");
CREATE INDEX "AssistantshipApplication_teachingAssignmentId_status_submit_idx"
    ON "AssistantshipApplication" ("teachingAssignmentId", "status", "submittedAt", "id");
CREATE INDEX "AssistantshipApplication_selectionTeacherId_idx"
    ON "AssistantshipApplication" ("selectionTeacherId");

COMMIT;
