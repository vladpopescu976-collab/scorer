// Culoarea unui bloc din calendar spune de unde vine ora ocupată, nu în ce
// stare e. Proprietarul care se uită la zi vrea întâi să știe pe cine are în
// față: un client venit de pe site, unul care a sunat, sau propriul eveniment.

export type FelInterval = "site" | "telefon" | "privat" | "impartire";

export type StilInterval = {
  eticheta: string;
  /** Fundalul blocului, în temă deschisă și întunecată. */
  fundal: string;
  /** Dunga groasă din stânga. */
  margine: string;
  text: string;
  /** Bulina din legendă. */
  bulina: string;
};

export const FEL_INTERVAL: Record<FelInterval, StilInterval> = {
  site: {
    eticheta: "Rezervare pe site",
    fundal: "bg-primary/10 dark:bg-[#7BD389]/10",
    margine: "border-[#2FA560]",
    text: "text-primary dark:text-[#7BD389]",
    bulina: "bg-primary/100",
  },
  telefon: {
    eticheta: "Comandă telefonică",
    fundal: "bg-blue-50 dark:bg-blue-500/10",
    margine: "border-blue-500",
    text: "text-blue-700 dark:text-blue-400",
    bulina: "bg-blue-500",
  },
  privat: {
    eticheta: "Eveniment privat sau repetat",
    fundal: "bg-violet-50 dark:bg-violet-500/10",
    margine: "border-violet-500",
    text: "text-violet-700 dark:text-violet-400",
    bulina: "bg-violet-500",
  },
  impartire: {
    eticheta: "Split the bill",
    fundal: "bg-amber-50 dark:bg-amber-500/10",
    margine: "border-amber-400",
    text: "text-amber-800 dark:text-amber-300",
    bulina: "bg-amber-400",
  },
};

/** Cererea la care proprietarul încă n-a răspuns: roșie, să sară în ochi. */
export const STIL_DE_CONFIRMAT: StilInterval = {
  eticheta: "De confirmat",
  fundal: "bg-rose-50 dark:bg-rose-500/10",
  margine: "border-rose-500",
  text: "text-rose-700 dark:text-rose-400",
  bulina: "bg-rose-500",
};

/** Cum arată o rezervare care nu mai e activă: anulată, respinsă, expirată. */
export const STIL_INACTIV: StilInterval = {
  eticheta: "Anulată sau respinsă",
  fundal: "bg-muted",
  margine: "border-muted-foreground/50",
  text: "text-muted-foreground",
  bulina: "bg-muted-foreground/50",
};

/**
 * Haşura peste o rezervare la care proprietarul încă nu a răspuns. Culoarea
 * rămâne a sursei, ca să nu se piardă de unde vine ora; haşura adaugă
 * informația că mai e ceva de făcut.
 */
export const HASURA_IN_ASTEPTARE =
  "repeating-linear-gradient(45deg, rgba(100,116,139,0.16) 0 5px, transparent 5px 10px)";

/**
 * O blocare cu nume de client e o oră luată la telefon; fără nume, e
 * evenimentul propriu al proprietarului (mentenanță, turneu, chirie privată).
 * Ora blocată pe mai multe zile (o serie, „în fiecare marți”) e tot mov, ca
 * evenimentele private, chiar dacă are un client.
 */
export function felBlocare(clientName: string | null | undefined, serieId?: string | null): FelInterval {
  if (serieId) return "privat";
  return clientName?.trim() ? "telefon" : "privat";
}

/** O rezervare de pe site e verde; cu nota împărțită (split the bill), galbenă. */
export function felRezervare(areImpartire: boolean): FelInterval {
  return areImpartire ? "impartire" : "site";
}
