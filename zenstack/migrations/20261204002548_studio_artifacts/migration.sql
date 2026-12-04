-- CreateEnum
CREATE TYPE "StudioStatus" AS ENUM ('PENDING', 'GENERATING', 'READY', 'ERROR');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StudioKind" ADD VALUE 'AUDIO_OVERVIEW';
ALTER TYPE "StudioKind" ADD VALUE 'SLIDE_DECK';
ALTER TYPE "StudioKind" ADD VALUE 'VIDEO_OVERVIEW';
ALTER TYPE "StudioKind" ADD VALUE 'MIND_MAP';
ALTER TYPE "StudioKind" ADD VALUE 'REPORT';
ALTER TYPE "StudioKind" ADD VALUE 'FLASHCARDS';
ALTER TYPE "StudioKind" ADD VALUE 'QUIZ';
ALTER TYPE "StudioKind" ADD VALUE 'INFOGRAPHIC';

-- DropIndex
DROP INDEX "StudioOutput_notebookId_kind_idx";

-- AlterTable
ALTER TABLE "StudioOutput" ADD COLUMN     "data" JSONB,
ADD COLUMN     "error" TEXT,
ADD COLUMN     "mediaUrl" TEXT,
ADD COLUMN     "mimeType" TEXT,
ADD COLUMN     "status" "StudioStatus" NOT NULL DEFAULT 'READY',
ALTER COLUMN "content" SET DEFAULT '';

-- CreateIndex
CREATE INDEX "StudioOutput_notebookId_createdAt_idx" ON "StudioOutput"("notebookId", "createdAt");
