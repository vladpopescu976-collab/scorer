-- Moderarea recenziilor: ascunderea după raportări și tabelul de raportări.
ALTER TABLE "reviews" ADD COLUMN "ascunsa" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "rapoarte_recenzii" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "rapoarte_recenzii_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "rapoarte_recenzii_reviewId_userId_key" ON "rapoarte_recenzii"("reviewId", "userId");

ALTER TABLE "rapoarte_recenzii" ADD CONSTRAINT "rapoarte_recenzii_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "rapoarte_recenzii" ADD CONSTRAINT "rapoarte_recenzii_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
