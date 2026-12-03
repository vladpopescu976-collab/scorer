"use client";

import "./globals.css";

import { PaginaEroare } from "@/components/pagina-eroare";

/**
 * Eroare chiar în structura site-ului (layout-ul principal): înlocuiește tot
 * documentul, deci își pune singură <html> și <body>.
 */
export default function EroareGlobala({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ro">
      <body>
        <PaginaEroare
          titlu="Scorer nu s-a putut"
          accent="încărca."
          text="A apărut o problemă neașteptată. Încearcă din nou peste câteva secunde."
          reincearca={reset}
        />
      </body>
    </html>
  );
}
