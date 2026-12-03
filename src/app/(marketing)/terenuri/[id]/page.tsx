import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { MapPin, Clock, Pencil, Sparkles, Users } from "lucide-react";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { optiuneDinTeren } from "@/lib/optiuni-teren";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BookingForm } from "@/components/booking-form";
import { FieldImage } from "@/components/field-image";
import { TelefonTeren } from "@/components/telefon-teren";
import { FavoriteButton } from "@/components/favorite-button";
import { Stars } from "@/components/reviews";
import { RaporteazaRecenzia } from "@/components/raporteaza-recenzia";
import { sportMeta } from "@/lib/sports";
import { formateleTerenului } from "@/lib/formate-teren";
import { normalizeazaOras } from "@/lib/orase";

// Baza Prisma Postgres se suspenda cand e inactiva, iar prima cerere
// care o trezeste poate dura ~30s. Implicit Vercel taie functia la 10s,
// ceea ce facea ca autentificarea sa esueze mereu dupa o pauza.
export const maxDuration = 60;

// O singură citire a terenului pe cerere, comună paginii și metadatelor.
const terenul = cache((id: string) =>
  prisma.field.findUnique({ where: { id }, include: { extras: { orderBy: { createdAt: "asc" } } } })
);

/**
 * Titlul, descrierea și poza terenului: în rezultatele Google și în
 * previzualizarea unui link trimis pe WhatsApp sau Facebook. Fără ele, toate
 * terenurile apăreau cu titlul generic al site-ului și fără poză.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const field = await terenul(id).catch(() => null);
  if (!field || !field.isActive) return { title: "Teren negăsit · Scorer" };

  const sport = sportMeta[field.sportType]?.label ?? "Teren";
  const oras = normalizeazaOras(field.city);
  const pret = Number(field.pricePerHour);
  const titlu = `${field.name} · ${sport} în ${oras}`;
  const descriere =
    field.description?.trim().replace(/\s+/g, " ").slice(0, 155) ||
    `Rezervă ${field.name}, ${sport.toLowerCase()} în ${oras}, de la ${pret} RON/oră. Vezi orele libere și rezervă online pe Scorer.`;
  const poza = field.images[0];

  return {
    title: `${titlu} · Scorer`,
    description: descriere,
    alternates: { canonical: `/terenuri/${field.id}` },
    openGraph: {
      type: "website",
      siteName: "Scorer",
      locale: "ro_RO",
      title: titlu,
      description: descriere,
      url: `/terenuri/${field.id}`,
      ...(poza ? { images: [{ url: poza, alt: field.name }] } : {}),
    },
    twitter: { card: poza ? "summary_large_image" : "summary", title: titlu, description: descriere },
  };
}

export default async function FieldDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [field, session, reviews] = await Promise.all([
    terenul(id),
    auth(),
    prisma.review.findMany({
      // Recenziile ascunse după raportări nu mai apar public.
      where: { fieldId: id, ascunsa: false },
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

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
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

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="gap-1">
                <SportIcon className="h-3.5 w-3.5" />
                {meta.label}
              </Badge>
              {formateleTerenului(field.sportType, field.formate).map((format) => (
                <Badge key={format.cod} variant="outline" className="gap-1 tabular-nums">
                  <Users className="h-3.5 w-3.5 text-primary" />
                  {format.cod}
                  <span className="font-normal text-muted-foreground">· {format.jucatori} jucători</span>
                </Badge>
              ))}
              {!field.isActive && <Badge variant="outline">Indisponibil</Badge>}
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{field.name}</h1>
            {reviews.length > 0 && (
              <p className="mt-1.5 flex items-center gap-2 text-[13.5px]">
                <Stars value={average} />
                <span className="font-medium">{average.toFixed(1)}</span>
                <span className="text-muted-foreground">
                  ({reviews.length} {reviews.length === 1 ? "recenzie" : "recenzii"})
                </span>
              </p>
            )}
            <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
              <MapPin className="h-4 w-4" />
              {field.address}, {normalizeazaOras(field.city)}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
              <Clock className="h-4 w-4" />
              Program: {String(field.openingHour).padStart(2, "0")}:00 – {String(field.closingHour).padStart(2, "0")}:00
            </p>
            {/* Sus, lângă adresă: mulți sună direct, în loc să completeze
                formularul de rezervare. */}
            <TelefonTeren telefon={field.contactPhone} marime="mare" className="mt-2" />
          </div>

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
                      {/* Doar cu cont, și nu pentru propria recenzie. */}
                      {session?.user && session.user.id !== review.authorId && <RaporteazaRecenzia reviewId={review.id} />}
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
  );
}
