CREATE TABLE "LogicalChessUnlock" (
    "clubId" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,

    CONSTRAINT "LogicalChessUnlock_pkey" PRIMARY KEY ("clubId", "gameId"),
    CONSTRAINT "LogicalChessUnlock_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
