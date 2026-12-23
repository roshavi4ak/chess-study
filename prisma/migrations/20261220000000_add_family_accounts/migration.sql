ALTER TYPE "Role" ADD VALUE 'PARENT';

CREATE TABLE "FamilyInvite" (
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FamilyInvite_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "FamilyInvite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "FamilyLink" (
    "id" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    CONSTRAINT "FamilyLink_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FamilyLink_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FamilyLink_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FamilyLink_distinct_accounts_check" CHECK ("parentId" <> "studentId")
);

CREATE UNIQUE INDEX "FamilyInvite_codeHash_key" ON "FamilyInvite"("codeHash");
CREATE UNIQUE INDEX "FamilyLink_parentId_studentId_key" ON "FamilyLink"("parentId", "studentId");
CREATE INDEX "FamilyLink_studentId_idx" ON "FamilyLink"("studentId");
