import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { expiraRezervarile } from "@/lib/rezervari-expirate";
import Link from "next/link";
import { BookingsTable } from "@/components/dashboard/bookings-table";

/** Cât istoric arată lista implicit; restul, doar la cerere (?istoric=tot). */
const ZILE_ISTORIC = 90;

// Baza Prisma Postgres se suspenda cand e inactiva, iar prima cerere
// care o trezeste poate dura ~30s. Implicit Vercel taie functia la 10s,
// ceea ce facea ca autentificarea sa esueze mereu dupa o pauza.
export const maxDuration = 60;

export default async function BusinessBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ istoric?: string }>;
}) {
  const session = await auth();
  // Layout-ul redirecționează, dar pagina rulează în paralel cu el.
  if (!session?.user) redirect("/autentificare?tip=business");
  const ownerId = session.user.id;

  // Cererile la care nu s-a raspuns pana la ora lor nu mai pot fi confirmate.
  await expiraRezervarile({ field: { ownerId } });

  // Implicit: ultimele 90 de zile și tot ce urmează. Istoricul întreg crește
  // în fiecare săptămână și încetinea pagina la fiecare deschidere.
  const { istoric } = await searchParams;
  const tot = istoric === "tot";
  const dela = new Date();
  dela.setDate(dela.getDate() - ZILE_ISTORIC);

  const [bookings, fields] = await Promise.all([
    prisma.booking.findMany({
      where: { field: { ownerId }, ...(tot ? {} : { endTime: { gt: dela } }) },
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
    <div className="space-y-4">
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
      <p className="text-center text-[12.5px] text-muted-foreground">
        {tot ? "Se vede tot istoricul. " : `Se văd rezervările din ultimele ${ZILE_ISTORIC} de zile și cele viitoare. `}
        <Link href={tot ? "?" : "?istoric=tot"} className="font-medium text-primary hover:underline">
          {tot ? `Doar ultimele ${ZILE_ISTORIC} de zile` : "Arată tot istoricul"}
        </Link>
      </p>
    </div>
  );
}
