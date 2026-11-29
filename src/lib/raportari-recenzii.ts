import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { ActionError } from "@/lib/actions/result";
import { RAPORTARI_PENTRU_ASCUNDERE } from "@/lib/moderare";

/**
 * Raportează o recenzie nepotrivită. Fiecare om raportează o singură dată; la
 * RAPORTARI_PENTRU_ASCUNDERE raportări diferite, recenzia se ascunde public
 * (proprietarul o vede în continuare în panou).
 */
export async function raporteazaRecenzia(reviewId: string, userId: string): Promise<{ ascunsa: boolean }> {
  const recenzie = await prisma.review.findUnique({ where: { id: reviewId }, select: { authorId: true, ascunsa: true } });
  if (!recenzie) throw new ActionError("Recenzia nu a fost găsită.");
  if (recenzie.authorId === userId) throw new ActionError("Nu îți poți raporta propria recenzie.");
  if (recenzie.ascunsa) return { ascunsa: true };

  try {
    await prisma.raportRecenzie.create({ data: { reviewId, userId } });
  } catch (error) {
    // A mai raportat-o: nu se numără de două ori.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
  }

  const raportari = await prisma.raportRecenzie.count({ where: { reviewId } });
  if (raportari >= RAPORTARI_PENTRU_ASCUNDERE) {
    await prisma.review.update({ where: { id: reviewId }, data: { ascunsa: true } });
    return { ascunsa: true };
  }
  return { ascunsa: false };
}
