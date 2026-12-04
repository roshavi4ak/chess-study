ALTER TABLE "PuzzleAttempt" ADD COLUMN "isReview" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE "StudentActivityEvent" (
    "userId" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "page" TEXT,
    "subject" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentActivityEvent_pkey" PRIMARY KEY ("userId", "id"),
    CONSTRAINT "StudentActivityEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "StudentActivityEvent_userId_kind_createdAt_id_idx" ON "StudentActivityEvent" ("userId", "kind", "createdAt", "id");
CREATE INDEX "StudentActivityEvent_userId_createdAt_id_idx" ON "StudentActivityEvent" ("userId", "createdAt", "id");

INSERT INTO "StudentActivityEvent" ("userId", "id", "kind", "status", "page", "subject", "createdAt")
SELECT p."userId", gen_random_uuid(), 'opening', CASE WHEN p.completed THEN 'COMPLETED' ELSE 'viewed' END,
       '/openings', p."openingId", p."lastViewedAt"
FROM "OpeningProgress" p JOIN "User" u ON u.id = p."userId"
WHERE p."lastViewedAt" IS NOT NULL AND u.role = 'STUDENT';
