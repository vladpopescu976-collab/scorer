/**
 * Adresa publică a site-ului, pentru linkuri absolute (metadate, sitemap,
 * imaginea la distribuire). Pe Vercel, VERCEL_PROJECT_PRODUCTION_URL e pus
 * automat și devine singur domeniul final când îl legi de proiect; local
 * rămâne localhost. NEXT_PUBLIC_SITE_URL o suprascrie, dacă vrei altceva.
 */
export const URL_SITE = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000")
).replace(/\/$/, "");
