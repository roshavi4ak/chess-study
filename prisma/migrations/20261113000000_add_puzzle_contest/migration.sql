-- CreateEnum
CREATE TYPE "ContestTiebreak" AS ENUM ('TIME', 'TRIES');
-- AlterEnum
ALTER TYPE "RaceMode" ADD VALUE IF NOT EXISTS 'CONTEST';
-- AlterTable
ALTER TABLE "PuzzleRace" ADD COLUMN     "settings" JSONB,
ADD COLUMN     "tiebreak" "ContestTiebreak";
-- AlterTable
ALTER TABLE "PuzzleRaceEntry" ADD COLUMN     "lastCleanAt" TIMESTAMP(3),
ADD COLUMN     "tries" INTEGER NOT NULL DEFAULT 0;
-- CreateTable
CREATE TABLE "ContestPuzzleResult" (
    "raceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "puzzleId" TEXT NOT NULL,
    "mistakes" INTEGER NOT NULL DEFAULT 0,
    "solvedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContestPuzzleResult_pkey" PRIMARY KEY ("raceId","userId","index")
);
-- CreateTable
CREATE TABLE "ContestMistake" (
    "id" TEXT NOT NULL,
    "raceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "puzzleId" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL,
    "ply" INTEGER NOT NULL,
    "fen" TEXT NOT NULL,
    "played" TEXT NOT NULL,
    "expected" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContestMistake_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "ContestMistake_raceId_index_idx" ON "ContestMistake"("raceId", "index");
-- CreateIndex
CREATE INDEX "PuzzleRace_hostId_mode_createdAt_idx" ON "PuzzleRace"("hostId", "mode", "createdAt");
-- AddForeignKey
ALTER TABLE "ContestPuzzleResult" ADD CONSTRAINT "ContestPuzzleResult_raceId_fkey" FOREIGN KEY ("raceId") REFERENCES "PuzzleRace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "ContestPuzzleResult" ADD CONSTRAINT "ContestPuzzleResult_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "ContestMistake" ADD CONSTRAINT "ContestMistake_raceId_fkey" FOREIGN KEY ("raceId") REFERENCES "PuzzleRace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "ContestMistake" ADD CONSTRAINT "ContestMistake_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
