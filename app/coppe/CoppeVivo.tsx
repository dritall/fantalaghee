"use client";

/**
 * Le coppe dal vivo: gironi, partite e tabellone se finisse oggi.
 *
 * Riceve lo snapshot Fantaclub dal componente server e ricalcola tutto con
 * `lib/coppe`. "La mia squadra" vive solo nel browser di chi guarda
 * (localStorage, per squadraId: i nomi delle squadre possono cambiare).
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Search, X, Star, List, Swords, Network, Trophy, RotateCcw, Route, ChevronDown, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { formattaMigliaia } from "@/lib/numbers";
import { SUPER_LEGA, COPPA_UEFA } from "@/lib/premi-2627";
import {
    calcolaGironi, costruisciTabellone, simulaTabellone, risolvi, etichettaLato, percorso, sfidaDiZona, zonaDi,
    giocata, ZONA_ETICHETTA, GIORNATE_TURNO, GIRONI,
    type DatiCoppe, type Coppa, type Risultati, type Lato, type IncontroTabellone,
} from "@/lib/coppe";

const CHIAVE_MIA = "fl-mia-squadra";

/** 438.5 → "438,5", 1064 → "1.064": deterministico, niente toLocaleString */
function numero(n: number): string {
    const intero = Math.trunc(n);
    const dec = Math.round(Math.abs(n - intero) * 10);
    return formattaMigliaia(intero) + (dec ? `,${dec}` : "");
}
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function Evidenzia({ testo, q }: { testo: string; q: string }) {
    const k = norm(q.trim());
    const i = k ? norm(testo).indexOf(k) : -1;
    if (i < 0) return <>{testo}</>;
    return (
        <>
            {testo.slice(0, i)}
            <mark className="rounded-[3px] bg-[color-mix(in_srgb,var(--vermiglio)_25%,transparent)] px-px text-inherit">{testo.slice(i, i + k.length)}</mark>
            {testo.slice(i + k.length)}
        </>
    );
}

type Vista = "gironi" | "partite" | "tabellone";

export function CoppeVivo({ dati }: { dati: DatiCoppe }) {
    const ridotto = useReducedMotion();
    const gir = useMemo(() => calcolaGironi(dati), [dati]);
    const nome = (id: number) => dati.squadre[id]?.nome ?? "";
    const nick = (id: number) => dati.squadre[id]?.nick ?? "";
    const gironeDi = (id: number) => dati.squadre[id]?.girone ?? 1;

    const [vista, setVista] = useState<Vista>("gironi");
    const [girone, setGirone] = useState(1);
    const [aperta, setAperta] = useState<number | null>(null);
    const [turno, setTurno] = useState(dati.turniGiocati);
    const [filtroG, setFiltroG] = useState(0);
    const [coppa, setCoppa] = useState<Coppa>("sl");
    const [sim, setSim] = useState<Record<Coppa, Risultati | null>>({ sl: null, ue: null });
    const [accese, setAccese] = useState(6);
    const [mia, setMia] = useState<number | null>(null);
    const [q, setQ] = useState("");
    const [suggAperti, setSuggAperti] = useState(false);
    const [attivo, setAttivo] = useState(0);
    const [giro, setGiro] = useState(0); // cambia a ogni cambio vista: rifà l'entrata
    const lampo = useRef<number | null>(null);

    useEffect(() => {
        try {
            const v = localStorage.getItem(CHIAVE_MIA);
            if (v && dati.squadre[v]) {
                setMia(Number(v));
                setGirone(dati.squadre[v].girone);
            }
        } catch {
            /* niente localStorage: si vive senza */
        }
    }, [dati]);

    function scegliMia(v: string) {
        const id = v ? Number(v) : null;
        setMia(id);
        if (id) setGirone(gironeDi(id));
        try {
            if (id) localStorage.setItem(CHIAVE_MIA, String(id));
            else localStorage.removeItem(CHIAVE_MIA);
        } catch {
            /* idem */
        }
    }

    const tutte = useMemo(
        () => Object.keys(dati.squadre).map(Number).sort((a, b) => nome(a).localeCompare(nome(b), "it")),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [dati]
    );
    const suggerimenti = useMemo(() => {
        const k = norm(q.trim());
        if (!k) return [];
        return tutte.filter((id) => norm(`${nome(id)} ${nick(id)}`).includes(k)).slice(0, 6);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q, tutte]);

    function vaiA(id: number) {
        setSuggAperti(false);
        setQ("");
        setVista("gironi");
        setGirone(gironeDi(id));
        setAperta(id);
        lampo.current = id;
        setGiro((g) => g + 1);
    }
    useEffect(() => {
        if (lampo.current == null) return;
        const el = document.querySelector<HTMLElement>(`[data-squadra="${lampo.current}"]`);
        lampo.current = null;
        if (!el) return;
        el.scrollIntoView({ behavior: ridotto ? "auto" : "smooth", block: "center" });
        if (!ridotto) {
            el.classList.remove("cp-lampo");
            void el.offsetWidth;
            el.classList.add("cp-lampo");
        }
    });

    function cambiaVista(v: Vista) {
        setVista(v);
        setGiro((g) => g + 1);
    }

    /* ------------------------------------------------------- quadro di stato */
    const pieni = Object.values(gir.posizione).filter((r) => r.v === dati.turniGiocati);
    const record = useMemo(() => {
        let best: { id: number; p: number; gol: number; avv: number; turno: number } | null = null;
        Object.values(dati.gironi).forEach((turni) =>
            turni.forEach((t, ti) =>
                t.forEach((m) => {
                    if (!giocata(m)) return;
                    if (!best || m[2] > best.p) best = { id: m[0], p: m[2], gol: m[4], avv: m[1], turno: ti + 1 };
                    if (m[3] > best.p) best = { id: m[1], p: m[3], gol: m[5], avv: m[0], turno: ti + 1 };
                })
            )
        );
        return best as { id: number; p: number; gol: number; avv: number; turno: number } | null;
    }, [dati]);

    const tiles = [
        <div key="f">
            <small className="block text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--fumo)]">Fase a gironi</small>
            <span className="numerone mt-1.5 block text-[34px] text-[color:var(--calce)]">
                {dati.turniGiocati}
                <span className="text-[20px] text-[color:var(--fumo)]"> / {dati.turniTotali}</span>
            </span>
            <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-[color:var(--secca)]">
                <span
                    className="block h-full origin-left rounded-full bg-[color:var(--lario)]"
                    style={{ width: `${(dati.turniGiocati / dati.turniTotali) * 100}%`, animation: ridotto ? undefined : "cp-cresce 1.1s var(--molla) .3s both" }}
                />
            </span>
            <p className="mt-1.5 text-[13px] leading-snug text-[color:var(--fumo)]">
                Prossimo: <b className="text-[color:var(--calce)]">turno {dati.turniGiocati + 1}</b>. Le prime 5 vanno in Super Lega.
            </p>
        </div>,
        <div key="p">
            <small className="block text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--fumo)]">A punteggio pieno</small>
            <span className="numerone mt-1.5 block text-[34px] text-[color:var(--calce)]">{pieni.length}</span>
            <p className="mt-1.5 text-[13px] leading-snug text-[color:var(--fumo)]">
                {pieni.length
                    ? pieni.map((r, i) => (
                          <span key={r.id}>
                              {i ? " e " : ""}
                              <b className="text-[color:var(--calce)]">{nome(r.id)}</b>
                          </span>
                      ))
                    : "Nessuna"}
                {pieni.length ? `, ${dati.turniGiocati} vittorie su ${dati.turniGiocati}.` : "."}
            </p>
        </div>,
        record && (
            <div key="r">
                <small className="block text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--fumo)]">Record in coppa</small>
                <span className="numerone mt-1.5 block text-[34px] text-[color:var(--viola)]">{numero(record.p)}</span>
                <p className="mt-1.5 text-[13px] leading-snug text-[color:var(--fumo)]">
                    <b className="text-[color:var(--calce)]">{nome(record.id)}</b>, turno {record.turno} contro {nome(record.avv)}: {record.gol} gol.
                </p>
            </div>
        ),
        mia ? (
            <div key="m">
                <small className="block truncate text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--fumo)]">{nome(mia)}</small>
                <span className="numerone mt-1.5 block text-[34px] text-[color:var(--calce)]">{gir.posizione[mia].pos}ª</span>
                <p className="mt-1.5 text-[13px] leading-snug text-[color:var(--fumo)]">
                    nel girone {gironeDi(mia)}. Se finisse oggi: <b className="text-[color:var(--calce)]">{ZONA_ETICHETTA[zonaDi(gir.posizione[mia].pos)]}</b>.
                </p>
            </div>
        ) : (
            <div key="m">
                <small className="block text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--fumo)]">La tua squadra</small>
                <span className="numerone mt-1.5 block text-[34px] text-[color:var(--fumo)]">?</span>
                <p className="mt-1.5 text-[13px] leading-snug text-[color:var(--fumo)]">
                    Sceglila dalla stella qui sotto: la segniamo in gironi, partite e tabellone.
                </p>
            </div>
        ),
    ].filter(Boolean);

    /* ------------------------------------------------------------------ viste */
    const viste: { k: Vista; label: string; icona: typeof List }[] = [
        { k: "gironi", label: "Gironi", icona: List },
        { k: "partite", label: "Partite", icona: Swords },
        { k: "tabellone", label: "Tabellone", icona: Network },
    ];

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
                {tiles.map((t, i) => (
                    <div key={i} className="scheda cp-entra relative min-w-0 overflow-hidden p-3.5" style={{ ["--ritardo" as string]: `${60 + i * 70}ms` }}>
                        {t}
                    </div>
                ))}
            </div>

            {/* barra attrezzi: resta sotto la navbar mentre si scorre */}
            <div className="glass-forte sticky top-[76px] z-40 flex flex-wrap items-center gap-2 p-2">
                <div className="relative min-w-0 flex-1 basis-[140px]">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--fumo)]" />
                    <label htmlFor="cp-cerca" className="sr-only">Cerca una squadra o un nick</label>
                    <input
                        id="cp-cerca"
                        type="search"
                        autoComplete="off"
                        placeholder="Squadra o nick"
                        role="combobox"
                        aria-expanded={suggAperti && !!q}
                        aria-controls="cp-sugg"
                        value={q}
                        onChange={(e) => {
                            setQ(e.target.value);
                            setSuggAperti(true);
                            setAttivo(0);
                        }}
                        onBlur={() => setTimeout(() => setSuggAperti(false), 120)}
                        onKeyDown={(e) => {
                            if (!suggAperti || !suggerimenti.length) return;
                            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                                e.preventDefault();
                                setAttivo((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + suggerimenti.length) % suggerimenti.length);
                            } else if (e.key === "Enter") {
                                e.preventDefault();
                                vaiA(suggerimenti[attivo]);
                            } else if (e.key === "Escape") setSuggAperti(false);
                        }}
                        className="min-h-[44px] w-full rounded-full border border-[color:var(--filo-alto)] bg-[color:var(--velo)] py-2.5 pl-10 pr-10 text-[15px] font-semibold
                                   placeholder:font-medium placeholder:text-[color:var(--fumo)] focus:border-[color:var(--lario)] focus:bg-[color:var(--fondale)] focus:outline-none"
                    />
                    {q && (
                        <button type="button" aria-label="Svuota la ricerca" onClick={() => setQ("")}
                            className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[color:var(--fumo)]">
                            <X className="h-4 w-4" />
                        </button>
                    )}
                    {suggAperti && q.trim() && (
                        <ul id="cp-sugg" role="listbox" className="scheda cp-entra absolute inset-x-0 top-[calc(100%+6px)] z-50 max-h-80 overflow-auto p-1.5">
                            {suggerimenti.length ? (
                                suggerimenti.map((id, i) => (
                                    <li
                                        key={id}
                                        role="option"
                                        aria-selected={i === attivo}
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            vaiA(id);
                                        }}
                                        className={cn("flex cursor-pointer items-center gap-2.5 rounded-[var(--ro-s)] px-2.5 py-2", i === attivo && "bg-[color:var(--secca)]")}
                                    >
                                        <span className="min-w-0">
                                            <b className="block truncate text-sm font-extrabold"><Evidenzia testo={nome(id)} q={q} /></b>
                                            <small className="block truncate text-xs text-[color:var(--fumo)]"><Evidenzia testo={nick(id)} q={q} /></small>
                                        </span>
                                        <span className="ml-auto whitespace-nowrap text-[10px] font-black uppercase tracking-[0.12em] text-[color:var(--lario)]">
                                            G{gironeDi(id)} · {gir.posizione[id].pos}ª
                                        </span>
                                    </li>
                                ))
                            ) : (
                                <li className="p-3 text-sm text-[color:var(--fumo)]">Nessuna squadra o nick con queste lettere.</li>
                            )}
                        </ul>
                    )}
                </div>

                <label className="cp-premuto relative inline-flex min-h-[44px] max-w-[46%] items-center gap-1.5 rounded-full border border-[color:var(--filo-alto)] bg-[color:var(--velo)] pl-3 pr-3.5 text-[11px] font-black uppercase tracking-[0.1em] md:order-3 md:max-w-none">
                    <Star className="h-4 w-4 shrink-0 text-[color:var(--vermiglio)]" />
                    <span className="truncate">{mia ? nome(mia) : "La mia squadra"}</span>
                    <select aria-label="Scegli la tua squadra" value={mia ?? ""} onChange={(e) => scegliMia(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
                        <option value="">Nessuna</option>
                        {tutte.map((id) => (
                            <option key={id} value={id}>{nome(id)}</option>
                        ))}
                    </select>
                </label>

                <div role="group" aria-label="Vista delle coppe" className="flex w-full gap-0.5 rounded-full border border-[color:var(--filo)] bg-[color:var(--fondale)] p-[3px] md:w-auto">
                    {viste.map((v) => (
                        <button
                            key={v.k}
                            type="button"
                            aria-pressed={vista === v.k}
                            onClick={() => cambiaVista(v.k)}
                            className={cn(
                                "cp-premuto relative flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[11px] font-black uppercase tracking-[0.1em] md:flex-none",
                                vista === v.k ? "text-[color:var(--pece)]" : "text-[color:var(--fumo)]"
                            )}
                        >
                            {vista === v.k && (
                                <motion.span layoutId="cp-vista" className="absolute inset-0 rounded-full bg-[color:var(--calce)]" transition={{ type: "spring", stiffness: 480, damping: 36 }} />
                            )}
                            <v.icona className="relative h-4 w-4" />
                            <span className="relative">{v.label}</span>
                        </button>
                    ))}
                </div>
            </div>

            <div key={`${vista}-${giro}`}>
                {vista === "gironi" && (
                    <VistaGironi {...{ gir, dati, girone, setGirone, aperta, setAperta, mia, nome, nick }} />
                )}
                {vista === "partite" && (
                    <VistaPartite {...{ gir, dati, turno, setTurno, filtroG, setFiltroG, mia, q, nome, nick }} />
                )}
                {vista === "tabellone" && (
                    <VistaTabellone {...{ gir, dati, coppa, setCoppa, sim, setSim, accese, setAccese, mia, q, nome, nick, ridotto: !!ridotto }} />
                )}
            </div>
        </div>
    );
}

/* ====================================================================== gironi */
type BaseProps = {
    gir: ReturnType<typeof calcolaGironi>;
    dati: DatiCoppe;
    mia: number | null;
    nome: (id: number) => string;
    nick: (id: number) => string;
};

function Forma({ esiti, piccola }: { esiti: string[]; piccola?: boolean }) {
    return (
        <span className="flex gap-[3px]" aria-label="Ultimi risultati">
            {esiti.slice(-5).map((e, i) => (
                <i key={i} className={cn("grid place-items-center rounded-[5px] font-black not-italic", `forma-${e}`, piccola ? "h-[15px] w-[15px] text-[9px]" : "h-[18px] w-[18px] text-[10px]")}>
                    {e}
                </i>
            ))}
        </span>
    );
}

const TAGLI: Record<number, string> = { 1: "Super Lega · BYE", 4: "Super Lega · preliminare", 6: "Coppa UEFA · BYE", 9: "Coppa UEFA · preliminare" };

function VistaGironi({ gir, dati, girone, setGirone, aperta, setAperta, mia, nome, nick }: BaseProps & {
    girone: number; setGirone: (g: number) => void; aperta: number | null; setAperta: (a: number | null) => void;
}) {
    const righe = gir.classifiche[girone];
    const daGiocare = (dati.turniTotali - dati.turniGiocati);

    function obiettivi(id: number) {
        const r = gir.posizione[id];
        const c = gir.classifiche[girone];
        const gap = (pos: number) => c[pos - 1].pt - r.pt;
        const out: { t: string; su?: boolean }[] = [];
        if (r.pos <= 3) out.push({ t: `BYE Super Lega, ${r.pt - c[3].pt} pt sulla 4ª`, su: true });
        else if (r.pos <= 5) out.push({ t: `${gap(3)} pt dal 3° posto (BYE)`, su: true }, { t: `${r.pt - c[5].pt} pt sulla 6ª (zona UEFA)` });
        else if (r.pos <= 8) out.push({ t: `${gap(5)} pt dalla 5ª (Super Lega)`, su: true }, { t: `${r.pt - c[8].pt} pt sulla 9ª` });
        else out.push({ t: `${gap(8)} pt dall'8ª (BYE UEFA)`, su: true }, { t: `${gap(5)} pt dalla 5ª` });
        if (daGiocare > 0) out.push({ t: `${daGiocare} turni da giocare, ${daGiocare * 3} pt in palio` });
        return out;
    }

    return (
        <div className="space-y-2.5">
            <div role="tablist" aria-label="Gironi" className="no-scrollbar -mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
                {GIRONI.map((g, i) => {
                    const capo = gir.classifiche[g][0];
                    const sel = g === girone;
                    return (
                        <button
                            key={g}
                            role="tab"
                            aria-selected={sel}
                            onClick={() => { setGirone(g); setAperta(null); }}
                            className={cn(
                                "cp-entra scatto min-w-[132px] flex-1 snap-start rounded-[var(--ro-m)] border px-3 py-2.5 text-left",
                                sel ? "border-[color:var(--calce)] bg-[color:var(--calce)] text-[color:var(--pece)]" : "border-[color:var(--filo)] bg-[color:var(--fondale)]"
                            )}
                            style={{ ["--ritardo" as string]: `${i * 60}ms` }}
                        >
                            <small className={cn("flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em]", sel ? "text-[color:color-mix(in_srgb,var(--pece)_75%,transparent)]" : "text-[color:var(--fumo)]")}>
                                Girone {g}
                                {mia && dati.squadre[mia].girone === g && <span className="h-2 w-2 rounded-full bg-[color:var(--vermiglio)]" title="Qui c'è la tua squadra" />}
                            </small>
                            <b className="numerone block truncate text-[22px] uppercase">{nome(capo.id)}</b>
                            <span className={cn("block truncate text-xs", sel ? "text-[color:color-mix(in_srgb,var(--pece)_75%,transparent)]" : "text-[color:var(--fumo)]")}>in testa con {capo.pt} pt</span>
                        </button>
                    );
                })}
            </div>

            <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 px-0.5 text-xs text-[color:var(--fumo)]">
                {(["slBye", "slPre", "ueBye", "uePre"] as const).map((z) => (
                    <span key={z} className="inline-flex items-center gap-1.5">
                        <i className={cn("h-2.5 w-3.5 rounded-[3px]", `zona-${z}`)} />
                        {z === "slBye" ? "Super Lega, BYE" : z === "slPre" ? "Super Lega, preliminare" : z === "ueBye" ? "UEFA, BYE" : "UEFA, preliminare"}
                    </span>
                ))}
            </div>

            <div className="scheda overflow-hidden" role="tabpanel" aria-label={`Girone ${girone}`}>
                <div className="grid grid-cols-[34px_minmax(0,1fr)_56px] items-center gap-x-2.5 border-b border-[color:var(--filo)] bg-[color:var(--pece)] px-3.5 py-2 text-[10px] font-black uppercase tracking-[0.14em] text-[color:var(--fumo)] md:grid-cols-[40px_minmax(0,1fr)_112px_62px_58px]">
                    <span>#</span><span>Squadra</span>
                    <span className="hidden text-center md:block">Forma</span>
                    <span className="hidden text-right md:block">Gol</span>
                    <span className="text-right">Pt</span>
                </div>
                {righe.map((r, i) => {
                    const open = aperta === r.id;
                    const z = zonaDi(r.pos);
                    return (
                        <div key={r.id}>
                            {TAGLI[r.pos] && (
                                <div className="flex items-center gap-2.5 border-b border-[color:var(--filo)] bg-[color:var(--pece)] px-3.5 py-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--fumo)] after:h-0.5 after:flex-1 after:bg-[color:var(--filo)]">
                                    {TAGLI[r.pos]}
                                </div>
                            )}
                            <div
                                data-squadra={r.id}
                                className={cn("cp-entra relative border-b border-[color:var(--filo)] last:border-b-0", open && "cp-aperta",
                                    r.id === mia && "bg-gradient-to-r from-[color-mix(in_srgb,var(--vermiglio)_10%,transparent)] to-transparent")}
                                style={{ ["--ritardo" as string]: `${100 + i * 40}ms` }}
                            >
                                <span className={cn("absolute inset-y-0 left-0 w-[5px]", `zona-${z}`)} aria-hidden />
                                <button
                                    type="button"
                                    aria-expanded={open}
                                    onClick={() => setAperta(open ? null : r.id)}
                                    className="grid w-full grid-cols-[34px_minmax(0,1fr)_56px] items-center gap-x-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[color:var(--velo)] md:grid-cols-[40px_minmax(0,1fr)_112px_62px_58px]"
                                >
                                    <span className={cn("numerone grid h-8 w-8 place-items-center rounded-[var(--ro-s)] border text-[15px]",
                                        r.pos === 1 ? "luccica border-[color:var(--vermiglio)] text-[color:var(--su-colore)]"
                                            : r.pos <= 3 ? "border-[color:var(--calce)] bg-[color:var(--calce)] text-[color:var(--pece)]"
                                                : "border-[color:var(--filo)] text-[color:var(--fumo)]")}>
                                        {r.pos}
                                    </span>
                                    <span className="min-w-0">
                                        <b className="flex items-center gap-2 text-[15px]">
                                            <span className="truncate">{nome(r.id)}</span>
                                            {r.id === mia && <span className="shrink-0 rounded-[var(--ro-xs)] bg-[color:var(--vermiglio)] px-1.5 py-px text-[9px] font-black uppercase tracking-[0.14em] text-[color:var(--su-chiaro)]">La tua</span>}
                                        </b>
                                        <small className="mt-0.5 flex items-center gap-1 truncate text-xs text-[color:var(--fumo)]">
                                            {nick(r.id)} · {r.v}V {r.n}N {r.p}P
                                            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-300", open && "rotate-180")} />
                                        </small>
                                        <span className="mt-1 flex items-center gap-2 text-[11px] tabular-nums text-[color:var(--fumo)] md:hidden">
                                            <Forma esiti={r.forma} piccola /> {r.gf}:{r.gs}
                                        </span>
                                    </span>
                                    <span className="hidden justify-center md:flex"><Forma esiti={r.forma} /></span>
                                    <span className="hidden text-right text-[13px] font-bold tabular-nums text-[color:var(--fumo)] md:block">{r.gf}:{r.gs}</span>
                                    <span className="text-right">
                                        <span className="numerone block text-[28px] text-[color:var(--lario)]">{r.pt}</span>
                                        <small className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[color:var(--fumo)]">{numero(r.fp)} fp</small>
                                    </span>
                                </button>
                                <div className="cp-dettaglio">
                                    <div>
                                        <div className="grid gap-3 px-3.5 pb-4 pt-1 md:pl-16">
                                            <div className="flex flex-wrap gap-1.5">
                                                {open && obiettivi(r.id).map((o) => (
                                                    <span key={o.t} className={cn("rounded-full px-2.5 py-1 text-xs font-bold",
                                                        o.su ? "bg-[color-mix(in_srgb,var(--viola)_10%,transparent)] text-[color:var(--viola)]" : "bg-[color:var(--secca)] text-[color:var(--calce)]")}>
                                                        {o.t}
                                                    </span>
                                                ))}
                                            </div>
                                            <div className="grid gap-1.5">
                                                {gir.partite[r.id].map((m) => {
                                                    const avv = gir.posizione[m.avversario];
                                                    return (
                                                        <div key={m.turno} className={cn("grid grid-cols-[28px_22px_minmax(0,1fr)_auto] items-center gap-2 rounded-[var(--ro-s)] px-2.5 py-1.5 text-[13px]",
                                                            m.giocata ? "bg-[color:var(--pece)]" : "border border-dashed border-[color:var(--filo)]")}>
                                                            <span className="text-[10px] font-black uppercase tracking-[0.12em] text-[color:var(--fumo)]" title={`Turno ${m.turno}`}>T{m.turno}</span>
                                                            <span className={cn("grid h-[22px] w-[22px] place-items-center rounded-md text-[10px] font-black",
                                                                m.esito ? `forma-${m.esito}` : "border-[1.5px] border-dashed border-[color:var(--filo-alto)]")}>{m.esito ?? ""}</span>
                                                            <span className="truncate font-semibold">{nome(m.avversario)}</span>
                                                            <span className="whitespace-nowrap text-right tabular-nums">
                                                                {m.giocata ? (
                                                                    <>
                                                                        <b className="numerone text-base">{m.gol}–{m.golAvv}</b>
                                                                        <small className="ml-1.5 text-[color:var(--fumo)]">{numero(m.fp!)} a {numero(m.fpAvv!)}</small>
                                                                    </>
                                                                ) : (
                                                                    <small className="text-[color:var(--fumo)]">{avv.pos}ª · {avv.pt} pt</small>
                                                                )}
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

/* ===================================================================== partite */
function VistaPartite({ gir, dati, turno, setTurno, filtroG, setFiltroG, mia, q, nome, nick }: BaseProps & {
    turno: number; setTurno: (t: number) => void; filtroG: number; setFiltroG: (g: number) => void; q: string;
}) {
    const k = norm(q.trim());
    let ritardo = 0;
    const blocchi = GIRONI.filter((g) => !filtroG || filtroG === g).map((g) => {
        const partite = (dati.gironi[String(g)][turno - 1] || []).filter(
            (m) => !k || norm(`${nome(m[0])} ${nick(m[0])} ${nome(m[1])} ${nick(m[1])}`).includes(k)
        );
        return { g, partite };
    }).filter((b) => b.partite.length);

    return (
        <div className="space-y-3">
            <div role="group" aria-label="Turno" className="no-scrollbar -mx-1 flex snap-x gap-1.5 overflow-x-auto px-1 pb-1">
                {Array.from({ length: dati.turniTotali }, (_, i) => i + 1).map((t) => {
                    const gioc = t <= dati.turniGiocati;
                    return (
                        <button key={t} type="button" aria-pressed={t === turno} onClick={() => setTurno(t)}
                            className={cn("cp-premuto min-w-[74px] shrink-0 snap-start rounded-[var(--ro-s)] border px-2.5 py-2 text-center",
                                t === turno ? "border-[color:var(--calce)] bg-[color:var(--calce)] text-[color:var(--pece)]" : "border-[color:var(--filo)] bg-[color:var(--fondale)]",
                                !gioc && "border-dashed")}>
                            <b className="numerone block text-xl">{t}</b>
                            <small className={cn("mt-1 block text-[9px] font-black uppercase tracking-[0.14em]", t === turno ? "text-[color:color-mix(in_srgb,var(--pece)_70%,transparent)]" : "text-[color:var(--fumo)]")}>
                                {gioc ? `G${dati.primaGiornataLega + t - 1}` : t === dati.turniGiocati + 1 ? "Prossimo" : "Da giocare"}
                            </small>
                        </button>
                    );
                })}
            </div>
            <div role="group" aria-label="Girone" className="no-scrollbar flex gap-1.5 overflow-x-auto">
                {[0, 1, 2, 3, 4].map((g) => (
                    <button key={g} type="button" aria-pressed={filtroG === g} onClick={() => setFiltroG(g)}
                        className={cn("cp-premuto min-h-9 shrink-0 rounded-full border px-3 text-[11px] font-black uppercase tracking-[0.08em]",
                            filtroG === g ? "border-[color:var(--calce)] bg-[color:var(--calce)] text-[color:var(--pece)]" : "border-[color:var(--filo)] bg-[color:var(--fondale)] text-[color:var(--fumo)]")}>
                        {g ? `Girone ${g}` : "Tutti"}
                    </button>
                ))}
            </div>

            {blocchi.length === 0 && <div className="scheda p-7 text-center text-[color:var(--fumo)]">Nessuna partita con questo nome nel turno {turno}.</div>}

            {blocchi.map(({ g, partite }) => (
                <div key={g}>
                    <span className={cn("timbro mb-2", g % 2 ? "bg-[color:var(--lario)] text-[color:var(--su-colore)]" : "bg-[color:var(--vermiglio)] text-[color:var(--su-chiaro)]")}>
                        Girone {g}
                    </span>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {partite.map((m) => {
                            const gioc = giocata(m);
                            const tua = m[0] === mia || m[1] === mia;
                            const sfida = gioc ? null : sfidaDiZona(gir.posizione[m[0]].pos, gir.posizione[m[1]].pos);
                            ritardo += 35;
                            const lato = (id: number, fp?: number, gol?: number, golAvv?: number) => {
                                const esito = gol === undefined ? "" : gol > golAvv! ? "vince" : gol < golAvv! ? "perde" : "";
                                return (
                                    <div className="grid grid-cols-[minmax(0,1fr)_auto_38px] items-center gap-2.5">
                                        <span className={cn("truncate text-sm", esito === "perde" ? "font-medium text-[color:var(--fumo)]" : "font-bold")}><Evidenzia testo={nome(id)} q={q} /></span>
                                        <span className="text-xs tabular-nums text-[color:var(--fumo)]">
                                            {fp !== undefined ? `${numero(fp)} fp` : `${gir.posizione[id].pos}ª · ${gir.posizione[id].pt} pt`}
                                        </span>
                                        <span className={cn("numerone text-right text-[26px]", esito === "vince" ? "text-[color:var(--lario)]" : esito === "perde" ? "text-[color:var(--fumo)]" : "")}>
                                            {gol ?? ""}
                                        </span>
                                    </div>
                                );
                            };
                            return (
                                <article key={`${m[0]}-${m[1]}`}
                                    className={cn("scheda scatto scatto-lario cp-entra grid gap-1.5 px-3 py-2.5", tua && "ring-2 ring-[color:var(--vermiglio)]")}
                                    style={{ ["--ritardo" as string]: `${ritardo}ms` }}>
                                    {gioc ? lato(m[0], m[2], m[4], m[5]) : lato(m[0])}
                                    {gioc ? lato(m[1], m[3], m[5], m[4]) : lato(m[1])}
                                    <div className="flex items-center justify-between border-t border-[color:var(--filo)] pt-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-[color:var(--fumo)]">
                                        <span>{gioc ? (m[4] === m[5] ? "Pareggio" : `Scarto ${Math.abs(m[4] - m[5])} gol`) : `Turno ${turno}`}</span>
                                        {sfida ? <span className="text-[color:var(--vermiglio-testo)]">{sfida}</span> : gioc ? <span>{numero(m[2] + m[3])} fp in campo</span> : null}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </div>
            ))}

            <details className="scheda group overflow-hidden">
                <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3.5 font-extrabold [&::-webkit-details-marker]:hidden">
                    <Swords className="h-4 w-4 text-[color:var(--lario)]" />
                    Come i fantapunti diventano gol
                    <ChevronDown className="ml-auto h-4 w-4 text-[color:var(--fumo)] transition-transform group-open:rotate-180" />
                </summary>
                <div className="grid grid-cols-4 gap-1 px-4 pb-2.5 sm:grid-cols-8">
                    {[["0", "sotto 66"], ["1", "66–70"], ["2", "70,5–74"], ["3", "74,5–78"], ["4", "78,5–82"], ["5", "82,5–86"], ["6", "86,5–90"], ["+1", "ogni 4"]].map(([g, f], i) => (
                        <div key={g} className="rounded-[var(--ro-xs)] px-0.5 py-2 text-center" style={{ background: `color-mix(in srgb, var(--lario) ${6 + i * 5}%, var(--secca))` }}>
                            <b className="numerone block text-[22px]">{g}</b>
                            <small className="mt-1 block text-[10px] tabular-nums text-[color:var(--fumo)]">{f}</small>
                        </div>
                    ))}
                </div>
                <p className="max-w-[70ch] px-4 pb-4 text-[13px] text-[color:var(--fumo)]">
                    Verificata su tutte le partite già giocate. Il 2° e il 3° di giornata non c&apos;entrano: conta solo il punteggio della formazione di coppa.
                </p>
            </details>
        </div>
    );
}

/* =================================================================== tabellone */
function VistaTabellone({ gir, dati, coppa, setCoppa, sim, setSim, accese, setAccese, mia, q, nome, nick, ridotto }: BaseProps & {
    coppa: Coppa; setCoppa: (c: Coppa) => void; sim: Record<Coppa, Risultati | null>; setSim: (s: Record<Coppa, Risultati | null>) => void;
    accese: number; setAccese: (n: number) => void; q: string; ridotto: boolean;
}) {
    const t = useMemo(() => costruisciTabellone(gir, dati, coppa), [gir, dati, coppa]);
    const ris = sim[coppa];
    const k = norm(q.trim());
    const tappe = mia ? percorso(t, mia) : [];
    const premi = coppa === "sl" ? SUPER_LEGA : COPPA_UEFA;
    const [disegna] = useState(!ridotto);

    function simula() {
        if (ris) {
            setSim({ ...sim, [coppa]: null });
            return;
        }
        setSim({ ...sim, [coppa]: simulaTabellone(t) });
        if (ridotto) return;
        // un turno alla volta, dal preliminare alla finale
        setAccese(0);
        [1, 2, 3, 4, 5].forEach((c, i) => setTimeout(() => setAccese(c), 220 + i * 420));
    }

    function Riga({ m, lato }: { m: IncontroTabellone; lato: "a" | "b" }) {
        const orig: Lato = m[lato];
        const sq = risolvi(orig, ris);
        if (!sq)
            return (
                <div className="grid h-[23px] grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-1.5 px-[3px]">
                    <span className="h-[19px] w-[19px] rounded-[5px] border-[1.5px] border-dashed border-[color:var(--filo-alto)]" />
                    <b className="truncate text-[11.5px] font-semibold italic text-[color:var(--fumo)]">{etichettaLato(orig)}</b>
                </div>
            );
        const r = ris?.[m.id];
        const stato = r ? (r.vince.id === sq.id ? "vince" : "perde") : "";
        const hit = k && norm(`${nome(sq.id)} ${nick(sq.id)}`).includes(k);
        return (
            <div className={cn("grid h-[23px] grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-1.5 rounded-[7px] px-[3px] text-[12.5px] transition-opacity",
                sq.id === mia && "bg-[color:var(--vermiglio)] text-[color:var(--su-chiaro)]",
                stato === "perde" && (sq.id === mia ? "opacity-75" : "opacity-40"),
                hit && "ring-2 ring-inset ring-[color:var(--lario)]")}>
                <span className={cn("grid h-[19px] w-[19px] place-items-center rounded-[5px] text-[10px] font-black tabular-nums", sq.id === mia ? "bg-white/45" : "bg-[color:var(--secca)]")} title={`Testa di serie ${sq.seed}`}>{sq.seed}</span>
                <b className={cn("truncate", stato === "vince" ? "font-black" : "font-bold")}>{nome(sq.id)}</b>
                <i className={cn("text-[9.5px] font-extrabold not-italic tabular-nums", sq.id === mia ? "" : "text-[color:var(--fumo)]")}>
                    G{sq.girone}·{sq.pos}ª{stato === "vince" && <span className="text-[color:var(--lario)]"> ▸</span>}
                </i>
            </div>
        );
    }

    function Card({ id }: { id: string }) {
        const m = t.incontri[id];
        if (!m) return null;
        return (
            <div className={cn("cp-m", tappe.includes(id) && "percorso")}>
                <div className="mb-0.5 flex justify-between text-[9px] font-black uppercase tracking-[0.13em] text-[color:var(--fumo)]">
                    <span>{id === "F" ? "Finale" : id === "F3" ? "3° posto" : id}</span>
                    <span>{GIORNATE_TURNO[id[0]]}</span>
                </div>
                <Riga m={m} lato="a" />
                <Riga m={m} lato="b" />
            </div>
        );
    }
    const cella = (id: string, col: number, r1: number, r2: number, cls: string) => (
        <div key={id} data-col={col} className={cn("cp-cella", cls, ris && (col <= accese ? "accesa" : "attesa"))} style={{ gridColumn: col, gridRow: `${r1} / ${r2}` }}>
            <Card id={id} />
        </div>
    );
    const campione = ris?.F?.vince;

    // la strada della squadra scelta, con gli avversari già noti
    let strada: React.ReactNode = null;
    if (mia) {
        const pos = gir.posizione[mia].pos;
        const qui = (coppa === "sl") === (pos <= 5);
        if (!qui) {
            strada = (
                <div className="flex gap-3 rounded-[var(--ro-m)] bg-[color:var(--calce)] p-3.5 text-[color:var(--pece)]">
                    <Route className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--vermiglio)]" />
                    <p className="text-sm"><b className="text-white">{nome(mia)}</b> oggi è in {coppa === "sl" ? "Coppa UEFA" : "Super Lega"}: passa all&apos;altro tabellone per vedere la sua strada.</p>
                </div>
            );
        } else {
            const passi: React.ReactNode[] = [];
            for (const id of tappe) {
                const m = t.incontri[id];
                const a = risolvi(m.a, ris);
                const b = risolvi(m.b, ris);
                const mioA = (a && a.id === mia) || (!("seed" in m.a) && tappe.includes(m.a.da));
                const altro = mioA ? b : a;
                const altroOrig = mioA ? m.b : m.a;
                const avv = altro ? nome(altro.id) : !("seed" in altroOrig) && altroOrig.da[0] === "P" ? `chi passa il preliminare ${altroOrig.da.slice(1)}` : null;
                const tipo = { P: "Preliminare", O: "Ottavo", Q: "Quarto", S: "Semifinale", F: "Finale" }[id[0]];
                passi.push(
                    <li key={id} className="flex flex-wrap items-baseline gap-x-2 text-[13px] text-[color:color-mix(in_srgb,var(--pece)_85%,transparent)]">
                        <b className="text-white">{tipo} {id.length > 1 ? id.slice(1) : ""}</b>
                        {avv ? `contro ${avv}` : "contro chi esce dall'altra parte"}
                        <small className="text-[11px] text-[color:color-mix(in_srgb,var(--pece)_60%,transparent)]">{GIORNATE_TURNO[id[0]]}</small>
                    </li>
                );
                if (ris?.[id]?.perde.id === mia) {
                    passi.push(<li key={`${id}-x`} className="text-[13px] text-[color:color-mix(in_srgb,var(--pece)_85%,transparent)]">Fuori qui nella simulazione</li>);
                    break;
                }
            }
            strada = (
                <div className="flex gap-3 rounded-[var(--ro-m)] bg-[color:var(--calce)] p-3.5 text-[color:var(--pece)]">
                    <Route className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--vermiglio)]" />
                    <div className="min-w-0">
                        <p className="text-sm"><b className="text-white">La strada di {nome(mia)}</b>, se finisse oggi.</p>
                        <ol className="mt-2 grid list-decimal gap-1 pl-5 marker:font-black marker:text-[color:var(--vermiglio)]">{passi}</ol>
                    </div>
                </div>
            );
        }
    }

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div role="group" aria-label="Coppa" className="flex gap-0.5 rounded-full border border-[color:var(--filo)] bg-[color:var(--fondale)] p-[3px]">
                    {([["sl", "Super Lega", Trophy], ["ue", "Coppa UEFA", Star]] as const).map(([c, label, Icona]) => (
                        <button key={c} type="button" aria-pressed={coppa === c} onClick={() => setCoppa(c)}
                            className={cn("cp-premuto relative flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[11px] font-black uppercase tracking-[0.1em]",
                                coppa === c ? "text-[color:var(--pece)]" : "text-[color:var(--fumo)]")}>
                            {coppa === c && <motion.span layoutId="cp-coppa" className="absolute inset-0 rounded-full bg-[color:var(--calce)]" transition={{ type: "spring", stiffness: 480, damping: 36 }} />}
                            <Icona className="relative h-4 w-4" />
                            <span className="relative">{label}</span>
                        </button>
                    ))}
                </div>
                <button type="button" onClick={simula}
                    className="cp-premuto inline-flex min-h-10 items-center gap-2 rounded-full border border-[color:var(--filo-alto)] bg-[color:var(--velo-alto)] px-3.5 text-[11px] font-black uppercase tracking-[0.1em] hover:border-[color:var(--lario)]">
                    {ris ? <RotateCcw className="h-4 w-4" /> : <Swords className="h-4 w-4" />}
                    {ris ? "Azzera" : "Simula il torneo"}
                </button>
            </div>

            {strada}

            <div className="scheda border-l-[5px] border-l-[color:var(--vermiglio)] px-3.5 py-3 text-sm leading-relaxed">
                <b>Se finisse oggi.</b> Classifiche dopo il turno {dati.turniGiocati} di {dati.turniTotali}: cambiano a ogni giornata. Gli incroci seguono la regola qui sotto.
                {ris && <> <b>Simulazione:</b> passa chi ha la media fantapunti più alta nei gironi. È un gioco, non un pronostico.</>}
            </div>

            <div className="scheda overflow-x-auto px-4 pb-5 pt-3.5">
                <div className="cp-albero-t mb-1.5">
                    {["Preliminare", "Ottavi", "Quarti", "Semifinali", "Finale"].map((x, i) => (
                        <div key={x} className="numerone text-[17px] uppercase" style={{ gridColumn: i + 1 }}>{x}</div>
                    ))}
                </div>
                <div className={cn("cp-albero", disegna && "disegna")}>
                    {[["P4", 1], ["P1", 4], ["P2", 5], ["P3", 8]].map(([id, r]) => cella(id as string, 1, r as number, (r as number) + 1, "esce"))}
                    {["O1", "O2", "O3", "O4", "O5", "O6", "O7", "O8"].map((id, i) => cella(id, 2, i + 1, i + 2, cn("esce", /O[1458]/.test(id) && "entra1")))}
                    {["Q1", "Q2", "Q3", "Q4"].map((id, i) => cella(id, 3, i * 2 + 1, i * 2 + 3, "esce entra"))}
                    {cella("S1", 4, 1, 5, "esce entra")}
                    {cella("S2", 4, 5, 9, "esce entra")}
                    <div data-col={5} className={cn("cp-cella entra", ris && (accese >= 5 ? "accesa" : "attesa"))} style={{ gridColumn: 5, gridRow: "1 / 9" }}>
                        {campione && accese >= 5 && (
                            <div className="cp-campione absolute inset-x-0 bottom-[calc(50%+50px)] rounded-[var(--ro-m)] bg-[color:var(--viola)] px-2.5 py-3 text-center text-[color:var(--su-colore)] shadow-[0_18px_40px_-16px_color-mix(in_srgb,var(--viola)_70%,transparent)]">
                                <Trophy className="mx-auto h-7 w-7 text-[hsl(var(--accent-yellow))]" />
                                <small className="mt-0.5 block text-[9px] font-black uppercase tracking-[0.16em] opacity-80">{coppa === "sl" ? "Vince la Super Lega" : "Vince la Coppa UEFA"}</small>
                                <b className="numerone my-0.5 block text-[22px] uppercase leading-tight">{nome(campione.id)}</b>
                                <span className="text-xs font-extrabold">{premi[0].importo} 🍆</span>
                            </div>
                        )}
                        <Card id="F" />
                        {coppa === "sl" && <div className="absolute inset-x-0 top-[calc(50%+58px)]"><Card id="F3" /></div>}
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {premi.map((p) => (
                    <div key={p.titolo} className="scheda px-3.5 py-3">
                        <small className="block text-[10px] font-black uppercase tracking-[0.14em] text-[color:var(--fumo)]">{p.titolo}</small>
                        <b className="numerone mt-1.5 block text-[28px] text-[color:var(--viola)]">{p.importo} 🍆</b>
                    </div>
                ))}
            </div>

            <details className="scheda group overflow-hidden">
                <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3.5 font-extrabold [&::-webkit-details-marker]:hidden">
                    <BookOpen className="h-4 w-4 text-[color:var(--viola)]" />
                    Teste di serie e regola degli incroci
                    <ChevronDown className="ml-auto h-4 w-4 text-[color:var(--fumo)] transition-transform group-open:rotate-180" />
                </summary>
                <ol className="grid max-w-[78ch] list-decimal gap-1 px-4 pb-2.5 pl-9 text-[13.5px] leading-relaxed">
                    <li>Teste di serie 1–20: prima il piazzamento nel girone, poi i punti nel girone, poi i fantapunti.</li>
                    <li>Preliminare: 13ª–20ª, 14ª–19ª, 15ª–18ª, 16ª–17ª.</li>
                    <li>Ottavi a tabellone fisso: 1–16, 8–9, 5–12, 4–13 nella parte alta; 3–14, 6–11, 7–10, 2–15 in quella bassa. Le teste di serie 13–16 sono le vincenti del preliminare.</li>
                    <li>Due squadre dello stesso girone non si incrociano finché si può evitare: si scambia la peggio piazzata con quella della partita accanto.</li>
                    <li>Andata in casa della peggio piazzata, ritorno in casa della testa di serie. Per le parità valgono le regole del regolamento.</li>
                </ol>
                {t.scambi.length > 0 && (
                    <p className="px-4 pb-2.5 text-[13px] text-[color:var(--fumo)]"><b className="text-[color:var(--calce)]">Scambi applicati oggi:</b> {t.scambi.join(" ")}</p>
                )}
                <div className="flex flex-wrap gap-1.5 px-4 pb-4">
                    {t.teste.map((x) => (
                        <span key={x.id} className={cn("inline-flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-xs font-bold",
                            x.id === mia ? "bg-[color:var(--vermiglio)] text-[color:var(--su-chiaro)]" : "bg-[color:var(--pece)]")}>
                            <i className="grid h-5 w-5 place-items-center rounded-full bg-[color:var(--calce)] text-[10px] not-italic text-[color:var(--pece)]">{x.seed}</i>
                            {nome(x.id)}
                            <small className="font-semibold opacity-70">G{x.girone}·{x.pos}ª</small>
                        </span>
                    ))}
                </div>
            </details>
        </div>
    );
}

