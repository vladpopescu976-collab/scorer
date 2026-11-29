-- Versiunea sesiunii: crește la schimbarea parolei, ca tokenurile vechi să nu mai fie acceptate.
ALTER TABLE "users" ADD COLUMN "tokenVersiune" INTEGER NOT NULL DEFAULT 0;
