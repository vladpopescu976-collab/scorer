import type { MetadataRoute } from "next";

import { URL_SITE } from "@/lib/site";

/** Motoarele de căutare indexează paginile publice, nu panoul, contul sau API-ul. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/dashboard/",
        "/contul-meu",
        "/autentificare",
        "/dupa-autentificare",
        "/confirma-email",
        "/parola-noua",
        "/parola-uitata",
        "/rezervarea-mea",
        "/rezervarile-mele",
        "/favorite",
        "/imparte/",
      ],
    },
    sitemap: `${URL_SITE}/sitemap.xml`,
  };
}
