-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM (
  'LOAN_REQUEST',
  'LOAN_APPROVED',
  'LOAN_DELIVERED',
  'LOAN_DUE_SOON',
  'LOAN_OVERDUE',
  'LOAN_RETURNED',
  'LOAN_CANCELLED',
  'LOAN_REJECTED',
  'NEW_REVIEW',
  'NEW_READER',
  'SYSTEM'
);

-- CreateTable
CREATE TABLE "Notification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "type" "NotificationType" NOT NULL DEFAULT 'SYSTEM',
  "titulo" TEXT NOT NULL,
  "mensaje" TEXT NOT NULL,
  "entidadTipo" TEXT,
  "entidadId" TEXT,
  "readAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_createdAt_idx"
ON "Notification"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx"
ON "Notification"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "Notification"
ADD CONSTRAINT "Notification_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
