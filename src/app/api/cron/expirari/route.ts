import { NextResponse } from "next/server";

import { ruleazaExpirarile } from "@/lib/expirari";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Sarcina programată (Vercel Cron, din vercel.json): închide cererile și
 * split the bill-urile expirate chiar dacă nimeni nu deschide site-ul.
 *
 * Vercel trimite „Authorization: Bearer <CRON_SECRET>”. Fără CRON_SECRET setat,
 * ruta refuză orice cerere: altfel oricine ar putea-o porni de oricâte ori.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Neautorizat." }, { status: 401 });
  }
  try {
    const rezultat = await ruleazaExpirarile();
    return NextResponse.json({ ok: true, ...rezultat });
  } catch (error) {
    console.error("Expirările programate au eșuat:", error);
    return NextResponse.json({ error: "Expirările au eșuat." }, { status: 500 });
  }
}
