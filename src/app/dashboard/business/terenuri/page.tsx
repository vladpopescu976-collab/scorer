import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { FieldSettingsClient } from "@/components/dashboard/field-settings-client";
import { normalizeazaOras } from "@/lib/orase";

// Baza Prisma Postgres se suspenda cand e inactiva, iar prima cerere
// care o trezeste poate dura ~30s. Implicit Vercel taie functia la 10s,
// ceea ce facea ca autentificarea sa esueze mereu dupa o pauza.
export const maxDuration = 60;

export default async function BusinessFieldsPage() {
  const session = await auth();
  // Layout-ul redirecționează, dar pagina rulează în paralel cu el.
  if (!session?.user) redirect("/autentificare?tip=business");
  const ownerId = session.user.id;

  const [fields, blocari] = await Promise.all([
    prisma.field.findMany({
      where: { ownerId },
      orderBy: { createdAt: "desc" },
      include: { extras: { orderBy: { createdAt: "asc" } } },
    }),
    // Doar ce urmează: intervalele trecute nu mai interesează.
    prisma.blockedSlot.findMany({
      where: { field: { ownerId }, endTime: { gt: new Date() } },
      orderBy: { startTime: "asc" },
      select: {
        id: true, fieldId: true, startTime: true, endTime: true,
        reason: true, clientName: true, clientPhone: true, serieId: true,
      },
    }),
  ]);

  return (
    <FieldSettingsClient
      blocari={blocari}
      fields={fields.map((f) => ({
        id: f.id,
        name: f.name,
        sportType: f.sportType,
        city: normalizeazaOras(f.city),
        address: f.address,
        pricePerHour: Number(f.pricePerHour),
        openingHour: f.openingHour,
        closingHour: f.closingHour,
        autoConfirmDays: f.autoConfirmDays,
        extras: f.extras.map((e) => ({
          id: e.id,
          name: e.name,
          price: Number(e.price),
          pricing: e.pricing,
          autoLaIntuneric: e.autoLaIntuneric,
          autoLaFrig: e.autoLaFrig,
        })),
        isActive: f.isActive,
        contactPhone: f.contactPhone,
        description: f.description,
        amenities: f.amenities,
        formate: f.formate,
        images: f.images,
      }))}
    />
  );
}
