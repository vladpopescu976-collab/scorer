"use client";

import { useEffect, useState } from "react";
import { Timer, Users } from "lucide-react";

import { cn } from "@/lib/utils";

export type ImpartireProprietar = {
  numarParti: number;
  platite: number;
  /** Cât s-a strâns până acum, în lei. */
  strans: number;
  /** „STRANGE”, „COMPLETA”, „ESUATA” sau „ANULATA”. */
  stare: string;
  termen: Date | string;
};

const STIL: Record<string, { text: string; bara: string; fundal: string; eticheta: (i: ImpartireProprietar) => string }> = {
  STRANGE: {
    text: "text-amber-700",
    bara: "bg-amber-500",
    fundal: "bg-amber-50 ring-amber-200/70",
    eticheta: (i) => `${i.platite} din ${i.numarParti} au plătit`,
  },
  COMPLETA: { text: "text-primary", bara: "bg-primary", fundal: "bg-primary/[0.06] ring-primary/15", eticheta: () => "Plătit integral" },
  ESUATA: { text: "text-rose-700", bara: "bg-rose-500", fundal: "bg-rose-50 ring-rose-200/70", eticheta: () => "Banii nu s-au strâns" },
  ANULATA: { text: "text-muted-foreground", bara: "bg-neutral-400", fundal: "bg-muted ring-black/5", eticheta: () => "Oprit de organizator" },
};

function lei(suma: number) {
  return suma.toLocaleString("ro-RO", { maximumFractionDigits: 2 });
}

function timpRamas(termen: Date, acum: Date) {
  const secunde = Math.floor((termen.getTime() - acum.getTime()) / 1000);
  if (secunde <= 0) return "Timpul pentru plată s-a terminat";
  const ore = Math.floor(secunde / 3600);
  const minute = Math.floor((secunde % 3600) / 60);
  if (ore >= 24) return `Mai au ${Math.floor(ore / 24)} z ${ore % 24} h să plătească`;
  if (ore > 0) return `Mai au ${ore} h ${minute} min să plătească`;
  return `Mai au ${Math.max(minute, 1)} min să plătească`;
}

/**
 * Split the bill, pentru proprietar: cât s-a strâns din notă, cât mai lipsește
 * și cât timp mai au jucătorii. Timpul se actualizează în fiecare minut.
 */
export function ProgresImpartire({
  impartire,
  total,
  className,
}: {
  impartire: ImpartireProprietar;
  total: number;
  className?: string;
}) {
  // Ora curentă doar în browser: pe server ar ieși alt minut și HTML-ul n-ar mai corespunde.
  const [acum, setAcum] = useState<Date | null>(null);
  useEffect(() => {
    const prima = setTimeout(() => setAcum(new Date()), 0);
    const ceas = setInterval(() => setAcum(new Date()), 60_000);
    return () => {
      clearTimeout(prima);
      clearInterval(ceas);
    };
  }, []);

  const stil = STIL[impartire.stare] ?? STIL.STRANGE;
  const strans = Math.min(impartire.strans, total);
  const rest = Math.max(0, total - strans);
  const seStrange = impartire.stare === "STRANGE";
  const procent = total > 0 ? Math.round((strans / total) * 100) : 0;

  return (
    <div className={cn("rounded-xl p-2.5 ring-1 ring-inset", stil.fundal, className)}>
      <p className={cn("flex items-center gap-1.5 text-[11.5px] font-semibold", stil.text)}>
        <Users className="h-3.5 w-3.5" />
        Split the bill · {stil.eticheta(impartire)}
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.07]">
        <div className={cn("h-full rounded-full transition-[width]", stil.bara)} style={{ width: `${procent}%` }} />
      </div>
      <p className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-[11.5px]">
        <span className="text-muted-foreground">
          Strâns <span className="font-semibold text-foreground tabular-nums">{lei(strans)} din {lei(total)} RON</span>
        </span>
        {seStrange && rest > 0 && <span className={cn("font-semibold tabular-nums", stil.text)}>mai sunt {lei(rest)} RON</span>}
      </p>
      {seStrange && acum && (
        <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
          <Timer className="h-3 w-3" />
          {timpRamas(new Date(impartire.termen), acum)}
        </p>
      )}
    </div>
  );
}
