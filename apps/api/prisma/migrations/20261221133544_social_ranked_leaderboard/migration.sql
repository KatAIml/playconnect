-- CreateEnum
CREATE TYPE "Team" AS ENUM ('A', 'B');

-- CreateEnum
CREATE TYPE "Outcome" AS ENUM ('TEAM_A', 'TEAM_B', 'DRAW');

-- AlterTable
ALTER TABLE "app_user" ADD COLUMN     "new_to_aui" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "game" ADD COLUMN     "newcomers_welcome" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ranked" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "game_member" ADD COLUMN     "team" "Team";

-- CreateTable
CREATE TABLE "rating" (
    "user_id" INTEGER NOT NULL,
    "sport_id" INTEGER NOT NULL,
    "rating" INTEGER NOT NULL DEFAULT 1000,
    "games" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "rating_pkey" PRIMARY KEY ("user_id","sport_id")
);

-- CreateTable
CREATE TABLE "game_result" (
    "game_id" INTEGER NOT NULL,
    "outcome" "Outcome" NOT NULL,
    "score_a" INTEGER,
    "score_b" INTEGER,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_result_pkey" PRIMARY KEY ("game_id")
);

-- CreateIndex
CREATE INDEX "rating_sport_id_rating_idx" ON "rating"("sport_id", "rating");

-- AddForeignKey
ALTER TABLE "rating" ADD CONSTRAINT "rating_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rating" ADD CONSTRAINT "rating_sport_id_fkey" FOREIGN KEY ("sport_id") REFERENCES "sport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_result" ADD CONSTRAINT "game_result_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "game"("id") ON DELETE CASCADE ON UPDATE CASCADE;
