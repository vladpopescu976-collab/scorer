import { cereAutentificare, eroare, eroareNeasteptata, raspuns } from "@/lib/api/raspuns";
import { ActionError } from "@/lib/actions/result";
import { raporteazaRecenzia } from "@/lib/raportari-recenzii";

export const maxDuration = 60;

/** Raportează o recenzie nepotrivită. La mai multe raportări diferite, recenzia se ascunde. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { eroare: refuz, sesiune } = await cereAutentificare(request);
    if (refuz) return refuz;
    const { id } = await params;
    return raspuns(await raporteazaRecenzia(id, sesiune.userId));
  } catch (error) {
    if (error instanceof ActionError) return eroare(error.message, 422);
    return eroareNeasteptata("raporteaza-recenzie", error);
  }
}
