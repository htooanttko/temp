-- AlterTable
ALTER TABLE "MediaAsset" ADD COLUMN     "guestExpiresAt" TIMESTAMP(3),
ADD COLUMN     "guestTokenHash" TEXT,
ALTER COLUMN "userId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "MediaAsset_guestTokenHash_guestExpiresAt_idx" ON "MediaAsset"("guestTokenHash", "guestExpiresAt");
