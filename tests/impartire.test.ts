import { describe, expect, it } from "vitest";

import { calculeazaPartile, lei, oreDeStrans } from "@/lib/impartire-calcul";

describe("split the bill", () => {
  it("împarte exact când suma se împarte la număr", () => {
    expect(calculeazaPartile(400, 5)).toEqual({ sumaParte: 80, parteaOrganizatorului: 80 });
  });

  it("rotunjește partea prietenilor în sus, iar organizatorul acoperă restul", () => {
    const { sumaParte, parteaOrganizatorului } = calculeazaPartile(100, 3);
    expect(sumaParte).toBe(33.34);
    expect(parteaOrganizatorului).toBe(33.32);
    // Totalul strâns e exact suma rezervării, nici un ban în plus sau în minus.
    expect(Math.round((sumaParte * 2 + parteaOrganizatorului) * 100) / 100).toBe(100);
  });

  it("partea organizatorului nu iese niciodată negativă", () => {
    for (let parti = 2; parti <= 30; parti++) {
      for (const total of [1, 7, 99.99, 150, 333, 1000.01]) {
        const { sumaParte, parteaOrganizatorului } = calculeazaPartile(total, parti);
        expect(parteaOrganizatorului).toBeGreaterThanOrEqual(0);
        expect(sumaParte * (parti - 1) + parteaOrganizatorului).toBeGreaterThanOrEqual(total - 0.011);
      }
    }
  });

  it("timpul de strâns banii depinde de cât de devreme rezervi", () => {
    expect(oreDeStrans(11.9)).toBeNull();
    expect(oreDeStrans(12)).toBe(1);
    expect(oreDeStrans(23.9)).toBe(1);
    expect(oreDeStrans(24)).toBe(6);
    expect(oreDeStrans(35.9)).toBe(6);
    expect(oreDeStrans(36)).toBe(12);
    expect(oreDeStrans(200)).toBe(12);
  });

  it("scrie sumele în lei ca în România", () => {
    expect(lei(15)).toBe("15");
    expect(lei(14.17)).toBe("14,17");
    expect(lei(14.5)).toBe("14,50");
  });
});
