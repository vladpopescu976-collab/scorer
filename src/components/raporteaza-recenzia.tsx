"use client";

import { useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { toast } from "sonner";

import { raporteazaRecenzie } from "@/lib/actions/reviews";

/**
 * „Raportează” lângă o recenzie. Fără cont, butonul nu apare: raportările
 * anonime s-ar putea folosi ca să ascundă recenziile negative.
 */
export function RaporteazaRecenzia({ reviewId }: { reviewId: string }) {
  const [trimisa, setTrimisa] = useState(false);
  const [isPending, startTransition] = useTransition();

  function raporteaza() {
    if (!window.confirm("Raportezi această recenzie ca nepotrivită?")) return;
    startTransition(async () => {
      const r = await raporteazaRecenzie(reviewId);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setTrimisa(true);
      toast.success(r.data.ascunsa ? "Mulțumim. Recenzia a fost ascunsă." : "Mulțumim, am primit raportarea.");
    });
  }

  if (trimisa) {
    return <span className="ml-auto text-[11.5px] text-muted-foreground">Raportată</span>;
  }

  return (
    <button
      type="button"
      onClick={raporteaza}
      disabled={isPending}
      title="Raportează o recenzie nepotrivită"
      className="ml-auto flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
    >
      <Flag className="h-3 w-3" />
      Raportează
    </button>
  );
}
