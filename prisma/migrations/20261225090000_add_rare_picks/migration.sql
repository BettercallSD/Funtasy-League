-- CreateEnum
CREATE TYPE "RareKind" AS ENUM ('PLAYER', 'TEAM');

-- CreateEnum
CREATE TYPE "RarityTier" AS ENUM ('LEGENDARY', 'DEEP_CUT', 'RARE', 'COMMON', 'CROWD');

-- CreateTable
CREATE TABLE "RarePrompt" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "kind" "RareKind" NOT NULL,
    "filter" JSONB NOT NULL,
    "scoredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RarePrompt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RarePick" (
    "id" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "playerId" TEXT,
    "teamId" TEXT,
    "tier" "RarityTier",
    "points" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RarePick_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RarePrompt_date_idx" ON "RarePrompt"("date");

-- CreateIndex
CREATE UNIQUE INDEX "RarePrompt_date_slot_key" ON "RarePrompt"("date", "slot");

-- CreateIndex
CREATE INDEX "RarePick_promptId_idx" ON "RarePick"("promptId");

-- CreateIndex
CREATE UNIQUE INDEX "RarePick_promptId_userId_key" ON "RarePick"("promptId", "userId");

-- AddForeignKey
ALTER TABLE "RarePick" ADD CONSTRAINT "RarePick_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "RarePrompt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RarePick" ADD CONSTRAINT "RarePick_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RarePick" ADD CONSTRAINT "RarePick_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RarePick" ADD CONSTRAINT "RarePick_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

