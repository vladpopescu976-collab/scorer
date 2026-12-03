import type { MetadataRoute } from "next";

import { prisma } from "@/lib/prisma";
import { listaPagini } from "@/lib/pagini";
import { URL_SITE } from "@/lib/site";

// Lista terenurilor se schimbă des: o refacem cel mult o dată pe oră.
export const revalidate = 3600;

/** Paginile publice și fiecare teren activ, ca Google să le găsească pe toate. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const terenuri = await prisma.field
    .findMany({ where: { isActive: true }, select: { id: true, updatedAt: true } })
    .catch(() => []);

  return [
    { url: `${URL_SITE}/`, changeFrequency: "daily", priority: 1 },
    { url: `${URL_SITE}/cauta-terenuri`, changeFrequency: "daily", priority: 0.9 },
    { url: `${URL_SITE}/gaseste-meci`, changeFrequency: "daily", priority: 0.6 },
    ...listaPagini().map((slug) => ({ url: `${URL_SITE}/pagini/${slug}`, priority: 0.3 })),
    ...terenuri.map((t) => ({
      url: `${URL_SITE}/terenuri/${t.id}`,
      lastModified: t.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
