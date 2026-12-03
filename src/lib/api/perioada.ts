/**
 * Perioada cerută de aplicație (`?de=…&pana=…`, date ISO), pentru calendar și
 * liste: doar intervalele care o ating, nu tot istoricul contului.
 *
 * Fără parametri (aplicația veche), filtrul e gol și răspunsul rămâne cel de
 * dinainte, cu tot.
 */
export function filtruPerioada(request: Request): { startTime?: { lt: Date }; endTime?: { gt: Date } } {
  const parametri = new URL(request.url).searchParams;
  const de = data(parametri.get("de"));
  const pana = data(parametri.get("pana"));
  return {
    ...(pana ? { startTime: { lt: pana } } : {}),
    ...(de ? { endTime: { gt: de } } : {}),
  };
}

function data(text: string | null): Date | null {
  if (!text) return null;
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? null : d;
}
