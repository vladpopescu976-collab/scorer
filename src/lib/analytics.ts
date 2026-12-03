import type { BookingStatus, SportType } from "@prisma/client";
import { toDateInput } from "@/lib/datetime";

export type AnalyticsBooking = {
  id: string;
  status: BookingStatus;
  startTime: Date;
  endTime: Date;
  totalPrice: number;
  fieldId: string;
};

export type AnalyticsField = {
  id: string;
  sportType: SportType;
  isActive: boolean;
  openingHour: number;
  closingHour: number;
};

function durationHours(b: AnalyticsBooking) {
  return (b.endTime.getTime() - b.startTime.getTime()) / 3_600_000;
}

function isSameMonth(a: Date, b: Date) {
  return isoDate(a).slice(0, 7) === isoDate(b).slice(0, 7);
}

// Gruparea pe zile se face în ora României, oricare ar fi fusul mașinii: pe
// Vercel serverul e pe UTC, deci o rezervare de la 01:00 noaptea cădea în ziua
// precedentă, iar într-un browser din alt fus orar, în altă zi decât în listă.
const isoDate = toDateInput;

/**
 * Ziua de azi din România minus `days`, ca „2026-08-16”. Socotim pe o dată
 * fixată la prânz UTC, ca schimbarea orei de vară să nu sară sau să dubleze o zi.
 */
function ziInUrma(now: Date, days: number): { iso: string; data: Date } {
  const [an, luna, zi] = isoDate(now).split("-").map(Number);
  const data = new Date(Date.UTC(an, luna - 1, zi - days, 12));
  return { iso: data.toISOString().slice(0, 10), data };
}

export function computeKpis(bookings: AnalyticsBooking[], fields: AnalyticsField[], now = new Date()) {
  const confirmed = bookings.filter((b) => b.status === "CONFIRMED");

  const monthRevenue = confirmed
    .filter((b) => isSameMonth(b.startTime, now))
    .reduce((sum, b) => sum + b.totalPrice, 0);

  const totalBookings = bookings.length;
  const occupiedHours = confirmed.reduce((sum, b) => sum + durationHours(b), 0);

  const last7 = Array.from({ length: 7 }, (_, i) => ziInUrma(now, i).iso);
  const confirmedLast7Hours = confirmed
    .filter((b) => last7.includes(isoDate(b.startTime)))
    .reduce((sum, b) => sum + durationHours(b), 0);

  const activeFields = fields.filter((f) => f.isActive);
  const dailyCapacity = activeFields.reduce((sum, f) => sum + (f.closingHour - f.openingHour), 0);
  const weeklyCapacity = dailyCapacity * 7;
  const occupancyRate = weeklyCapacity > 0 ? Math.round((confirmedLast7Hours / weeklyCapacity) * 100) : 0;

  return { monthRevenue, totalBookings, occupiedHours, occupancyRate };
}

export function revenueSeries(bookings: AnalyticsBooking[], days: number, now = new Date()) {
  // Data e la prânz UTC (vezi ziInUrma): eticheta se scrie în UTC, ca să rămână ziua ei.
  const fmt = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "short", timeZone: "UTC" });
  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const { iso, data: date } = ziInUrma(now, i);
    const dayBookings = bookings.filter((b) => b.status === "CONFIRMED" && isoDate(b.startTime) === iso);
    series.push({
      day: fmt.format(date),
      venit: Math.round(dayBookings.reduce((sum, b) => sum + b.totalPrice, 0)),
      rezervari: dayBookings.length,
    });
  }
  return series;
}

const sportLabelRo: Record<SportType, string> = {
  FOOTBALL: "Fotbal",
  BASKETBALL: "Baschet",
  TENNIS: "Tenis",
  VOLLEYBALL: "Volei",
  HANDBALL: "Handbal",
  PADEL: "Padel",
  BADMINTON: "Badminton",
  OTHER: "Altele",
};

export function hoursBySport(bookings: AnalyticsBooking[], fields: AnalyticsField[]) {
  const byType: Record<string, number> = {};
  const fieldById = Object.fromEntries(fields.map((f) => [f.id, f]));
  bookings
    .filter((b) => b.status === "CONFIRMED")
    .forEach((b) => {
      const field = fieldById[b.fieldId];
      if (!field) return;
      const label = sportLabelRo[field.sportType];
      byType[label] = (byType[label] || 0) + durationHours(b);
    });
  return Object.entries(byType)
    .map(([sport, ore]) => ({ sport, ore: Math.round(ore * 10) / 10 }))
    .sort((a, b) => b.ore - a.ore);
}
