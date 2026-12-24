CREATE TABLE "TowerClimb" (
    "userId" TEXT NOT NULL,
    "state" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TowerClimb_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "TowerClimb" ADD CONSTRAINT "TowerClimb_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
