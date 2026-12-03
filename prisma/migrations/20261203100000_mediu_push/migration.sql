-- Mediul Apple (App Store sau dezvoltare) al fiecărui token de notificări.
ALTER TABLE "dispozitive_push" ADD COLUMN "productie" BOOLEAN NOT NULL DEFAULT false;
