import type { Metadata } from "next";

import { PaginaEroare } from "@/components/pagina-eroare";

export const metadata: Metadata = { title: "Pagina nu există · Scorer" };

export default function NotFound() {
  return (
    <PaginaEroare
      cod="404"
      titlu="Pagina asta"
      accent="nu există."
      text="Poate linkul e greșit sau terenul nu mai e disponibil. Caută alt teren sau întoarce-te la pagina principală."
    />
  );
}
