import { describe, expect, it } from "vitest";

import { continutNepotrivit } from "@/lib/moderare";
import { cerinteParola } from "@/lib/parola-sigura";

describe("filtrul de limbaj", () => {
  it("prinde înjurăturile, și scrise ocolit", () => {
    expect(continutNepotrivit("ce cacat de teren")).toBe(true);
    expect(continutNepotrivit("MUIEEE")).toBe(true);
    expect(continutNepotrivit("p1zda")).toBe(true);
  });

  it("lasă în pace cuvintele normale care seamănă", () => {
    expect(continutNepotrivit("Teren bun de futsal, păcat de vestiare")).toBe(false);
    expect(continutNepotrivit("Am refutat argumentul")).toBe(false);
    expect(continutNepotrivit("")).toBe(false);
  });
});

describe("parolele", () => {
  const obligatoriiNeindeplinite = (parola: string, nume = "", email = "") =>
    cerinteParola(parola, nume, email).filter((c) => c.obligatorie && !c.indeplinita);

  it("o parolă lungă și neobișnuită trece", () => {
    expect(obligatoriiNeindeplinite("Gazon-verde-2026!")).toHaveLength(0);
  });

  it("parolele scurte, frecvente sau cu numele tău nu trec", () => {
    expect(obligatoriiNeindeplinite("scurta1")).not.toHaveLength(0);
    expect(obligatoriiNeindeplinite("parola12345")).not.toHaveLength(0);
    expect(obligatoriiNeindeplinite("andreipop2026x", "Andrei Pop", "andrei@exemplu.ro")).not.toHaveLength(0);
  });
});
