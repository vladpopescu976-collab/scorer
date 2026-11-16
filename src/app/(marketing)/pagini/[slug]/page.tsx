import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AntetPagina } from "@/components/antet-pagina";
import { PAGINI, listaPagini } from "@/lib/pagini";

export const maxDuration = 60;

export function generateStaticParams() {
  return listaPagini().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const pagina = PAGINI[slug];
  return { title: pagina ? `${pagina.titlu} — Scorer` : "Scorer" };
}

export default async function PaginaStatica({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pagina = PAGINI[slug];
  if (!pagina) notFound();

  return (
    <>
      <AntetPagina
        eticheta="Scorer"
        titlu={pagina.titlu}
        descriere={pagina.actualizat ? `Ultima actualizare: ${pagina.actualizat}` : undefined}
      />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-14 lg:px-8">
        {/* Cuprinsul, fix în stânga pe calculator: textul nu mai stă singur, îngust, în mijloc. */}
        <nav aria-label="Cuprins" className="hidden lg:block">
          <div className="sticky top-24 space-y-1 rounded-3xl border border-black/[0.06] bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.08)]">
            <p className="px-2 pb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Cuprins</p>
            {pagina.sectiuni.map((sectiune, i) => (
              <a
                key={sectiune.titlu}
                href={`#s${i}`}
                className="block rounded-xl px-2 py-1.5 text-[13.5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {sectiune.titlu}
              </a>
            ))}
          </div>
        </nav>
      <div className="max-w-3xl space-y-8">
        {pagina.sectiuni.map((sectiune, i) => (
          <section key={sectiune.titlu} id={`s${i}`} className="scroll-mt-24">
            <h2 className="text-lg font-semibold">{sectiune.titlu}</h2>
            <div className="mt-2 space-y-3">
              {sectiune.paragrafe.map((text, i) => (
                <p key={i} className="text-[15px] leading-relaxed text-muted-foreground">
                  {text}
                </p>
              ))}
              {sectiune.lista && (
                <ul className="mt-2 space-y-1.5">
                  {sectiune.lista.map((item) => (
                    <li
                      key={item}
                      className="flex gap-2 text-[15px] leading-relaxed text-muted-foreground"
                    >
                      <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ))}
      </div>
      </div>
    </>
  );
}
