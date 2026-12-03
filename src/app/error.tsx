"use client";

import { useEffect } from "react";

import { PaginaEroare } from "@/components/pagina-eroare";

/** O eroare la încărcarea unei pagini: mesaj în română și „Încearcă din nou”. */
export default function Eroare({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <PaginaEroare
      titlu="Ceva n-a mers"
      accent="de data asta."
      text="Pagina nu s-a putut încărca. De obicei ajută o nouă încercare peste câteva secunde."
      reincearca={reset}
    />
  );
}
