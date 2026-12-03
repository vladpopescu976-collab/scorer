import { describe, expect, it } from "vitest";

import { outsideOpeningHours } from "@/lib/availability";
import { dayRangeInAppZone, localDateTimeToIso, toDateInput } from "@/lib/datetime";
import { aTrecutOra } from "@/lib/rezervari-expirate";
import { filtruPerioada } from "@/lib/api/perioada";

describe("orele sunt ora României, oricare ar fi fusul mașinii", () => {
  it("18:00 vara la noi e 15:00 UTC, iarna 16:00 UTC", () => {
    expect(localDateTimeToIso("2026-07-10", "18:00")).toBe("2026-07-10T15:00:00.000Z");
    expect(localDateTimeToIso("2026-01-10", "18:00")).toBe("2026-01-10T16:00:00.000Z");
  });

  it("respinge datele și orele care nu există", () => {
    expect(localDateTimeToIso("2026-02-31", "18:00")).toBeNull();
    expect(localDateTimeToIso("2026-07-10", "25:00")).toBeNull();
    expect(localDateTimeToIso("10.07.2026", "18:00")).toBeNull();
  });

  it("o zi obișnuită are 24 de ore, ziua schimbării orei 23 sau 25", () => {
    const durata = (zi: string) => {
      const r = dayRangeInAppZone(zi)!;
      return (r.end.getTime() - r.start.getTime()) / 3_600_000;
    };
    expect(durata("2026-07-10")).toBe(24);
    expect(durata("2026-03-29")).toBe(23);
    expect(durata("2026-10-25")).toBe(25);
  });

  it("ziua unei rezervări de la 01:00 noaptea rămâne ziua ei", () => {
    // 1 august 01:00 la noi = 31 iulie 22:00 UTC.
    expect(toDateInput(new Date("2026-07-31T22:00:00Z"))).toBe("2026-08-01");
  });
});

describe("programul terenului", () => {
  const ziua = (ora: string) => new Date(localDateTimeToIso("2026-07-10", ora)!);

  it("acceptă un interval din program", () => {
    expect(outsideOpeningHours(ziua("18:00"), ziua("20:00"), 8, 23)).toBeNull();
  });

  it("refuză un interval înainte de deschidere sau după închidere", () => {
    expect(outsideOpeningHours(ziua("07:00"), ziua("09:00"), 8, 23)).not.toBeNull();
    expect(outsideOpeningHours(ziua("22:00"), ziua("24:00"), 8, 23)).not.toBeNull();
  });

  it("un teren deschis până la miezul nopții acceptă 22–24", () => {
    expect(outsideOpeningHours(ziua("22:00"), ziua("24:00"), 8, 24)).toBeNull();
  });
});

describe("expirări și perioade", () => {
  it("o cerere a cărei oră a trecut nu mai poate fi confirmată", () => {
    const trecut = new Date(Date.now() - 60_000);
    const viitor = new Date(Date.now() + 3_600_000);
    expect(aTrecutOra({ status: "PENDING", startTime: trecut, proposedStartTime: null })).toBe(true);
    expect(aTrecutOra({ status: "PENDING", startTime: viitor, proposedStartTime: null })).toBe(false);
    // La o mutare propusă contează ora propusă.
    expect(aTrecutOra({ status: "RESCHEDULE_PROPOSED", startTime: trecut, proposedStartTime: viitor })).toBe(false);
  });

  it("perioada cerută de aplicație devine filtrul de suprapunere", () => {
    const f = filtruPerioada(new Request("http://x/api?de=2026-11-29T00:00:00Z&pana=2026-11-30T00:00:00Z"));
    expect(f.startTime?.lt.toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(f.endTime?.gt.toISOString()).toBe("2026-11-29T00:00:00.000Z");
    // Fără parametri (aplicația veche), filtrul e gol: răspunsul rămâne cel de dinainte.
    expect(filtruPerioada(new Request("http://x/api"))).toEqual({});
    expect(filtruPerioada(new Request("http://x/api?de=nu-e-data"))).toEqual({});
  });
});
