import type { Booking, BookingStatus, Field, FieldExtra, Prisma, Review, SportType } from "@prisma/client";

import { normalizeazaOras } from "@/lib/orase";
import { clientulRezervarii } from "@/lib/client-rezervare";

// Formele trimise către aplicația nativă. Sunt scrise explicit ca să nu ajungă
// din greșeală câmpuri interne în răspuns și ca structurile din Swift să aibă
// un contract stabil.

export type TerenApi = {
  id: string;
  nume: string;
  sport: SportType;
  oras: string;
  adresa: string;
  descriere: string | null;
  pretPeOra: number;
  poze: string[];
  facilitati: string[];
  formate: string[];
  oraDeschidere: number;
  oraInchidere: number;
  telefonContact: string | null;
  activ: boolean;
  notaMedie: number | null;
  numarRecenzii: number;
  favorit: boolean;
  optiuni: {
    id: string;
    nume: string;
    pret: number;
    peOra: boolean;
    automatLaIntuneric: boolean;
    autoLaFrig?: boolean;
  }[];
};

export function serializeazaTeren(
  field: Field & { extras?: FieldExtra[] },
  extra: { notaMedie?: number | null; numarRecenzii?: number; favorit?: boolean } = {}
): TerenApi {
  return {
    id: field.id,
    nume: field.name,
    sport: field.sportType,
    // Datele vechi pot avea orașul scris oricum; îl arătăm mereu corect.
    oras: normalizeazaOras(field.city),
    adresa: field.address,
    descriere: field.description,
    pretPeOra: Number(field.pricePerHour),
    poze: field.images,
    facilitati: field.amenities,
    formate: field.formate,
    oraDeschidere: field.openingHour,
    oraInchidere: field.closingHour,
    telefonContact: field.contactPhone,
    activ: field.isActive,
    notaMedie: extra.notaMedie ?? null,
    numarRecenzii: extra.numarRecenzii ?? 0,
    favorit: extra.favorit ?? false,
    optiuni: (field.extras ?? []).map((optiune) => ({
      id: optiune.id,
      nume: optiune.name,
      pret: Number(optiune.price),
      peOra: optiune.pricing === "PER_HOUR",
      automatLaIntuneric: optiune.autoLaIntuneric,
      automatLaFrig: optiune.autoLaFrig ?? false,
    })),
  };
}

export type RezervareApi = {
  id: string;
  status: BookingStatus;
  inceput: string;
  sfarsit: string;
  inceputPropus: string | null;
  sfarsitPropus: string | null;
  notaMutare: string | null;
  creataLa: string;
  pretTotal: number;
  observatii: string | null;
  teren: { id: string; nume: string; oras: string; oraDeschidere: number; oraInchidere: number };
  client?: { nume: string; telefon: string | null; areCont: boolean };
  recenzie?: { nota: number; comentariu: string | null; raspunsProprietar: string | null } | null;
  /** Split the bill, dacă organizatorul a împărțit nota. */
  impartire?: {
    cod: string;
    numarParti: number;
    platite: number;
    stare?: string;
    /** Doar pentru proprietar: cât s-a strâns până acum și până când se poate plăti. */
    strans?: number;
    termen?: string;
  } | null;
};

type BookingCuTeren = Booking & {
  field: Pick<Field, "id" | "name" | "city" | "openingHour" | "closingHour">;
  // `null` când rezervarea vine de la cineva fără cont, `undefined` când
  // apelantul nu a cerut deloc clientul.
  customer?: { name: string; phone: string | null } | null;
  review?: Pick<Review, "rating" | "comment" | "ownerReply"> | null;
  impartire?: {
    cod: string;
    numarParti: number;
    stare?: string;
    termen?: Date;
    parti?: { suma: Prisma.Decimal }[];
    _count: { parti: number };
  } | null;
};

export function serializeazaRezervare(booking: BookingCuTeren): RezervareApi {
  return {
    id: booking.id,
    status: booking.status,
    inceput: booking.startTime.toISOString(),
    sfarsit: booking.endTime.toISOString(),
    inceputPropus: booking.proposedStartTime?.toISOString() ?? null,
    sfarsitPropus: booking.proposedEndTime?.toISOString() ?? null,
    notaMutare: booking.rescheduleNote,
    creataLa: booking.createdAt.toISOString(),
    pretTotal: Number(booking.totalPrice),
    observatii: booking.notes,
    teren: {
      id: booking.field.id,
      nume: booking.field.name,
      oras: normalizeazaOras(booking.field.city),
      oraDeschidere: booking.field.openingHour,
      oraInchidere: booking.field.closingHour,
    },
    ...(booking.customer !== undefined
      ? {
          client: (({ nume, telefon, areCont }) => ({ nume, telefon, areCont }))(
            clientulRezervarii({
              customer: booking.customer ?? null,
              guestName: booking.guestName,
              guestPhone: booking.guestPhone,
            })
          ),
        }
      : {}),
    ...(booking.review !== undefined
      ? {
          recenzie: booking.review
            ? {
                nota: booking.review.rating,
                comentariu: booking.review.comment,
                raspunsProprietar: booking.review.ownerReply,
              }
            : null,
        }
      : {}),
    ...(booking.impartire !== undefined
      ? {
          impartire: booking.impartire
            ? {
                cod: booking.impartire.cod,
                numarParti: booking.impartire.numarParti,
                platite: booking.impartire._count.parti,
                ...(booking.impartire.stare ? { stare: booking.impartire.stare } : {}),
                ...(booking.impartire.parti
                  ? { strans: Math.round(booking.impartire.parti.reduce((t, p) => t + Number(p.suma), 0) * 100) / 100 }
                  : {}),
                ...(booking.impartire.termen ? { termen: booking.impartire.termen.toISOString() } : {}),
              }
            : null,
        }
      : {}),
  };
}

export type IntervalApi = { inceput: string; sfarsit: string };
