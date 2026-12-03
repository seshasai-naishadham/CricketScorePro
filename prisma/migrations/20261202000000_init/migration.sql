-- CreateTable
CREATE TABLE "MatchRecord" (
    "id" UUID NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "overs" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatchRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchTeam" (
    "id" UUID NOT NULL,
    "clientKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,
    "matchId" UUID NOT NULL,

    CONSTRAINT "MatchTeam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchPlayer" (
    "id" UUID NOT NULL,
    "clientKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "jersey" TEXT,
    "substitute" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL,
    "teamId" UUID NOT NULL,

    CONSTRAINT "MatchPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InningsRecord" (
    "id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "battingTeamKey" TEXT NOT NULL,
    "bowlingTeamKey" TEXT NOT NULL,
    "declared" BOOLEAN NOT NULL DEFAULT false,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "matchId" UUID NOT NULL,

    CONSTRAINT "InningsRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryRecord" (
    "id" UUID NOT NULL,
    "clientKey" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "strikerKey" TEXT NOT NULL,
    "bowlerKey" TEXT NOT NULL,
    "runs" INTEGER NOT NULL,
    "extra" TEXT,
    "dismissal" TEXT,
    "payload" JSONB NOT NULL,
    "inningsId" UUID NOT NULL,

    CONSTRAINT "DeliveryRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MatchRecord_workspaceId_updatedAt_idx" ON "MatchRecord"("workspaceId", "updatedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "MatchTeam_matchId_clientKey_key" ON "MatchTeam"("matchId", "clientKey");

-- CreateIndex
CREATE UNIQUE INDEX "MatchPlayer_teamId_clientKey_key" ON "MatchPlayer"("teamId", "clientKey");

-- CreateIndex
CREATE UNIQUE INDEX "InningsRecord_matchId_number_key" ON "InningsRecord"("matchId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryRecord_inningsId_sequence_key" ON "DeliveryRecord"("inningsId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryRecord_inningsId_clientKey_key" ON "DeliveryRecord"("inningsId", "clientKey");

-- AddForeignKey
ALTER TABLE "MatchTeam" ADD CONSTRAINT "MatchTeam_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "MatchRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchPlayer" ADD CONSTRAINT "MatchPlayer_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "MatchTeam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InningsRecord" ADD CONSTRAINT "InningsRecord_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "MatchRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryRecord" ADD CONSTRAINT "DeliveryRecord_inningsId_fkey" FOREIGN KEY ("inningsId") REFERENCES "InningsRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
