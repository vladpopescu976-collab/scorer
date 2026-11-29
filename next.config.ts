import type { NextConfig } from "next";

const dezvoltare = process.env.NODE_ENV !== "production";

// Content-Security-Policy: de unde are voie pagina să încarce lucruri.
// - scripturi și stiluri doar de pe site; Next pune scripturi inline pentru
//   hidratare, deci 'unsafe-inline' rămâne (fără nonce pe fiecare cerere);
//   în dezvoltare, reîncărcarea la cald cere și 'unsafe-eval' și websocket.
// - pozele pot veni de oriunde prin https: proprietarii pun linkuri externe.
// - formularele pot trimite doar la site și la Google/Apple (conectarea socială
//   redirecționează acolo după trimitere).
// - frame-ancestors 'none': nimeni nu poate încadra site-ul într-un iframe
//   (clickjacking pe rezervare sau conectare).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dezvoltare ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self'${dezvoltare ? " ws: wss:" : ""}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com https://appleid.apple.com",
  "frame-ancestors 'none'",
].join("; ");

const anteteSecuritate = [
  { key: "Content-Security-Policy", value: csp },
  // Pentru browserele vechi, care nu cunosc frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  // Fișierele se interpretează doar după tipul declarat (o „poză” nu poate rula ca pagină).
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Site-ul nu folosește camera, microfonul sau locația: le oprim de tot.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  // Fără „X-Powered-By: Next.js”: nu spunem tuturor pe ce rulează site-ul.
  poweredByHeader: false,
  images: {
    // Pozele pot veni din bucket-ul propriu (servite prin /api/poze, care
    // pune deja cache de un an) sau dintr-un link extern adaugat de
    // proprietar, deci acceptam orice host https.
    remotePatterns: [{ protocol: "https", hostname: "**" }],
    // Optimizatorul Next (/_next/image) nu se incarca pe runtime-ul Vercel
    // cu Next 16.3 ("Cannot find module .next/server/pages/_next/image.js"),
    // ceea ce rupea toate pozele. Le servim direct, fara redimensionare.
    unoptimized: true,
  },
  async headers() {
    return [{ source: "/:path*", headers: anteteSecuritate }];
  },
};

export default nextConfig;
