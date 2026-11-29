/**
 * Moderarea textului scris de utilizatori (recenzii și răspunsurile la ele).
 *
 * Nu e un filtru perfect: prinde înjurăturile obișnuite, scrise cu sau fără
 * diacritice, cu majuscule sau cu litere repetate („muiee”). Ce scapă se
 * poate raporta: o recenzie raportată de mai multe persoane se ascunde.
 */

/** De câte raportări diferite e nevoie ca o recenzie să fie ascunsă. */
export const RAPORTARI_PENTRU_ASCUNDERE = 3;

// Rădăcini de cuvinte, pe text fără diacritice. Fiecare se potrivește doar ca
// început de cuvânt, ca „cacat” să nu prindă „pacat” sau „fut” să nu prindă „refuta”.
const RADACINI = [
  "muie",
  "pula",
  "pule",
  "pulii",
  "pizd",
  // „fut”, dar nu „futsal” (sportul).
  "fut(?!sal)",
  "fute",
  "futu",
  "cacat",
  "curva",
  "curve",
  "coaie",
  "labagi",
  "bulang",
  "poponar",
  "sugaci",
  "fuck",
  "shit",
  "bitch",
  "cunt",
  "whore",
];

function normalizeaza(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    // Literele repetate de mai mult de două ori („muieee”) devin una singură.
    .replace(/(\p{L})\1{2,}/gu, "$1")
    // Cifrele folosite în loc de litere („p1zda”, „c4cat”).
    .replace(/1/g, "i")
    .replace(/4/g, "a")
    .replace(/3/g, "e")
    .replace(/0/g, "o");
}

const TIPAR = new RegExp(`(^|[^\\p{L}])(${RADACINI.join("|")})`, "u");

/** Adevărat dacă textul conține limbaj vulgar. */
export function continutNepotrivit(text: string | null | undefined): boolean {
  if (!text) return false;
  const curat = normalizeaza(text);
  // Și varianta cu literele dublate reduse la una („muiie” devine „muie”).
  const faraDubluri = curat.replace(/(\p{L})\1+/gu, "$1");
  return TIPAR.test(curat) || TIPAR.test(faraDubluri);
}

export const MESAJ_NEPOTRIVIT =
  "Textul conține limbaj nepotrivit. Reformulează-l, te rugăm, fără înjurături.";
