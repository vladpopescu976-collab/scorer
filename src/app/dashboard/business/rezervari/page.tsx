import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { expiraRezervarile } from "@/lib/rezervari-expirate";
import { BookingsTable } from "@/components/dashboard/bookings-table";

// Baza Prisma Postgres se suspenda cand e inactiva, iar prima cerere
// care o trezeste poate dura ~30s. Implicit Vercel taie functia la 10s,
// ceea ce facea ca autentificarea sa esueze mereu dupa o pauza.
export const maxDuration = 60;

export default async function BusinessBookingsPage() {
  const session = await auth();
  // Layout-ul redirecționează, dar pagina rulează în paralel cu el.
  if (!session?.user) redirect("/autentificare?tip=business");
  const ownerId = session.user.id;

  // Cererile la care nu s-a raspuns pana la ora lor nu mai pot fi confirmate.
  await expiraRezervarile({ field: { ownerId } });

  const [bookings, fields] = await Promise.all([
    prisma.booking.findMany({
      where: { field: { ownerId } },
      include: {
        customer: { select: { name: true, phone: true } },
        field: { select: { id: true, name: true } },
        extras: true,
        impartire: { select: { numarParti: true, stare: true, termen: true, parti: { select: { suma: true } } } },
      },
      // Cea mai nouă cerere sus: o rezervare făcută acum apare prima.
      orderBy: { createdAt: "desc" },
    }),
    prisma.field.findMany({ where: { ownerId }, select: { id: true, name: true, sportType: true } }),
  ]);

  return (
    <BookingsTable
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
        // Decimal-urile Prisma nu trec ca atare spre componenta client.
        extras: b.extras.map((e) => ({
          id: e.id,
          name: e.name,
          units: e.units,
          pricing: e.pricing,
          total: Number(e.total),
        })),
      }))}
      fields={fields}
    />
  );
}
