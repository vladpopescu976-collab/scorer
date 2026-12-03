import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { expiraRezervarile } from "@/lib/rezervari-expirate";
import { expiraImpartirile } from "@/lib/impartire-plata";
import { ScheduleClient } from "@/components/dashboard/schedule-client";
import { dayRangeInAppZone } from "@/lib/datetime";

const ZI_MS = 24 * 60 * 60 * 1000;

// Baza Prisma Postgres se suspenda cand e inactiva, iar prima cerere
// care o trezeste poate dura ~30s. Implicit Vercel taie functia la 10s,
// ceea ce facea ca autentificarea sa esueze mereu dupa o pauza.
export const maxDuration = 60;

export default async function BusinessSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const session = await auth();
  // Layout-ul redirecționează, dar pagina rulează în paralel cu el.
  if (!session?.user) redirect("/autentificare?tip=business");
  const ownerId = session.user.id;

  // Cererile la care nu s-a raspuns pana la ora lor nu mai pot fi confirmate.
  await expiraRezervarile({ field: { ownerId } });
  // Split the bill cu termenul trecut: rezervarea se anulează și dispare din calendar.
  await expiraImpartirile();

  // Doar perioada din jurul zilelor afișate (2 săptămâni înainte, 8 după), nu
  // tot istoricul: o serie săptămânală de un an înseamnă 52 de blocări. Când
  // calendarul ajunge în afara ei, schimbă ?ref= și pagina aduce zilele noi.
  const { ref } = await searchParams;
  const reper = (ref && dayRangeInAppZone(ref)?.start) || new Date();
  const de = new Date(reper.getTime() - 14 * ZI_MS);
  const pana = new Date(reper.getTime() + 56 * ZI_MS);
  const inPerioada = { startTime: { lt: pana }, endTime: { gt: de } };

  const [fields, bookings, blockedSlots] = await Promise.all([
    prisma.field.findMany({
      where: { ownerId },
      select: { id: true, name: true, sportType: true, openingHour: true, closingHour: true },
    }),
    prisma.booking.findMany({
      where: { field: { ownerId }, ...inPerioada },
      include: {
        customer: { select: { name: true } },
        field: { select: { id: true, name: true } },
        impartire: { select: { numarParti: true, stare: true, termen: true, parti: { select: { suma: true } } } },
      },
    }),
    prisma.blockedSlot.findMany({
      where: { field: { ownerId }, ...inPerioada },
      select: {
        id: true, fieldId: true, startTime: true, endTime: true,
        reason: true, clientName: true, clientPhone: true, serieId: true,
      },
    }),
  ]);

  return (
    <ScheduleClient
      fields={fields}
      bookings={bookings.map((b) => ({
        ...b,
        totalPrice: Number(b.totalPrice),
        // Split the bill: cât s-a strâns din notă (Decimal-urile nu trec spre client).
        impartire: b.impartire
          ? {
              numarParti: b.impartire.numarParti,
              platite: b.impartire.parti.length,
              strans: b.impartire.parti.reduce((t, p) => t + Number(p.suma), 0),
              stare: b.impartire.stare,
              termen: b.impartire.termen,
            }
          : null,
      }))}
      blockedSlots={blockedSlots}
      perioada={{ de: de.toISOString(), pana: pana.toISOString() }}
    />
  );
}
