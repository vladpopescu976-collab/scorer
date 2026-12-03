"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarCheck2,
  CalendarDays,
  CalendarX,
  Clock3,
  Coins,
  Gauge,
  Hourglass,
  Globe,
  Lock,
  Maximize2,
  Minimize2,
  Phone,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { ProgresImpartire, type ImpartireProprietar } from "@/components/dashboard/progres-impartire";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { RescheduleDialog } from "@/components/dashboard/reschedule-dialog";
import { EditSlotDialog } from "@/components/dashboard/edit-slot-dialog";
import { BlockSlotDialog } from "@/components/dashboard/block-slot-dialog";
import { DayHeatPicker } from "@/components/dashboard/day-heat-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { unblockSeries, unblockSlot } from "@/lib/actions/blocked-slots";
import { aziInRomania, clockInAppZone, dayRangeInAppZone, toDateInput, toTimeInput, ziCaText } from "@/lib/datetime";
import { sportMeta } from "@/lib/sports";
import { clientulRezervarii } from "@/lib/client-rezervare";
import {
  felBlocare,
  felRezervare,
  FEL_INTERVAL,
  STIL_DE_CONFIRMAT,
  STIL_INACTIV,
  type FelInterval,
} from "@/lib/interval-calendar";
import {
  filtreazaTerenuri,
  SelectorSportTeren,
  TOATE,
} from "@/components/dashboard/selector-sport-teren";
import type { BookingStatus, SportType } from "@prisma/client";
import { AntetPanou, CasetaVerde } from "@/components/antet-pagina";

/** Când niciun teren nu are program (n-ar trebui), grila arată 08–23. */
const ORA_START_IMPLICITA = 8;
const ORA_SFARSIT_IMPLICITA = 23;
const HOUR_HEIGHT = 56;

/** Rezervările care nu mai ocupă terenul se desenează stinse, nu colorate. */
const STATUS_ACTIV: BookingStatus[] = ["PENDING", "CONFIRMED", "RESCHEDULE_PROPOSED"];

const ICOANA_FEL: Record<FelInterval, typeof Globe> = {
  site: Globe,
  telefon: Phone,
  privat: Lock,
  impartire: Users,
};

type Booking = {
  id: string;
  status: BookingStatus;
  startTime: Date;
  endTime: Date;
  totalPrice: number;
  customer: { name: string } | null;
  guestName: string | null;
  guestPhone: string | null;
  field: { id: string; name: string };
  impartire?: ImpartireProprietar | null;
};

function hourOf(d: Date) {
  // Ora terenului (România), oricare ar fi fusul browserului.
  const { hour, minute } = clockInAppZone(d);
  return hour + minute / 60;
}
/**
 * Două feluri de date, care nu se amestecă:
 * - zilele calendarului din pagină (selectedDate, zilele săptămânii): `zi(d)`,
 *   din anul, luna și ziua lor;
 * - momentele (începutul unei rezervări, ora de acum): `ziMomentului(d)`, ziua
 *   lor în România.
 * Înainte, amândouă se citeau în fusul browserului: deschis din alt fus orar,
 * o rezervare de la 23:00 apărea în ziua următoare.
 */
const zi = ziCaText;
const ziMomentului = toDateInput;
/**
 * Așază intervalele care se suprapun unul lângă altul, pe benzi. Pe
 * săptămână, cu toate terenurile, o zi poate avea mai multe rezervări la
 * aceeași oră (pe terenuri diferite): altfel s-ar acoperi una pe alta.
 */
function aranjeazaPeBenzi(intervale: { id: string; start: number; end: number }[]) {
  const rezultat = new Map<string, { banda: number; benzi: number }>();
  const sortate = [...intervale].sort((a, b) => a.start - b.start || b.end - a.end);
  let grup: { id: string; end: number; banda: number }[] = [];
  let sfarsitGrup = -Infinity;
  const inchideGrup = () => {
    const benzi = Math.max(1, ...grup.map((g) => g.banda + 1));
    grup.forEach((g) => rezultat.set(g.id, { banda: g.banda, benzi }));
    grup = [];
  };
  for (const i of sortate) {
    if (i.start >= sfarsitGrup) {
      inchideGrup();
      sfarsitGrup = -Infinity;
    }
    const ocupate = new Set(grup.filter((g) => g.end > i.start).map((g) => g.banda));
    let banda = 0;
    while (ocupate.has(banda)) banda++;
    grup.push({ id: i.id, end: i.end, banda });
    sfarsitGrup = Math.max(sfarsitGrup, i.end);
  }
  inchideGrup();
  return rezultat;
}

/**
 * Terenele, mereu în aceeași ordine: după nume, cu numerele comparate ca
 * numere („Teren 5+1” înaintea lui „Teren 7+1”, „Teren 2” înaintea lui „Teren 10”).
 * Altfel ordinea venea din baza de date și același teren sărea dintr-o parte în alta.
 */
function ordoneazaTerenuri<T extends { name: string }>(terenuri: T[]): T[] {
  return [...terenuri].sort((a, b) => a.name.localeCompare(b.name, "ro", { numeric: true }));
}

/** „Juniorul BT — Teren 7+1” devine „Teren 7+1”: baza e aceeași pe toate coloanele. */
function numeColoana(nume: string) {
  const parte = nume.split(" — ").pop()?.trim();
  return parte || nume;
}

/** Pentru coloanele înguste: „Teren 7+1” devine „7+1”. */
function numeColoanaScurt(nume: string) {
  const coloana = numeColoana(nume);
  return coloana.replace(/^teren\s+/i, "") || coloana;
}

/** Coloanele terenurilor alternează nuanța, ca să se despartă dintr-o privire. */
function nuantaColoana(index: number) {
  return index % 2 === 1 ? "bg-primary/[0.045]" : "";
}

function fmtHour(h: number) {
  const hour = Math.floor(h);
  const min = Math.round((h - hour) * 60);
  return `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

type BlockedSlot = {
  id: string;
  fieldId: string;
  startTime: Date;
  endTime: Date;
  reason: string | null;
  /// Completat când intervalul e o rezervare notată manual, nu o blocare.
  clientName: string | null;
  clientPhone: string | null;
  /// Prezent când blocarea face parte dintr-o serie săptămânală.
  serieId: string | null;
};

type ScheduleField = {
  id: string;
  name: string;
  sportType: string;
  openingHour: number;
  closingHour: number;
};

/** Ce s-a apăsat în grilă. Fereastra de detalii e aceeași pentru ambele. */
type Selectat =
  | { tip: "rezervare"; rezervare: Booking }
  | { tip: "blocare"; blocare: BlockedSlot; terenNume: string };

export function ScheduleClient({
  fields: toateTerenurile,
  bookings,
  blockedSlots,
  perioada,
}: {
  fields: ScheduleField[];
  bookings: Booking[];
  blockedSlots: BlockedSlot[];
  /** Ce perioadă a încărcat pagina (ISO). Fără ea, pagina a adus tot. */
  perioada?: { de: string; pana: string };
}) {
  const router = useRouter();
  const pathname = usePathname();
  // Filtrul are două trepte: întâi sportul, apoi terenul. Cu douăzeci de
  // terenuri, orarul desena douăzeci de coloane una lângă alta și trebuia
  // împins pe orizontală ca să ajungi la cel căutat.
  const [sportAles, setSportAles] = useState<string>(TOATE);
  const [terenAles, setTerenAles] = useState<string>(TOATE);

  const [selectedDate, setSelectedDate] = useState(() => aziInRomania());
  const [selected, setSelected] = useState<Selectat | null>(null);
  const [rescheduling, setRescheduling] = useState<Booking | null>(null);
  const [editingSlot, setEditingSlot] = useState<{ slot: BlockedSlot; terenNume: string } | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Calendarul extins: doar grila, pe tot ecranul, cu o bară mică de comenzi.
  const [extins, setExtins] = useState(false);
  // Cât e extins, pagina de dedesubt nu se mai derulează.
  useEffect(() => {
    if (!extins) return;
    const inainte = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = inainte;
    };
  }, [extins]);
  // Ziua arată toate terenurile una lângă alta; săptămâna arată un singur
  // teren, cu cele șapte zile pe coloane, ca un calendar de perete.
  const [mod, setMod] = useState<"zi" | "saptamana">("zi");
  const [isPending, startTransition] = useTransition();
  // Ora liberă apăsată în grilă: dialogul de blocare pornește cu ea aleasă.
  const [blocNou, setBlocNou] = useState<{ fieldId: string; zi: Date; ora: number } | null>(null);
  const [cheieBloc, setCheieBloc] = useState(0);
  // Ora de acum, pentru linia roșie din grilă. Doar în browser (nu și pe server),
  // altfel HTML-ul de pe server n-ar mai corespunde cu cel din browser.
  const [acum, setAcum] = useState<Date | null>(null);
  useEffect(() => {
    const prima = setTimeout(() => setAcum(new Date()), 0);
    const ceas = setInterval(() => setAcum(new Date()), 60_000);
    return () => {
      clearTimeout(prima);
      clearInterval(ceas);
    };
  }, []);
  const grila = useRef<HTMLDivElement>(null);

  // Ce ocupă efectiv terenul: rezervările active plus orele blocate manual.
  const heatIntervals = useMemo(
    () => [
      ...bookings
        .filter((b) => b.status === "PENDING" || b.status === "CONFIRMED")
        .map((b) => ({ fieldId: b.field.id, startTime: b.startTime, endTime: b.endTime })),
      ...blockedSlots.map((s) => ({
        fieldId: s.fieldId,
        startTime: s.startTime,
        endTime: s.endTime,
      })),
    ],
    [bookings, blockedSlots]
  );

  // Ce se desenează efectiv în orar, după alegerea din selectoare.
  const fields = useMemo(
    () => ordoneazaTerenuri(filtreazaTerenuri(toateTerenurile, sportAles, terenAles)),
    [toateTerenurile, sportAles, terenAles]
  );

  const numeTeren = useMemo(
    () => new Map(toateTerenurile.map((f) => [f.id, f.name])),
    [toateTerenurile]
  );

  const zileSaptamana = useMemo(() => {
    const d = selectedDate;
    const dinLuni = (d.getDay() + 6) % 7;
    const luni = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dinLuni);
    return Array.from({ length: 7 }, (_, i) => new Date(luni.getFullYear(), luni.getMonth(), luni.getDate() + i));
  }, [selectedDate]);

  /** Coloanele grilei: terenele (pe zi) sau zilele (pe săptămână). */
  const coloane = useMemo(() => {
    const azi = ziMomentului(new Date());
    if (mod === "zi") {
      return fields.map((f, index) => ({
        index,
        cheie: f.id,
        titlu: f.name,
        sub: sportMeta[f.sportType as SportType]?.label ?? f.sportType,
        fieldIds: [f.id],
        zi: selectedDate,
        azi: false,
      }));
    }
    if (fields.length === 0) return [];
    // Pe săptămână, fiecare zi adună toate terenele alese la „Sport”/„Teren”.
    const toate = fields.map((f) => f.id);
    const ziFmt = new Intl.DateTimeFormat("ro-RO", { weekday: "short" });
    return zileSaptamana.map((z) => ({
      index: 0,
      cheie: z.toDateString(),
      titlu: ziFmt.format(z).replace(".", ""),
      sub: String(z.getDate()),
      fieldIds: toate,
      zi: z,
      azi: zi(z) === azi,
    }));
  }, [mod, fields, selectedDate, zileSaptamana]);

  // Pagina aduce doar câteva săptămâni în jurul zilei de reper. Când calendarul
  // ajunge în afara lor, schimbăm reperul din adresă și pagina aduce zilele noi
  // (fără reîncărcarea paginii; ce e ales rămâne ales).
  useEffect(() => {
    if (!perioada) return;
    const prima = mod === "zi" ? selectedDate : zileSaptamana[0];
    const ultima = mod === "zi" ? selectedDate : zileSaptamana[6];
    const inceput = dayRangeInAppZone(zi(prima))?.start;
    const sfarsit = dayRangeInAppZone(zi(ultima))?.end;
    if (!inceput || !sfarsit) return;
    if (inceput < new Date(perioada.de) || sfarsit > new Date(perioada.pana)) {
      router.replace(`${pathname}?ref=${zi(prima)}`, { scroll: false });
    }
  }, [mod, selectedDate, zileSaptamana, perioada, pathname, router]);

  // Grila arată exact programul setat la terene (deschidere–închidere), nu
  // ore fixe: de la cea mai devreme deschidere până la cea mai târzie închidere
  // dintre terenele afișate. Orele în care un teren e închis se hașurează.
  const programTeren = useMemo(
    () => new Map(toateTerenurile.map((f) => [f.id, { de: f.openingHour, pana: f.closingHour }])),
    [toateTerenurile]
  );
  const { oraStart, ore } = useMemo(() => {
    const programe = [...new Set(coloane.flatMap((c) => c.fieldIds))]
      .map((id) => programTeren.get(id))
      .filter((p): p is { de: number; pana: number } => !!p && p.pana > p.de);
    const start = programe.length ? Math.min(...programe.map((p) => p.de)) : ORA_START_IMPLICITA;
    const sfarsit = programe.length ? Math.max(...programe.map((p) => p.pana)) : ORA_SFARSIT_IMPLICITA;
    return { oraStart: start, ore: Array.from({ length: sfarsit - start }, (_, i) => start + i) };
  }, [coloane, programTeren]);

  // În calendar rămân doar rezervările care chiar ocupă terenul: cele anulate,
  // refuzate, expirate sau cu split the bill la care nu s-au strâns banii dispar.
  const rezervariActive = useMemo(
    () =>
      bookings.filter(
        (b) => STATUS_ACTIV.includes(b.status) && !(b.impartire && ["ESUATA", "ANULATA"].includes(b.impartire.stare))
      ),
    [bookings]
  );

  const ocupateInVedere = useMemo(() => {
    const zile = new Set(coloane.map((c) => zi(c.zi)));
    const terenuri = new Set(coloane.flatMap((c) => c.fieldIds));
    return (
      rezervariActive.some((b) => terenuri.has(b.field.id) && zile.has(ziMomentului(b.startTime))) ||
      blockedSlots.some((s) => terenuri.has(s.fieldId) && zile.has(ziMomentului(s.startTime)))
    );
  }, [coloane, rezervariActive, blockedSlots]);

  function muta(directie: 1 | -1) {
    const pas = mod === "zi" ? 1 : 7;
    setSelectedDate((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + directie * pas));
  }

  function deschideBlocare(nou: { fieldId: string; zi: Date; ora: number } | null) {
    setBlocNou(nou);
    setCheieBloc((k) => k + 1);
    setBlockOpen(true);
  }

  /** Cifrele perioadei afișate (ziua sau săptămâna), pe terenele afișate. */
  const statistici = useMemo(() => {
    const zile = new Set(coloane.map((c) => zi(c.zi)));
    const terenuri = new Set(coloane.flatMap((c) => c.fieldIds));
    const durata = (a: Date, b: Date) => Math.max(0, (b.getTime() - a.getTime()) / 3_600_000);
    const dinVedere = bookings.filter((b) => terenuri.has(b.field.id) && zile.has(ziMomentului(b.startTime)));
    const active = dinVedere.filter((b) => STATUS_ACTIV.includes(b.status));
    const oreRezervate = active.reduce((t, b) => t + durata(b.startTime, b.endTime), 0);
    const oreBlocate = blockedSlots
      .filter((x) => terenuri.has(x.fieldId) && zile.has(ziMomentului(x.startTime)))
      .reduce((t, x) => t + durata(x.startTime, x.endTime), 0);
    const capacitate =
      [...terenuri].reduce((t, id) => {
        const p = programTeren.get(id);
        return t + (p ? Math.max(0, p.pana - p.de) : 0);
      }, 0) * zile.size;
    return {
      rezervari: active.length,
      incasari: active.filter((b) => b.status === "CONFIRMED").reduce((t, b) => t + b.totalPrice, 0),
      deConfirmat: dinVedere.filter((b) => b.status === "PENDING").length,
      ocupare: capacitate > 0 ? Math.min(100, Math.round(((oreRezervate + oreBlocate) / capacitate) * 100)) : 0,
    };
  }, [coloane, bookings, blockedSlots, programTeren]);

  // La deschidere și la schimbarea zilei: grila se derulează singură la ora de
  // acum (dacă e azi în vedere), altfel la prima oră ocupată.
  const esteAzInVedere = !!acum && coloane.some((c) => zi(c.zi) === ziMomentului(acum));
  const primaOraOcupata = useMemo(() => {
    const zile = new Set(coloane.map((c) => zi(c.zi)));
    const terenuri = new Set(coloane.flatMap((c) => c.fieldIds));
    const ore = [
      ...rezervariActive.filter((b) => terenuri.has(b.field.id) && zile.has(ziMomentului(b.startTime))).map((b) => hourOf(b.startTime)),
      ...blockedSlots.filter((x) => terenuri.has(x.fieldId) && zile.has(ziMomentului(x.startTime))).map((x) => hourOf(x.startTime)),
    ];
    return ore.length ? Math.min(...ore) : null;
  }, [coloane, rezervariActive, blockedSlots]);
  useEffect(() => {
    const el = grila.current;
    if (!el) return;
    const tinta = esteAzInVedere && acum ? hourOf(acum) - 1 : (primaOraOcupata ?? oraStart) - 0.5;
    el.scrollTo({ top: Math.max(0, (tinta - oraStart) * HOUR_HEIGHT), behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- doar la schimbarea vederii, nu la fiecare minut
  }, [selectedDate, mod, oraStart, esteAzInVedere, primaOraOcupata, extins]);

  // Scurtături: ← → ziua sau săptămâna, T azi, Z / S modul. Nu când scrii
  // într-un câmp sau e deschisă o fereastră.
  const ferestreDeschise = !!selected || blockOpen || !!rescheduling || !!editingSlot || pickerOpen;
  useEffect(() => {
    function laTasta(e: KeyboardEvent) {
      if (ferestreDeschise || e.metaKey || e.ctrlKey || e.altKey) return;
      const tinta = e.target instanceof Element ? e.target : null;
      if (tinta?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      const tasta = e.key.toLowerCase();
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSelectedDate((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - (mod === "zi" ? 1 : 7)));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setSelectedDate((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + (mod === "zi" ? 1 : 7)));
      } else if (tasta === "t") setSelectedDate(aziInRomania());
      else if (tasta === "z") setMod("zi");
      else if (tasta === "s") setMod("saptamana");
      else if (tasta === "f") setExtins((e) => !e);
      else if (e.key === "Escape") setExtins(false);
    }
    window.addEventListener("keydown", laTasta);
    return () => window.removeEventListener("keydown", laTasta);
  }, [ferestreDeschise, mod]);

  function removeBlock(id: string) {
    startTransition(async () => {
      const result = await unblockSlot(id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSelected(null);
      toast.success("Intervalul a fost deblocat.");
    });
  }

  /// O serie de un an s-ar șterge altfel apăsând de cincizeci de ori.
  function removeSeries(serieId: string, fieldId: string) {
    startTransition(async () => {
      const result = await unblockSeries(serieId, fieldId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSelected(null);
      toast.success(
        `${result.data} ${result.data === 1 ? "interval deblocat" : "intervale deblocate"} din serie.`
      );
    });
  }

  const isToday = zi(selectedDate) === ziMomentului(new Date());
  const weekdayFmt = new Intl.DateTimeFormat("ro-RO", { weekday: "long" });
  const longDateFmt = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "long", year: "numeric" });
  // Etichetă scurtă pentru butonul din mijloc, ca să nu lățească bara.
  const shortDateFmt = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "short" });
  const primaZi = zileSaptamana[0];
  const ultimaZi = zileSaptamana[6];
  const lunaFmt = new Intl.DateTimeFormat("ro-RO", { month: "long" });
  const intervalSaptamana =
    primaZi.getMonth() === ultimaZi.getMonth()
      ? `${primaZi.getDate()} – ${ultimaZi.getDate()} ${lunaFmt.format(ultimaZi)}`
      : `${primaZi.getDate()} ${lunaFmt.format(primaZi)} – ${ultimaZi.getDate()} ${lunaFmt.format(ultimaZi)}`;
  const intervalScurt = `${primaZi.getDate()}–${shortDateFmt.format(ultimaZi)}`;
  const saptamanaCurenta = zileSaptamana.some((z) => zi(z) === ziMomentului(new Date()));

  return (
    <div className="space-y-4">
      <AntetPanou
        eticheta="Calendar & orar"
        titlu={mod === "zi" ? weekdayFmt.format(selectedDate) : "Săptămâna"}
        accent={mod === "zi" ? longDateFmt.format(selectedDate) : intervalSaptamana}
        detaliu={mod === "saptamana" ? (fields.length === 1 ? fields[0].name : "Toate terenurile") : undefined}
        actiuni={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="flex items-center gap-1 rounded-full bg-white p-1 shadow-sm">
              <button
                type="button"
                onClick={() => muta(-1)}
                className="flex items-center gap-1 rounded-full px-2 py-1.5 text-[12.5px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
                <span className="hidden sm:inline">{mod === "zi" ? "Ziua anterioară" : "Săpt. anterioară"}</span>
              </button>
              {/* Data vizitată se vede mereu, iar apăsarea deschide un calendar
                  în care zilele sunt colorate după cât de ocupate sunt. */}
              <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                <PopoverTrigger
                  render={
                    <button
                      type="button"
                      title="Alege ziua"
                      className={
                        "flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12.5px] font-medium tabular-nums " +
                        ((mod === "zi" ? isToday : saptamanaCurenta) ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted")
                      }
                    />
                  }
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  {mod === "zi" ? (
                    <>
                      {isToday && <span>Azi ·</span>}
                      {shortDateFmt.format(selectedDate)}
                    </>
                  ) : (
                    <>
                      {saptamanaCurenta && <span>Acum ·</span>}
                      {intervalScurt}
                    </>
                  )}
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </PopoverTrigger>
                <PopoverContent align="center" className="w-auto p-0">
                  <DayHeatPicker
                    fields={fields}
                    intervals={heatIntervals}
                    selectedDate={selectedDate}
                    onSelect={(date) => {
                      setSelectedDate(date);
                      setPickerOpen(false);
                    }}
                  />
                  {!isToday && (
                    <div className="border-t p-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(aziInRomania());
                          setPickerOpen(false);
                        }}
                        className="w-full rounded-md px-2 py-1.5 text-[12px] font-medium text-primary hover:bg-primary/10"
                      >
                        Înapoi la azi
                      </button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
              <button
                type="button"
                onClick={() => muta(1)}
                className="flex items-center gap-1 rounded-full px-2 py-1.5 text-[12.5px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <span className="hidden sm:inline">{mod === "zi" ? "Ziua următoare" : "Săpt. următoare"}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {fields.length > 0 && (
              <button
                type="button"
                onClick={() => deschideBlocare(null)}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#F3EFE6] px-3.5 py-2 text-[12.5px] font-semibold text-[#0B2A1C] hover:bg-white"
              >
                <Plus className="h-4 w-4" />
                Blochează ore
              </button>
            )}
            {fields.length > 0 && (
              <button
                type="button"
                onClick={() => setExtins(true)}
                title="Calendarul pe tot ecranul (F)"
                className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3.5 py-2 text-[12.5px] font-semibold text-[#F3EFE6] ring-1 ring-inset ring-white/25 transition-colors hover:bg-white/20"
              >
                <Maximize2 className="h-4 w-4" />
                Extinde calendarul
              </button>
            )}
          </div>
        }
      >
        {/* Cifrele perioadei afișate, ca pe ansamblu. */}
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <CasetaVerde icon={CalendarCheck2} valoare={String(statistici.rezervari)} eticheta={mod === "zi" ? "Rezervări în zi" : "Rezervări în săptămână"} />
          <CasetaVerde icon={Gauge} valoare={`${statistici.ocupare}%`} eticheta="Ocupare din program" />
          <CasetaVerde icon={Coins} valoare={`${statistici.incasari.toLocaleString("ro-RO")} RON`} eticheta="Încasări confirmate" />
          <CasetaVerde icon={Hourglass} valoare={String(statistici.deConfirmat)} eticheta="De confirmat" atentie={statistici.deConfirmat > 0} />
        </div>
        {/* Pe verde, ca în aplicație: comutatorul Zi / Săptămână, la mijloc.
            Pe săptămână se vede un teren: cel ales mai jos, la „Teren”. */}
        <div className="flex justify-center">
          <div className="grid w-full grid-cols-2 rounded-full bg-white/[0.08] p-1 ring-1 ring-inset ring-white/10 sm:w-72">
            {(["zi", "saptamana"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMod(m)}
                className={`rounded-full py-2 text-[13px] font-semibold transition-colors ${
                  mod === m ? "bg-[#F3EFE6] text-[#0B2A1C] shadow-sm" : "text-[#F3EFE6]/70 hover:text-[#F3EFE6]"
                }`}
              >
                {m === "zi" ? "Zi" : "Săptămână"}
              </button>
            ))}
          </div>
        </div>
      </AntetPanou>

      {/* „Extinde calendarul” stă lângă alegerea terenului, la mijloc: e primul
          lucru pe care îl vezi deasupra calendarului. */}
      <div className="flex flex-wrap items-end justify-center gap-3">
        <SelectorSportTeren
          className="justify-center"
          terenuri={toateTerenurile}
          sportAles={sportAles}
          terenAles={terenAles}
          laSport={setSportAles}
          laTeren={setTerenAles}
        />
        {fields.length > 0 && (
          <button
            type="button"
            onClick={() => setExtins(true)}
            title="Calendarul pe tot ecranul (F)"
            className="flex h-8 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-[0_6px_16px_-6px_rgba(22,101,52,0.55)] transition hover:-translate-y-px hover:opacity-95"
          >
            <Maximize2 className="h-4 w-4" />
            Extinde calendarul
          </button>
        )}
      </div>

      {fields.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-16 text-center">
          <p className="text-[13.5px] font-medium">Niciun teren adăugat</p>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            Adaugă un teren din secțiunea „Setări terenuri” pentru a vedea orarul.
          </p>
        </div>
      ) : (
        <PeTotEcranul activ={extins}>
          {extins ? (
            <BaraExtinsa
              mod={mod}
              setMod={setMod}
              titlu={mod === "zi" ? `${weekdayFmt.format(selectedDate)}, ${longDateFmt.format(selectedDate)}` : `Săptămâna ${intervalSaptamana}`}
              titluScurt={mod === "zi" ? `${weekdayFmt.format(selectedDate)}, ${shortDateFmt.format(selectedDate)}` : intervalSaptamana}
              data={toDateInput(selectedDate)}
              laData={(valoare) => {
                const [an, luna, zi] = valoare.split("-").map(Number);
                if (an && luna && zi) setSelectedDate(new Date(an, luna - 1, zi));
              }}
              inapoi={() => muta(-1)}
              inainte={() => muta(1)}
              azi={() => setSelectedDate(aziInRomania())}
              esteAcum={mod === "zi" ? isToday : saptamanaCurenta}
              blocheaza={() => deschideBlocare(null)}
              restrange={() => setExtins(false)}
              selector={
                <SelectorSportTeren
                  compact
                  terenuri={toateTerenurile}
                  sportAles={sportAles}
                  terenAles={terenAles}
                  laSport={setSportAles}
                  laTeren={setTerenAles}
                />
              }
            />
          ) : (
            <Legenda />
          )}

          {!extins && (
            <p className="hidden text-center text-[11.5px] text-muted-foreground/80 md:block">
              Apasă pe o oră liberă ca s-o ocupi · <Kbd>←</Kbd> <Kbd>→</Kbd> {mod === "zi" ? "ziua" : "săptămâna"} · <Kbd>T</Kbd> azi ·{" "}
              <Kbd>Z</Kbd> / <Kbd>S</Kbd> zi sau săptămână · <Kbd>F</Kbd> pe tot ecranul
            </p>
          )}

          {/* Grila se derulează în ea însăși: capul cu terenele/zilele și coloana
              orelor rămân pe loc, oricât ai derula. */}
          <div
            ref={grila}
            className={`overflow-auto overscroll-contain rounded-2xl border bg-background shadow-[0_1px_2px_rgba(0,0,0,0.04),0_14px_34px_-14px_rgba(0,0,0,0.12)] ${
              extins ? "min-h-0 flex-1" : "max-h-[min(72vh,780px)]"
            }`}
          >
            <div style={{ minWidth: mod === "zi" ? 120 + coloane.length * 180 : 56 + 7 * Math.max(76, fields.length * 46) }}>
              <div
                className="sticky top-0 z-30 grid border-b bg-background/95 backdrop-blur"
                style={{ gridTemplateColumns: `56px repeat(${coloane.length}, 1fr)` }}
              >
                {/* Colțul grilei: extinde sau restrânge calendarul, ca la un video. */}
                <div className="sticky left-0 z-10 flex items-center justify-center bg-background">
                  <button
                    type="button"
                    onClick={() => setExtins((e) => !e)}
                    title={extins ? "Restrânge (Esc)" : "Calendarul pe tot ecranul (F)"}
                    aria-label={extins ? "Restrânge calendarul" : "Extinde calendarul"}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                  >
                    {extins ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                </div>
                {coloane.map((c) =>
                  mod === "zi" ? (
                    <div key={c.cheie} className={`border-l px-3 py-3 ${nuantaColoana(c.index)}`}>
                      <p className="truncate text-[12px] font-semibold">{c.titlu}</p>
                      <p className="truncate text-[10.5px] text-muted-foreground">{c.sub}</p>
                    </div>
                  ) : (
                    <div key={c.cheie} className="flex flex-col border-l">
                    {/* Apăsarea pe o zi o deschide pe toată pagina, cu toate terenurile. */}
                    <button
                      type="button"
                      title="Vezi ziua"
                      onClick={() => {
                        setSelectedDate(c.zi);
                        setMod("zi");
                      }}
                      className={`flex flex-col items-center py-2.5 transition-colors hover:bg-muted/60 ${c.azi ? "bg-primary/[0.06]" : ""}`}
                    >
                      <span
                        className={`text-[10.5px] font-semibold uppercase tracking-[0.08em] ${c.azi ? "text-primary" : "text-muted-foreground"}`}
                      >
                        {c.titlu}
                      </span>
                      <span
                        className={`mt-1 flex h-8 w-8 items-center justify-center rounded-full text-[15px] font-semibold tabular-nums ${
                          c.azi ? "bg-primary text-primary-foreground" : ""
                        }`}
                      >
                        {c.sub}
                      </span>
                    </button>
                    {/* Sub fiecare zi, terenul din fiecare coloană, în aceeași ordine
                        și cu aceeași nuanță ca dedesubt. */}
                    {fields.length > 1 && (
                      <div className="grid border-t" style={{ gridTemplateColumns: `repeat(${fields.length}, 1fr)` }}>
                        {fields.map((f, i) => (
                          <span
                            key={f.id}
                            title={f.name}
                            className={`truncate px-0.5 py-1 text-center text-[10px] font-semibold text-muted-foreground ${i > 0 ? "border-l border-border/60" : ""} ${nuantaColoana(i)}`}
                          >
                            <span className="hidden xl:inline">{numeColoana(f.name)}</span>
                            <span className="xl:hidden">{numeColoanaScurt(f.name)}</span>
                          </span>
                        ))}
                      </div>
                    )}
                    </div>
                  )
                )}
              </div>

              <div className="relative grid" style={{ gridTemplateColumns: `56px repeat(${coloane.length}, 1fr)` }}>
                <div className="sticky left-0 z-20 border-r bg-background">
                  {acum && esteAzInVedere && hourOf(acum) >= oraStart && hourOf(acum) < oraStart + ore.length && (
                    <span
                      className="absolute right-1 z-10 -translate-y-1/2 rounded-full bg-rose-500 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums"
                      style={{ top: (hourOf(acum) - oraStart) * HOUR_HEIGHT }}
                    >
                      {fmtHour(hourOf(acum))}
                    </span>
                  )}
                  {ore.map((h) => (
                    <div key={h} style={{ height: HOUR_HEIGHT }} className="flex items-start justify-end border-b pr-2 pt-1.5">
                      {/* Eticheta stă în rând, nu deasupra lui: prima oră nu mai e tăiată de antet. */}
                      <span className="font-mono text-[11.5px] font-medium text-foreground/70 tabular-nums">
                        {String(h).padStart(2, "0")}:00
                      </span>
                    </div>
                  ))}
                </div>

                {coloane.map((col) => {
                  const ziCol = zi(col.zi);
                  const blocariCol = blockedSlots.filter((s) => col.fieldIds.includes(s.fieldId) && ziMomentului(s.startTime) === ziCol);
                  const rezervariCol = rezervariActive.filter((b) => col.fieldIds.includes(b.field.id) && ziMomentului(b.startTime) === ziCol);
                  const maiMulteTerenuri = col.fieldIds.length > 1;
                  const intervaleCol = [
                    ...blocariCol.map((s) => ({ id: s.id, fieldId: s.fieldId, start: hourOf(s.startTime), end: hourOf(s.endTime) })),
                    ...rezervariCol.map((b) => ({ id: b.id, fieldId: b.field.id, start: hourOf(b.startTime), end: hourOf(b.endTime) })),
                  ];
                  // Cu mai multe terenuri, fiecare are coloana lui fixă în zi (în
                  // ordinea de deasupra); în coloana unui teren, intervalele care se
                  // suprapun stau unul lângă altul, pe benzi.
                  const benziPeTeren = new Map(
                    col.fieldIds.map((id) => [id, aranjeazaPeBenzi(intervaleCol.filter((i) => i.fieldId === id))])
                  );
                  const nrTerenuri = col.fieldIds.length;
                  const pozitie = (id: string, fieldId: string) => {
                    const { banda, benzi: n } = benziPeTeren.get(fieldId)?.get(id) ?? { banda: 0, benzi: 1 };
                    const coloana = Math.max(0, col.fieldIds.indexOf(fieldId));
                    const stanga = ((coloana + banda / n) / nrTerenuri) * 100;
                    const latime = 100 / (nrTerenuri * n);
                    const margine = maiMulteTerenuri ? 2 : 3;
                    return { left: `calc(${stanga}% + ${margine}px)`, width: `calc(${latime}% - ${margine * 2}px)` };
                  };
                  return (
                  <div key={col.cheie} className={`relative border-l ${col.azi ? "bg-primary/[0.03]" : ""} ${nuantaColoana(col.index)}`}>
                    {maiMulteTerenuri && ore.map((h) => (
                      // O casetă pe teren în fiecare oră: apăsarea ocupă ora
                      // exact pe terenul coloanei; orele lui închise sunt gri.
                      <div key={h} style={{ height: HOUR_HEIGHT }} className="flex border-b">
                        {col.fieldIds.map((id, i) => {
                          const program = programTeren.get(id);
                          const deschis = !program || (h >= program.de && h < program.pana);
                          const separator = i > 0 ? "border-l border-border/50" : "";
                          if (!deschis) {
                            return (
                              <div
                                key={id}
                                title={`${numeTeren.get(id) ?? ""} · în afara programului`}
                                className={`h-full flex-1 bg-neutral-200/60 ${separator}`}
                              />
                            );
                          }
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => deschideBlocare({ fieldId: id, zi: col.zi, ora: h })}
                              title={`Ocupă ${fmtHour(h)} pe ${numeTeren.get(id) ?? "teren"}`}
                              aria-label={`Ocupă ora ${fmtHour(h)} pe ${numeTeren.get(id) ?? "teren"}`}
                              className={`group/ora flex h-full flex-1 items-center justify-center transition-colors hover:bg-primary/[0.08] focus-visible:bg-primary/[0.1] focus-visible:outline-none ${separator} ${nuantaColoana(i)}`}
                            >
                              <Plus className="h-3 w-3 text-primary opacity-0 transition-opacity group-hover/ora:opacity-100 group-focus-visible/ora:opacity-100" />
                            </button>
                          );
                        })}
                      </div>
                    ))}
                    {!maiMulteTerenuri && ore.map((h) => {
                      // Închis doar dacă niciun teren din coloană nu e deschis la ora asta.
                      const deschise = col.fieldIds.filter((id) => {
                        const program = programTeren.get(id);
                        return !program || (h >= program.de && h < program.pana);
                      });
                      if (deschise.length === 0) {
                        return (
                          <div
                            key={h}
                            style={{ height: HOUR_HEIGHT }}
                            className="flex items-center justify-center border-b bg-neutral-200/60"
                            title="În afara programului"
                          >
                            <span className="text-[10.5px] font-medium text-muted-foreground/70">Închis</span>
                          </div>
                        );
                      }
                      // Ora liberă: la trecerea mouse-ului apare „+ 14:00”, iar
                      // apăsarea deschide blocarea cu terenul și ora deja alese.
                      return (
                        <button
                          key={h}
                          type="button"
                          style={{ height: HOUR_HEIGHT }}
                          onClick={() => deschideBlocare({ fieldId: deschise[0], zi: col.zi, ora: h })}
                          className="group/ora flex w-full items-center justify-center border-b transition-colors hover:bg-primary/[0.06] focus-visible:bg-primary/[0.08] focus-visible:outline-none"
                          aria-label={`Ocupă ora ${fmtHour(h)}`}
                        >
                          <span className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary opacity-0 transition-opacity group-hover/ora:opacity-100 group-focus-visible/ora:opacity-100">
                            <Plus className="h-3 w-3" />
                            {fmtHour(h)}
                          </span>
                        </button>
                      );
                    })}

                    {/* Linia de acum, peste ziua de azi. */}
                    {acum && zi(col.zi) === ziMomentului(acum) && hourOf(acum) >= oraStart && hourOf(acum) < oraStart + ore.length && (
                      <div
                        className="pointer-events-none absolute inset-x-0 z-[15] flex items-center"
                        style={{ top: (hourOf(acum) - oraStart) * HOUR_HEIGHT }}
                      >
                        <span className="-ml-1 h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                        <span className="h-[2px] flex-1 bg-rose-500/80" />
                      </div>
                    )}

                    {blocariCol.map((s) => {
                        const fel = felBlocare(s.clientName, s.serieId);
                        const stil = FEL_INTERVAL[fel];
                        const Icoana = ICOANA_FEL[fel];
                        const start = hourOf(s.startTime);
                        const end = hourOf(s.endTime);
                        const top = (start - oraStart) * HOUR_HEIGHT;
                        const height = Math.max((end - start) * HOUR_HEIGHT - 4, 30);
                        return (
                          <motion.button
                            key={s.id}
                            type="button"
                            layout
                            onClick={() =>
                              setSelected({
                                tip: "blocare",
                                blocare: s,
                                terenNume: numeTeren.get(s.fieldId) ?? "",
                              })
                            }
                            whileHover={{ scale: 1.015 }}
                            style={{ top, height, ...pozitie(s.id, s.fieldId) }}
                            title="Deschide intervalul ca să-i schimbi ora"
                            className={`absolute z-10 flex flex-col items-start overflow-hidden rounded-xl border-l-[3px] px-2 py-1.5 text-left shadow-sm transition-shadow hover:z-20 hover:shadow-lg ${stil.fundal} ${stil.margine} ${stil.text}`}
                          >
                            <span className="flex w-full items-center gap-1 truncate text-[11.5px] font-semibold leading-tight">
                              <Icoana className="h-3 w-3 shrink-0" />
                              <span className="truncate">{s.clientName || s.reason || "Eveniment privat"}</span>
                              {s.serieId && <CalendarX className="ml-auto h-3 w-3 shrink-0 opacity-60" />}
                            </span>
                            {s.clientPhone && (
                              <span className="truncate text-[10px] leading-tight opacity-75">{s.clientPhone}</span>
                            )}
                            <span className="mt-auto truncate font-mono text-[10.5px] leading-tight opacity-80 tabular-nums">
                              {fmtHour(start)}–{fmtHour(end)}
                            </span>
                          </motion.button>
                        );
                      })}

                    <AnimatePresence>
                      {rezervariCol.map((b) => {
                          const activa = STATUS_ACTIV.includes(b.status);
                          // De confirmat: roșu, peste culoarea sursei. Restul: culoarea sursei.
                          const stil = !activa
                            ? STIL_INACTIV
                            : b.status === "PENDING"
                              ? STIL_DE_CONFIRMAT
                              : FEL_INTERVAL[felRezervare(!!b.impartire)];
                          const start = hourOf(b.startTime);
                          const end = hourOf(b.endTime);
                          const top = (start - oraStart) * HOUR_HEIGHT;
                          const height = Math.max((end - start) * HOUR_HEIGHT - 4, 30);
                          return (
                            <motion.button
                              key={b.id}
                              type="button"
                              layout
                              onClick={() => setSelected({ tip: "rezervare", rezervare: b })}
                              initial={{ scale: 0.94 }}
                              animate={{ opacity: 1, scale: 1 }}
                              whileHover={{ scale: 1.015 }}
                              style={{
                                top,
                                height,
                                ...pozitie(b.id, b.field.id),
                              }}
                              title="Deschide rezervarea ca să-i schimbi ora"
                              className={`absolute z-10 flex flex-col items-start overflow-hidden rounded-xl border-l-[3px] px-2 py-1.5 text-left shadow-sm transition-shadow hover:z-20 hover:shadow-lg ${stil.fundal} ${stil.margine} ${stil.text}`}
                            >
                              <span className="flex w-full items-center gap-1 truncate text-[11.5px] font-semibold leading-tight">
                                {b.status === "PENDING" ? (
                                  <Clock3 className="h-3 w-3 shrink-0" />
                                ) : b.impartire ? (
                                  <Users className="h-3 w-3 shrink-0" />
                                ) : (
                                  <Globe className="h-3 w-3 shrink-0" />
                                )}
                                {/* În coloana îngustă a unui teren din săptămână încape doar prenumele. */}
                                <span className="truncate" title={clientulRezervarii(b).nume}>
                                  {maiMulteTerenuri ? clientulRezervarii(b).nume.split(" ")[0] : clientulRezervarii(b).nume}
                                </span>
                              </span>
                              {height >= 48 && (
                                <span className="flex items-center gap-1.5 truncate text-[10.5px] font-semibold leading-tight opacity-80 tabular-nums">
                                  {b.totalPrice.toFixed(0)} RON
                                  {b.impartire && (
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 text-amber-800">
                                      <Users className="h-2.5 w-2.5" />
                                      {b.impartire.platite}/{b.impartire.numarParti}
                                    </span>
                                  )}
                                </span>
                              )}
                              <span className="mt-auto truncate font-mono text-[10.5px] leading-tight opacity-80 tabular-nums">
                                {fmtHour(start)}–{fmtHour(end)}
                              </span>
                            </motion.button>
                          );
                        })}
                    </AnimatePresence>
                  </div>
                  );
                })}
              </div>
            </div>
          </div>
        </PeTotEcranul>
      )}

      {!ocupateInVedere && fields.length > 0 && (
        <p className="text-center text-[12.5px] text-muted-foreground">
          {mod === "zi" ? "Nicio oră ocupată în această zi." : "Nicio oră ocupată în această săptămână."}
        </p>
      )}

      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelected(null)}
            className="fixed inset-0 z-[60] flex items-end justify-center bg-black/30 p-4 sm:items-center"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border bg-background p-5 shadow-xl"
            >
              {selected.tip === "rezervare" ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <EtichetaFel fel={felRezervare(!!selected.rezervare.impartire)} />
                    <StatusBadge status={selected.rezervare.status} proprietar />
                  </div>
                  <h4 className="mt-2 font-heading text-[17px] font-semibold">{selected.rezervare.field.name}</h4>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    {fmtHour(hourOf(selected.rezervare.startTime))} – {fmtHour(hourOf(selected.rezervare.endTime))}
                  </p>
                  <p className="mt-3 text-[13.5px]">
                    Client: <span className="font-medium">{clientulRezervarii(selected.rezervare).nume}</span>
                  </p>
                  <p className="mt-1 font-mono text-[13px] tabular-nums">
                    {selected.rezervare.totalPrice.toFixed(0)} RON
                  </p>
                  {selected.rezervare.impartire && (
                    <ProgresImpartire impartire={selected.rezervare.impartire} total={selected.rezervare.totalPrice} className="mt-3" />
                  )}
                  <div className="mt-5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      className="flex-1 rounded-lg border px-3 py-2 text-[13px] font-medium hover:bg-muted"
                    >
                      Închide
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduling(selected.rezervare);
                        setSelected(null);
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-[13px] font-medium text-primary-foreground hover:opacity-90"
                    >
                      <Clock3 className="h-3.5 w-3.5" />
                      Schimbă ora
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <EtichetaFel fel={felBlocare(selected.blocare.clientName, selected.blocare.serieId)} />
                  <h4 className="mt-2 font-heading text-[17px] font-semibold">
                    {selected.blocare.clientName || selected.blocare.reason || "Eveniment privat"}
                  </h4>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    {selected.terenNume} ·{" "}
                    {fmtHour(hourOf(selected.blocare.startTime))} – {fmtHour(hourOf(selected.blocare.endTime))}
                  </p>
                  {selected.blocare.clientPhone && (
                    <p className="mt-3 font-mono text-[13px] tabular-nums">{selected.blocare.clientPhone}</p>
                  )}
                  {selected.blocare.clientName && selected.blocare.reason && (
                    <p className="mt-1 text-[12.5px] text-muted-foreground">{selected.blocare.reason}</p>
                  )}
                  {selected.blocare.serieId && (
                    <p className="mt-3 text-[12.5px] text-muted-foreground">Se repetă săptămânal.</p>
                  )}

                  <div className="mt-5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      className="flex-1 rounded-lg border px-3 py-2 text-[13px] font-medium hover:bg-muted"
                    >
                      Închide
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSlot({ slot: selected.blocare, terenNume: selected.terenNume });
                        setSelected(null);
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-[13px] font-medium text-primary-foreground hover:opacity-90"
                    >
                      <Clock3 className="h-3.5 w-3.5" />
                      Schimbă ora
                    </button>
                  </div>

                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => removeBlock(selected.blocare.id)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[13px] font-medium text-destructive hover:bg-destructive/10 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Șterge ora
                    </button>
                    {selected.blocare.serieId && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => removeSeries(selected.blocare.serieId!, selected.blocare.fieldId)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[13px] font-medium text-destructive hover:bg-destructive/10 disabled:opacity-40"
                      >
                        <CalendarX className="h-3.5 w-3.5" />
                        Șterge seria
                      </button>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {rescheduling && (
        <RescheduleDialog
          bookingId={rescheduling.id}
          clientName={clientulRezervarii(rescheduling).nume}
          fieldName={rescheduling.field.name}
          defaultDate={toDateInput(rescheduling.startTime)}
          defaultStart={toTimeInput(rescheduling.startTime)}
          defaultEnd={toTimeInput(rescheduling.endTime)}
          open={!!rescheduling}
          onOpenChange={(open) => !open && setRescheduling(null)}
        />
      )}

      {editingSlot && (
        <EditSlotDialog
          // Cheia remontează dialogul la fiecare interval, ca să pornească de
          // la orele lui, nu de la ale celui deschis înainte.
          key={editingSlot.slot.id}
          slotId={editingSlot.slot.id}
          titlu={editingSlot.slot.clientName || editingSlot.slot.reason || "Eveniment privat"}
          fieldName={editingSlot.terenNume}
          defaultDate={toDateInput(editingSlot.slot.startTime)}
          defaultStart={toTimeInput(editingSlot.slot.startTime)}
          defaultEnd={toTimeInput(editingSlot.slot.endTime)}
          open={!!editingSlot}
          onOpenChange={(open) => !open && setEditingSlot(null)}
        />
      )}

      {fields.length > 0 && (
        <BlockSlotDialog
          key={cheieBloc}
          fields={fields}
          defaultDate={blocNou?.zi ?? selectedDate}
          defaultFieldId={blocNou?.fieldId}
          defaultOra={blocNou?.ora}
          open={blockOpen}
          onOpenChange={setBlockOpen}
        />
      )}
    </div>
  );
}

/** Ce înseamnă fiecare culoare din grilă. Fără ea, cele trei verzi-albastre-mov
 *  ar fi doar decor. */
function Legenda() {
  const feluri: FelInterval[] = ["site", "telefon", "privat", "impartire"];
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-1 text-[11.5px] text-muted-foreground">
      {feluri.map((fel) => {
        const Icoana = ICOANA_FEL[fel];
        return (
          <span key={fel} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${FEL_INTERVAL[fel].bulina}`} />
            <Icoana className="h-3 w-3" />
            {FEL_INTERVAL[fel].eticheta}
          </span>
        );
      })}
      <span className="flex items-center gap-1.5">
        <span className={`h-2.5 w-2.5 rounded-full ${STIL_DE_CONFIRMAT.bulina}`} />
        <Clock3 className="h-3 w-3" />
        De confirmat
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
        Închis (în afara programului)
      </span>
    </div>
  );
}

function EtichetaFel({ fel }: { fel: FelInterval }) {
  const Icoana = ICOANA_FEL[fel];
  const stil = FEL_INTERVAL[fel];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium ${stil.fundal} ${stil.text}`}
    >
      <Icoana className="h-3 w-3" />
      {stil.eticheta}
    </span>
  );
}

/**
 * Calendarul extins stă direct în `body`, peste tot site-ul: pus în pagină,
 * un părinte animat (cu transform) l-ar fi prins în el în loc de ecran.
 */
function PeTotEcranul({ activ, children }: { activ: boolean; children: React.ReactNode }) {
  if (!activ) return <div className="space-y-4">{children}</div>;
  return createPortal(
    // Fără role="dialog": scurtăturile (←, →, Esc, F) se opresc în ferestre.
    <div
      aria-label="Calendarul pe tot ecranul"
      className="fixed inset-0 z-50 flex flex-col gap-2 bg-background p-2 sm:gap-3 sm:p-4"
    >
      {children}
    </div>,
    document.body
  );
}

/**
 * Bara de sus a calendarului extins: tot ce se poate schimba, pe un rând
 * (sau două, pe ecran îngust), ca restul ecranului să rămână grilei.
 */
function BaraExtinsa({
  mod,
  setMod,
  titlu,
  titluScurt,
  data,
  laData,
  inapoi,
  inainte,
  azi,
  esteAcum,
  blocheaza,
  restrange,
  selector,
}: {
  mod: "zi" | "saptamana";
  setMod: (mod: "zi" | "saptamana") => void;
  titlu: string;
  titluScurt: string;
  data: string;
  laData: (valoare: string) => void;
  inapoi: () => void;
  inainte: () => void;
  azi: () => void;
  esteAcum: boolean;
  blocheaza: () => void;
  restrange: () => void;
  selector: React.ReactNode;
}) {
  const buton =
    "flex h-8 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-background px-2 py-1.5 shadow-sm">
      {/* Pe telefon, titlul și „Restrânge” au rândul lor; restul se așază dedesubt. */}
      <div className="flex min-w-0 basis-full items-center gap-2 sm:flex-1 sm:basis-auto">
        <p className="min-w-0 flex-1 truncate px-1.5 font-heading text-[15px] font-semibold first-letter:uppercase">
          <span className="hidden md:inline">{titlu}</span>
          <span className="md:hidden">{titluScurt}</span>
        </p>
        <button
          type="button"
          onClick={restrange}
          aria-label="Restrânge calendarul"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors hover:bg-muted sm:hidden"
        >
          <Minimize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-0.5 rounded-full bg-muted/60 p-0.5">
        <button type="button" onClick={inapoi} className={buton} title={mod === "zi" ? "Ziua anterioară" : "Săptămâna anterioară"}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={azi}
          className={`${buton} ${esteAcum ? "bg-primary/10 text-primary" : ""}`}
        >
          Azi
        </button>
        <input
          type="date"
          value={data}
          onChange={(e) => laData(e.target.value)}
          aria-label="Alege ziua"
          className="h-8 rounded-full bg-transparent px-2 text-[12.5px] tabular-nums outline-none hover:bg-muted"
        />
        <button type="button" onClick={inainte} className={buton} title={mod === "zi" ? "Ziua următoare" : "Săptămâna următoare"}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 rounded-full bg-muted/60 p-0.5">
        {(["zi", "saptamana"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMod(m)}
            className={`h-8 rounded-full px-3 text-[12.5px] font-semibold transition-colors ${
              mod === m ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {m === "zi" ? "Zi" : "Săptămână"}
          </button>
        ))}
      </div>

      {selector}

      <button
        type="button"
        onClick={blocheaza}
        className="flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-[12.5px] font-semibold text-primary-foreground hover:opacity-90"
      >
        <Plus className="h-3.5 w-3.5" />
        Blochează ore
      </button>

      <button
        type="button"
        onClick={restrange}
        title="Înapoi la pagină (Esc)"
        className="hidden h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold transition-colors hover:bg-muted sm:flex"
      >
        <Minimize2 className="h-3.5 w-3.5" />
        Restrânge
      </button>
    </div>
  );
}

/** O tastă, pentru rândul cu scurtături de sub legendă. */
function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-md border bg-background px-1 font-sans text-[10.5px] font-semibold text-foreground shadow-[0_1px_0_rgba(0,0,0,0.08)]">
      {children}
    </kbd>
  );
}
