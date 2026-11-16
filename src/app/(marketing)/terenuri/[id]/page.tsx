import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, Pencil, Sparkles, Users } from "lucide-react";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { optiuneDinTeren } from "@/lib/optiuni-teren";
import { Button } from "@/components/ui/button";
import { BookingForm } from "@/components/booking-form";
import { FieldImage } from "@/components/field-image";
import { TelefonTeren } from "@/components/telefon-teren";
import { FavoriteButton } from "@/components/favorite-button";
import { Stars } from "@/components/reviews";
import { sportMeta } from "@/lib/sports";
import { formateleTerenului } from "@/lib/formate-teren";
import { normalizeazaOras } from "@/lib/orase";
import { AntetPagina } from "@/components/antet-pagina";

// Baza Prisma Postgres se suspenda cand e inactiva, iar prima cerere
// care o trezeste poate dura ~30s. Implicit Vercel taie functia la 10s,
// ceea ce facea ca autentificarea sa esueze mereu dupa o pauza.
export const maxDuration = 60;

export default async function FieldDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [field, session, reviews] = await Promise.all([
    prisma.field.findUnique({ where: { id }, include: { extras: { orderBy: { createdAt: "asc" } } } }),
    auth(),
    prisma.review.findMany({
      where: { fieldId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { author: { select: { name: true } } },
    }),
  ]);

  if (!field) {
    notFound();
  }

  const isOwner = !!session?.user && session.user.id === field.ownerId;

  // Proprietarul își vede terenul și cât timp e inactiv, ca să îl poată
  // reactiva sau modifica; pentru ceilalți rămâne ascuns.
  if (!field.isActive && !isOwner) {
    notFound();
  }

  const meta = sportMeta[field.sportType];
  const SportIcon = meta.icon;

  const isPersonal = session?.user?.role === "PERSONAL";
  const favorite = isPersonal
    ? !!(await prisma.favorite.findUnique({
        where: { userId_fieldId: { userId: session.user.id, fieldId: field.id } },
        select: { id: true },
      }))
    : false;

  const average =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  const ora = (h: number) => `${String(h).padStart(2, "0")}:00`;

  return (
    <>
    {/* Antetul verde, ca pe restul site-ului: numele, adresa și ce cauți
        primul (programul, telefonul, nota). */}
    <AntetPagina eticheta={meta.label} titlu={field.name} descriere={`${field.address}, ${normalizeazaOras(field.city)}`}>
      <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
        {formateleTerenului(field.sportType, field.formate).map((format) => (
          <span key={format.cod} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 tabular-nums ring-1 ring-inset ring-white/10">
            <Users className="h-3.5 w-3.5 text-[#7BD389]" />
            {format.cod}
            <span className="text-[#F3EFE6]/60">· {format.jucatori} jucători</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 tabular-nums ring-1 ring-inset ring-white/10">
          <Clock className="h-3.5 w-3.5 text-[#7BD389]" />
          {ora(field.openingHour)} – {ora(field.closingHour)}
        </span>
        {reviews.length > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 ring-1 ring-inset ring-white/10">
            <Stars value={average} />
            <span className="font-medium">{average.toFixed(1)}</span>
            <span className="text-[#F3EFE6]/60">({reviews.length})</span>
          </span>
        )}
        {!field.isActive && (
          <span className="rounded-full bg-amber-400/15 px-3 py-1.5 text-amber-300 ring-1 ring-inset ring-amber-400/30">Indisponibil</span>
        )}
      </div>
      {/* Mulți sună direct, în loc să completeze formularul de rezervare. */}
      <TelefonTeren
        telefon={field.contactPhone}
        marime="mare"
        className="mx-0 mt-4 w-fit rounded-full bg-[#F3EFE6] px-4 text-[#0B2A1C] hover:bg-white"
      />
    </AntetPagina>
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          {field.images.length > 0 ? (
            <div className="grid grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-2xl">
              {/* Cu o singură poză, ea ia tot rândul: altfel coloana din dreapta rămânea goală. */}
              <div
                className={`relative col-span-4 row-span-2 aspect-[16/9] overflow-hidden bg-muted ${field.images.length > 1 ? "sm:col-span-3" : ""}`}
              >
                <FieldImage
                  src={field.images[0]}
                  alt={field.name}
                  sizes="(max-width: 640px) 100vw, 60vw"
                  priority
                  fallback={<SportIcon className="h-14 w-14 text-primary/40" strokeWidth={1.5} />}
                />
              </div>
              {field.images.slice(1, 3).map((src, i) => (
                <div
                  key={src}
                  className={`relative hidden overflow-hidden bg-muted sm:block ${field.images.length === 2 ? "row-span-2" : "aspect-square"}`}
                >
                  <FieldImage
                    src={src}
                    alt={`${field.name} — poza ${i + 2}`}
                    sizes="20vw"
                    fallback={<SportIcon className="h-6 w-6 text-primary/30" strokeWidth={1.5} />}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-2xl">
              <div className="col-span-4 row-span-2 flex aspect-[16/9] items-center justify-center bg-gradient-to-br from-primary/15 via-muted to-muted sm:col-span-3 sm:row-span-2">
                <SportIcon className="h-14 w-14 text-primary/40" strokeWidth={1.5} />
              </div>
              <div className="hidden aspect-square items-center justify-center bg-muted sm:flex">
                <SportIcon className="h-6 w-6 text-primary/30" strokeWidth={1.5} />
              </div>
              <div className="hidden aspect-square items-center justify-center bg-muted/70 sm:flex">
                <SportIcon className="h-6 w-6 text-primary/20" strokeWidth={1.5} />
              </div>
            </div>
          )}

          {field.description && (
            <div>
              <h2 className="font-semibold">Descriere</h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">{field.description}</p>
            </div>
          )}

          {field.amenities.length > 0 && (
            <div>
              <h2 className="font-semibold">Facilități</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {field.amenities.map((a) => (
                  <span key={a} className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px]">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    {a}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div>
            <h2 className="font-semibold">Recenzii</h2>
            {reviews.length === 0 ? (
              <p className="mt-2 text-[14px] text-muted-foreground">
                Terenul nu are încă recenzii. Prima poate fi a ta, după ce joci aici.
              </p>
            ) : (
              <ul className="mt-3 space-y-4">
                {reviews.map((review) => (
                  <li key={review.id} className="rounded-xl border p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Stars value={review.rating} />
                      <span className="text-[13.5px] font-medium">{review.author.name}</span>
                      <span className="text-[12px] text-muted-foreground">
                        {review.createdAt.toLocaleDateString("ro-RO", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    {review.comment && (
                      <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                        {review.comment}
                      </p>
                    )}
                    {review.ownerReply && (
                      <div className="mt-3 border-l-2 border-primary/40 pl-3">
                        <p className="text-[12.5px] font-medium text-primary">
                          Răspunsul proprietarului
                        </p>
                        <p className="mt-0.5 text-[13.5px] text-muted-foreground">
                          {review.ownerReply}
                        </p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="lg:sticky lg:top-20 lg:h-fit">
          {isOwner && (
            <div className="mb-4 rounded-2xl border border-primary/30 bg-primary/5 p-4">
              <p className="text-[13.5px] font-medium">Acesta este terenul tău</p>
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                Poți modifica pozele, descrierea, prețul și restul informațiilor.
              </p>
              <Button
                className="mt-3 w-full"
                size="sm"
                nativeButton={false}
                render={<Link href="/dashboard/business/terenuri" />}
              >
                <Pencil className="h-3.5 w-3.5" />
                Modifică terenul
              </Button>
            </div>
          )}

          {isPersonal && (
            <div className="mb-4">
              <FavoriteButton fieldId={field.id} initialFavorite={favorite} variant="full" />
            </div>
          )}

          <div className="mb-4 flex items-baseline gap-1">
            <span className="text-2xl font-bold tabular-nums">{Number(field.pricePerHour).toFixed(0)}</span>
            <span className="text-muted-foreground">RON / oră</span>
          </div>
          <BookingForm
            autoConfirmDays={field.autoConfirmDays}
            city={field.city}
            optiuni={field.extras.map(optiuneDinTeren)}
            fieldId={field.id}
            pricePerHour={Number(field.pricePerHour)}
            openingHour={field.openingHour}
            closingHour={field.closingHour}
            isAuthenticated={!!session?.user}
          />
        </div>
      </div>
    </div>
    </>
  );
}
