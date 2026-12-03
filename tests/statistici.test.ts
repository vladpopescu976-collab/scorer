import { describe, expect, it } from "vitest";

import { computeKpis, revenueSeries, type AnalyticsBooking } from "@/lib/analytics";

const rezervare = (id: string, inceput: string, ore: number, pret: number): AnalyticsBooking => ({
  id,
  status: "CONFIRMED",
  startTime: new Date(inceput),
  endTime: new Date(new Date(inceput).getTime() + ore * 3_600_000),
  totalPrice: pret,
  fieldId: "t",
});

describe("statisticile se socotesc pe zilele din România", () => {
  // 1 august 2026, 10:00 la noi.
  const acum = new Date("2026-08-01T07:00:00Z");

  it("o rezervare de la 01:00 noaptea intră în ziua ei, nu în cea dinainte (UTC)", () => {
    const serie = revenueSeries([rezervare("a", "2026-07-31T22:00:00Z", 1, 150)], 2, acum);
    expect(serie.map((z) => z.venit)).toEqual([0, 150]);
    expect(serie[1].day).toMatch(/^1 aug/);
  });

  it("venitul lunii ia doar luna curentă din România", () => {
    const k = computeKpis(
      [rezervare("a", "2026-07-31T22:00:00Z", 1, 150), rezervare("b", "2026-07-31T20:00:00Z", 1, 100)],
      [],
      acum
    );
    // 31 iulie 23:00 la noi e încă iulie; 1 august 01:00 e august.
    expect(k.monthRevenue).toBe(150);
  });

  it("seria are câte o zi pentru fiecare zi cerută, în ordine", () => {
    const serie = revenueSeries([], 7, acum);
    expect(serie).toHaveLength(7);
    expect(serie[6].day).toMatch(/^1 aug/);
    expect(serie[0].day).toMatch(/^26 iul/);
  });
});
