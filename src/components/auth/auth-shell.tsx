import Link from "next/link";
import { SemnScorer } from "@/components/semn-scorer";

/**
 * Fundalul și logo-ul paginilor de autentificare. Culorile sunt cele ale
 * temei (`primary`, `accent`), deci se schimbă singure în modul întunecat.
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    // Pe calculator: în stânga un card verde încadrat, ca antetele de pe site,
    // în dreapta formularul. Pe telefon rămâne doar formularul, centrat.
    <div className="relative flex flex-1 lg:grid lg:grid-cols-2">
      <aside className="relative m-3 mr-0 hidden h-[calc(100dvh-1.5rem)] flex-col justify-between overflow-hidden rounded-[40px] bg-[radial-gradient(120%_120%_at_0%_0%,#17543A_0%,#0B2A1C_50%,#07160F_100%)] p-12 text-[#F3EFE6] shadow-[0_24px_60px_-30px_rgba(7,22,15,0.65)] lg:sticky lg:top-3 lg:flex">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[200px] rotate-[-24deg] bg-gradient-to-b from-[#F3EFE6]/[0.12] to-transparent blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -left-16 bottom-10 h-72 w-72 rounded-full bg-[#7BD389]/10 blur-3xl" />
        <Link href="/" aria-label="Scorer, pagina principală" className="relative flex w-fit items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-white/10 ring-1 ring-inset ring-white/20">
            <SemnScorer className="h-6 w-6" />
          </span>
          <span className="text-[17px] font-semibold tracking-tight">Scorer</span>
        </Link>
        <div className="relative">
          <h2 className="text-[3rem] font-semibold leading-[1.02] tracking-[-0.04em]">
            Rezervă terenul.
            <br />
            <span className="font-display font-normal italic text-[#F3EFE6]/60">Restul e joc.</span>
          </h2>
          <p className="mt-5 max-w-sm text-[16px] leading-relaxed text-[#F3EFE6]/65">
            Orele libere ale terenurilor din orașul tău, rezervate în câteva secunde.
          </p>
        </div>
        <ul className="relative space-y-3 text-[14.5px] text-[#F3EFE6]/80">
          {["Orele libere, în timp real", "Răspuns rapid de la proprietar", "Coechipieri pentru meciuri"].map((t) => (
            <li key={t} className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7BD389]" />
              {t}
            </li>
          ))}
        </ul>
      </aside>

      <div className="relative flex flex-1 items-center justify-center px-4 py-10">
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <span className="auth-blob absolute -left-24 top-[4%] h-[420px] w-[420px] rounded-full bg-primary/20 blur-[90px]" />
          <span
            className="auth-blob absolute -right-24 bottom-[2%] h-[480px] w-[480px] rounded-full bg-accent blur-[90px]"
            style={{ animationDelay: "-6s" }}
          />
          <span
            className="auth-blob absolute left-[42%] top-[48%] h-[300px] w-[300px] rounded-full bg-primary/10 blur-[80px]"
            style={{ animationDelay: "-11s" }}
          />
        </div>

        <div className="w-full max-w-lg space-y-6">
          <Link href="/" aria-label="Scorer, pagina principală" className="flex justify-center lg:hidden">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0E6B3A] to-[#2FA560] text-white shadow-lg shadow-primary/30 ring-4 ring-background/70">
              <SemnScorer className="h-9 w-9" />
            </span>
          </Link>
          {children}
        </div>
      </div>
    </div>
  );
}

/** Suprafața de sticlă pe care stau formularele. */
export const CARD_AUTH =
  "rounded-3xl border border-white/60 bg-card/75 shadow-xl shadow-primary/10 backdrop-blur-xl dark:border-white/10 [&_[data-slot=input]]:h-12 [&_[data-slot=input]]:rounded-xl [&_[data-slot=input]]:border-border/80 [&_[data-slot=input]]:bg-background/80 [&_[data-slot=input]]:text-base [&_[data-slot=input]]:shadow-xs [&_[data-slot=input]]:placeholder:text-muted-foreground/70 sm:[&_[data-slot=input]]:text-[15px] [&_[data-slot=input]:not([data-cu-icon])]:px-4 [&_[data-slot=form-item]]:gap-2.5 [&_[data-slot=form-label]]:text-[15px] [&_[data-slot=form-label]]:font-medium [&_[data-slot=form-description]]:text-[13.5px] [&_[data-slot=form-message]]:text-[13.5px] [&_[data-slot=form-description]]:leading-relaxed [&_[data-slot=card-content]]:px-6 sm:[&_[data-slot=card-content]]:px-8";
