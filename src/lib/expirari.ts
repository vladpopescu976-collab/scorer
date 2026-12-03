import { expiraImpartirile } from "@/lib/impartire-plata";
import { expiraRezervarile } from "@/lib/rezervari-expirate";

/**
 * Toate expirările, pentru sarcina programată (/api/cron/expirari): cererile
 * neconfirmate până la ora lor, mutările propuse rămase fără răspuns și
 * split the bill-urile cu termenul trecut (care anunță și „Anunță-mă”).
 *
 * Fără ea, toate acestea se întâmplau doar când cineva deschidea o pagină:
 * noaptea, o oră rămânea ținută degeaba până dimineața.
 */
export async function ruleazaExpirarile(): Promise<{ rezervari: number; impartiri: number }> {
  const rezervari = await expiraRezervarile();
  // expiraImpartirile ia câte 50 odată; câteva treceri golesc și o zi aglomerată.
  let impartiri = 0;
  for (let i = 0; i < 10; i++) {
    const anulate = await expiraImpartirile();
    impartiri += anulate;
    if (anulate === 0) break;
  }
  return { rezervari, impartiri };
}

let ultimaRulare = 0;

/**
 * Pentru cererile foarte dese (notificările, la fiecare minut de la fiecare
 * utilizator): expirările rulează cel mult o dată pe minut pe server, nu la
 * fiecare cerere. Restul le prinde sarcina programată.
 */
export async function expiraImpartirileRar(): Promise<void> {
  const acum = Date.now();
  if (acum - ultimaRulare < 60_000) return;
  ultimaRulare = acum;
  await expiraImpartirile().catch(() => 0);
}
