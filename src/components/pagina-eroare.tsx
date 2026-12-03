import Link from "next/link";

import { SemnScorer } from "@/components/semn-scorer";

/**
 * Paginile de eroare ale site-ului (404 și „ceva n-a mers”), în română și în
 * stilul Scorer, cu drum mai departe. Înainte apăreau cele implicite ale
 * Next.js, în engleză, fără niciun buton.
 */
export function PaginaEroare({
  cod,
  titlu,
  accent,
  text,
  reincearca,
}: {
  cod?: string;
  titlu: string;
  accent: string;
  text: string;
  /** Doar pentru erori: încarcă din nou partea care a eșuat. */
  reincearca?: () => void;
}) {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[radial-gradient(900px_500px_at_50%_0%,#174D30,#07160F)] px-6 py-16 text-[#F3EFE6]">
      <div className="flex max-w-md flex-col items-center text-center">
        <SemnScorer className="h-12 w-12" />
        {cod && (
          <p className="mt-8 font-mono text-[13px] font-semibold tracking-[0.3em] text-[#7BD389]">{cod}</p>
        )}
        <h1 className="mt-3 text-[34px] font-semibold leading-tight tracking-[-0.02em] sm:text-[40px]">
          {titlu} <span className="font-display font-normal italic text-[#F3EFE6]/65">{accent}</span>
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-[#F3EFE6]/70">{text}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {reincearca && (
            <button
              type="button"
              onClick={reincearca}
              className="rounded-full bg-[#F3EFE6] px-5 py-2.5 text-[14px] font-semibold text-[#0B2A1C] transition-opacity hover:opacity-90"
            >
              Încearcă din nou
            </button>
          )}
          <Link
            href="/cauta-terenuri"
            className={
              reincearca
                ? "rounded-full px-5 py-2.5 text-[14px] font-semibold text-[#F3EFE6] ring-1 ring-inset ring-white/25 transition-colors hover:bg-white/10"
                : "rounded-full bg-[#F3EFE6] px-5 py-2.5 text-[14px] font-semibold text-[#0B2A1C] transition-opacity hover:opacity-90"
            }
          >
            Caută terenuri
          </Link>
          <Link
            href="/"
            className="rounded-full px-5 py-2.5 text-[14px] font-semibold text-[#F3EFE6] ring-1 ring-inset ring-white/25 transition-colors hover:bg-white/10"
          >
            Pagina principală
          </Link>
        </div>
      </div>
    </main>
  );
}
