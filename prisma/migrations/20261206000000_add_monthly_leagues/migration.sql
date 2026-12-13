ALTER TABLE "LeagueMembership" ADD COLUMN "monthlyTier" "LeagueTier" NOT NULL DEFAULT 'WOOD';

CREATE TABLE "LeagueMonth" (
    "monthStart" TEXT NOT NULL,
    "promoted" INTEGER NOT NULL DEFAULT 0,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeagueMonth_pkey" PRIMARY KEY ("monthStart")
);
