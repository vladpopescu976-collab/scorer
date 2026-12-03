import { describe, expect, it } from "vitest";

import { calculeazaPretul, esteSezonRece, type OptiuneTeren } from "@/lib/pret-rezervare";

const ora = (iso: string) => new Date(iso);
const vestiar: OptiuneTeren = { id: "v", name: "Vestiar", price: 20, pricing: "PER_BOOKING", autoLaIntuneric: false };
const mingi: OptiuneTeren = { id: "m", name: "Mingi", price: 5, pricing: "PER_HOUR", autoLaIntuneric: false };
const balon: OptiuneTeren = { id: "b", name: "Încălzire balon", price: 80, pricing: "PER_HOUR", autoLaIntuneric: false, autoLaFrig: true };

describe("prețul rezervării", () => {
  it("ora terenului înmulțită cu durata", () => {
    const p = calculeazaPretul({
      pretPeOra: 200,
      inceput: ora("2026-07-10T15:00:00+03:00"),
      sfarsit: ora("2026-07-10T17:00:00+03:00"),
      oras: "Timișoara",
      optiuni: [],
      alese: [],
    });
    expect(p.ore).toBe(2);
    expect(p.total).toBe(400);
  });

  it("opțiunile bifate intră, cele nebifate nu", () => {
    const p = calculeazaPretul({
      pretPeOra: 200,
      inceput: ora("2026-07-10T15:00:00+03:00"),
      sfarsit: ora("2026-07-10T17:00:00+03:00"),
      oras: "Timișoara",
      optiuni: [vestiar, mingi],
      alese: ["v"],
    });
    expect(p.linii.map((l) => l.id)).toEqual(["v"]);
    expect(p.total).toBe(420);
  });

  it("opțiunea pe oră se înmulțește cu orele, cea pe rezervare o singură dată", () => {
    const p = calculeazaPretul({
      pretPeOra: 100,
      inceput: ora("2026-07-10T15:00:00+03:00"),
      sfarsit: ora("2026-07-10T18:00:00+03:00"),
      oras: "Timișoara",
      optiuni: [vestiar, mingi],
      alese: ["v", "m"],
    });
    expect(p.linii.find((l) => l.id === "m")?.total).toBe(15);
    expect(p.linii.find((l) => l.id === "v")?.total).toBe(20);
    expect(p.total).toBe(335);
  });

  it("încălzirea balonului se adaugă singură doar în sezonul rece", () => {
    const iarna = calculeazaPretul({
      pretPeOra: 100,
      inceput: ora("2026-01-15T10:00:00+02:00"),
      sfarsit: ora("2026-01-15T12:00:00+02:00"),
      oras: "Cluj-Napoca",
      optiuni: [balon],
      alese: [],
    });
    expect(iarna.linii[0]).toMatchObject({ id: "b", unitati: 2, total: 160, automat: true });

    const vara = calculeazaPretul({
      pretPeOra: 100,
      inceput: ora("2026-07-15T10:00:00+03:00"),
      sfarsit: ora("2026-07-15T12:00:00+03:00"),
      oras: "Cluj-Napoca",
      optiuni: [balon],
      alese: ["b"],
    });
    expect(vara.linii).toHaveLength(0);
  });

  it("sezonul rece se citește în ora României, nu în fusul serverului", () => {
    // 30 septembrie 23:30 UTC = 1 octombrie 02:30 la noi: deja sezon rece.
    expect(esteSezonRece(new Date("2026-09-30T23:30:00Z"))).toBe(true);
    expect(esteSezonRece(new Date("2026-09-30T12:00:00Z"))).toBe(false);
    expect(esteSezonRece(new Date("2026-04-30T12:00:00Z"))).toBe(true);
    expect(esteSezonRece(new Date("2026-05-01T12:00:00Z"))).toBe(false);
  });
});
