CREATE TABLE "VisualQuizRound" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "level" TEXT,
    "questionIds" TEXT[] NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VisualQuizRound_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "VisualQuizRound_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "VisualQuizRound_userId_context_key" ON "VisualQuizRound"("userId", "context");

CREATE TABLE "VisualQuizExposure" (
    "userId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "timesGiven" INTEGER NOT NULL DEFAULT 1,
    "firstGivenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastGivenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VisualQuizExposure_pkey" PRIMARY KEY ("userId", "questionId"),
    CONSTRAINT "VisualQuizExposure_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "VisualQuizExposure_userId_lastGivenAt_idx" ON "VisualQuizExposure"("userId", "lastGivenAt");
