ALTER TABLE "GameRecord"
    ALTER COLUMN "lichessGameId" DROP NOT NULL,
    ADD COLUMN "source" TEXT,
    ADD COLUMN "startFen" TEXT,
    ADD COLUMN "moves" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "status" TEXT,
    ADD COLUMN "revision" BIGINT NOT NULL DEFAULT 0;

CREATE INDEX "GameRecord_userId_playedAt_id_idx" ON "GameRecord"("userId", "playedAt", "id");
