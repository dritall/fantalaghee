"use client";

import { Suspense, useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, AlertCircle, Trophy, CalendarDays, ChevronDown, RotateCcw } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { WaitingFirstMatchday } from "@/components/ui/WaitingFirstMatchday";
import { CURRENT_SEASON } from "@/lib/seasons";
import { toNumber, stripDecorations, formattaMigliaia } from "@/lib/numbers";
import { punteggiDiGiornata, primoESecondo } from "@/lib/verdetto-storico";
import { SeasonBanner } from "@/components/ui/SeasonBanner";
import { SeasonPill } from "@/components/ui/SeasonPill";
import { SelettoreGiornata } from "@/components/ui/SelettoreGiornata";

function dueDecimali(n: number) {
    const c = Math.round(n * 100) / 100;
    return Math.abs(c - Math.round(c)) < 0.005 ? String(Math.round(c)) : c.toFixed(2);
}

function UltimeCinque({ scores }: { scores: number[] }) {
    if (scores.length === 0) return <span className="text-[color:var(--fumo)]">–</span>;
    return (
        <span className="inline-flex items-center gap-0.5">
            {scores.map((s, i) => {
                const tone =
                    s >= 80
                        ? "bg-[color:var(--viola)] text-[color:var(--su-colore)]"
                        : s >= 70
                          ? "bg-[color:var(--calce)] text-[color:var(--pece)]"
                          : s < 66
                            ? "bg-[color-mix(in_srgb,var(--vermiglio)_15%,transparent)] text-[color:var(--vermiglio)]"
                            : "bg-[color:var(--velo-alto)] text-[color:var(--calce)]";
                return (
                    <span
                        key={i}
                        title={`G-${scores.length - 1 - i === 0 ? "ultima" : scores.length - i}`}
                        className={`min-w-[2.1rem] rounded px-1 py-0.5 text-center text-[10px] font-black tabular-nums ${tone}`}
                    >
                        {dueDecimali(s)}
                    </span>
                );
            })}
        </span>
    );
}

/** 1052.5 → "1.052,5": deterministico, niente toLocaleString */
function numeroIt(n: number): string {
    const intero = Math.trunc(n);
    const dec = Math.round(Math.abs(n - intero) * 100);
    const parte = dec === 0 ? "" : dec % 10 === 0 ? `,${dec / 10}` : `,${String(dec).padStart(2, "0")}`;
    return formattaMigliaia(intero) + parte;
}

/** Il totale che sale dal valore della giornata prima a quello di adesso. */
function Conta({ da, a, via, fine }: { da: number; a: number; via: boolean; fine: string }) {
    const [v, setV] = useState<number | null>(null);
    useEffect(() => {
        if (!via) {
            setV(da);
            return;
        }
        let raf = 0;
        const t0 = performance.now();
        const passo = (t: number) => {
            const p = Math.min(1, (t - t0) / 1000);
            setV(da + (a - da) * (1 - Math.pow(1 - p, 4)));
            if (p < 1) raf = requestAnimationFrame(passo);
            else setV(null);
        };
        raf = requestAnimationFrame(passo);
        return () => cancelAnimationFrame(raf);
    }, [da, a, via]);
    return <>{v === null ? fine : numeroIt(Math.round(v * 2) / 2)}</>;
}

function Delta({ d }: { d: number }) {
    if (!d) return null;
    return (
        <motion.span
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, delay: 0.6 }}
            aria-label={d > 0 ? `salita di ${d}` : `scesa di ${-d}`}
            className={cn(
                "ml-1.5 inline-flex items-center rounded-md px-1.5 py-px align-[2px] text-[10px] font-black tabular-nums tracking-normal",
                d > 0 ? "bg-[color-mix(in_srgb,var(--lario)_15%,transparent)] text-[color:var(--lario)]" : "bg-[color-mix(in_srgb,var(--vermiglio)_15%,transparent)] text-[color:var(--vermiglio-testo)]"
            )}
        >
            {d > 0 ? "▲" : "▼"}
            {Math.abs(d)}
        </motion.span>
    );
}

function ClassificaContent() {
    const searchParams = useSearchParams();
    const stagione = searchParams.get("stagione") || CURRENT_SEASON;

    const [leaderboard, setLeaderboard] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [mobileView, setMobileView] = useState<"totale" | "giornata">("totale");
    /** giornata scelta nel selettore; null finché non si sceglie, e allora vale l'ultima giocata */
    const [giornataScelta, setGiornataScelta] = useState<number | null>(null);
    const [mostraExtra, setMostraExtra] = useState(false);
    /** false: la lista è ancora nell'ordine della giornata prima; poi scivola */
    const [assestato, setAssestato] = useState(false);
    const ridotto = useReducedMotion();
    const tabellaRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        async function fetchData() {
            setLoading(true);
            try {
                const res = await fetch(`/api/classifica?stagione=${stagione}`);
                const data = await res.json().catch(() => null);
                // la rotta risponde con `error` invece di una classifica finta
                if (!res.ok || data?.error) {
                    throw new Error(data?.error || 'classifica non raggiungibile');
                }
                setLeaderboard(data.classifica || []);
            } catch (err: any) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        }
        fetchData();
    }, [stagione]);

    // All'apertura la classifica parte com'era prima dell'ultima giornata e
    // scivola nell'ordine di adesso: si vede chi è salito e chi è sceso.
    useEffect(() => {
        if (loading || leaderboard.length === 0) return;
        if (ridotto) {
            setAssestato(true);
            return;
        }
        setAssestato(false);
        const t = window.setTimeout(() => setAssestato(true), 700);
        return () => window.clearTimeout(t);
    }, [loading, leaderboard, ridotto]);

    const rivedi = () => {
        setAssestato(false);
        window.setTimeout(() => setAssestato(true), 700);
    };

    // Scegliere una giornata sul desktop non serve a niente se la colonna resta
    // fuori schermo: la tabella ci scorre sopra da sola.
    useEffect(() => {
        if (giornataScelta === null) return;
        tabellaRef.current
            ?.querySelector(`[data-giornata="${giornataScelta}"]`)
            ?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }, [giornataScelta]);

    // Le giornate si ricavano dalle colonne che il foglio espone davvero: se
    // una intestazione cambia o ne manca una, la tabella segue il dato invece
    // di mostrare buchi. G1..G38 resta come ripiego finché non arrivano righe.
    const matchdays = (() => {
        const found = new Set<string>();
        leaderboard.forEach((team) => {
            Object.keys(team || {}).forEach((k) => {
                if (/^G\s*\d{1,2}$/i.test(k.trim())) found.add(k);
            });
        });
        if (found.size === 0) return Array.from({ length: 38 }, (_, i) => `G${i + 1}`);
        return Array.from(found).sort(
            (a, b) => parseInt(a.replace(/\D/g, ""), 10) - parseInt(b.replace(/\D/g, ""), 10)
        );
    })();

    // Una giornata è giocata solo se qualcuno ha un punteggio vero: il foglio
    // riempie di zeri le colonne future, e senza questo filtro il campionato
    // appena iniziato mostrerebbe 37 giornate tutte "vinte" a zero punti.
    const isGiocata = (g: string) =>
        leaderboard.some((team) => {
            const n = toNumber(team[g]);
            return n !== null && n > 0;
        });
    const matchdaysGiocate = matchdays.filter(isGiocata);

    // Ultima giornata giocata: serve un punteggio vero, non una cella
    // riempita da una formula con stringa vuota o uno zero di comodo.
    const lastPlayedMatchday = matchdaysGiocate[matchdaysGiocate.length - 1] ?? matchdays[0];

    // Totale e posizione prima dell'ultima giornata giocata
    const totaleOra = (team: any) => toNumber(team.Generale) ?? 0;
    const totalePrima = (team: any) =>
        matchdaysGiocate.length > 1 ? totaleOra(team) - (toNumber(team[lastPlayedMatchday]) ?? 0) : totaleOra(team);
    const ordinePrima = [...leaderboard].sort((a, b) => totalePrima(b) - totalePrima(a));
    const posPrima = new Map<string, number>(ordinePrima.map((t, i) => [String(t.Team), i]));
    const deltaDi = (team: any, index: number) =>
        matchdaysGiocate.length > 1 ? (posPrima.get(String(team.Team)) ?? index) - index : 0;
    const capolista = leaderboard.length ? totaleOra(leaderboard[0]) : 0;
    const ultimoTot = leaderboard.length ? Math.min(...leaderboard.map(totaleOra)) : 0;
    const ordineTotale = assestato ? leaderboard : ordinePrima;
    const molla = { type: "spring" as const, stiffness: 140, damping: 22, mass: 0.9 };

    // Miglior punteggio di ogni giornata, e il secondo: dal 26/27 anche chi
    // arriva secondo nel turno prende un premio, quindi va evidenziato.
    // Stessa regola (e stessa funzione) di Tabellone e del Verdetto: il
    // secondo è il primo punteggio *diverso* dal migliore, pari merito
    // compresi.
    const bestPerMatchday: Record<string, number> = {};
    const secondPerMatchday: Record<string, number> = {};
    matchdaysGiocate.forEach((g) => {
        const piazzamenti = primoESecondo(punteggiDiGiornata(leaderboard, parseInt(g.replace(/\D/g, ""), 10)));
        if (!piazzamenti) return;
        bestPerMatchday[g] = piazzamenti.primo.punteggio;
        if (piazzamenti.secondo) secondPerMatchday[g] = piazzamenti.secondo.punteggio;
    });

    // Numeri delle giornate giocate, per il selettore
    const numeriGiocati = matchdaysGiocate.map((g) => parseInt(g.replace(/\D/g, ""), 10));

    const extraDi = (team: any) => {
        const scores = matchdaysGiocate
            .map((g) => toNumber(team[g]))
            .filter((n): n is number => n !== null);
        const n = scores.length;
        const media = n ? scores.reduce((a, b) => a + b, 0) / n : null;
        return {
            media,
            last5: scores.slice(-5),
            nick: String(team.NickName || team.Mister || "").trim(),
        };
    };

    // Colonna mostrata: quella scelta nel menu, altrimenti l'ultima giocata
    const colonnaGiornata =
        giornataScelta !== null
            ? matchdays.find((g) => parseInt(g.replace(/\D/g, ""), 10) === giornataScelta) ?? lastPlayedMatchday
            : lastPlayedMatchday;

    // Classifica della sola giornata scelta, ordinata per punteggio della giornata
    const giornataBoard = [...leaderboard]
        .map((team) => ({ ...team, _giornataScore: toNumber(team[colonnaGiornata]) ?? 0 }))
        .sort((a, b) => b._giornataScore - a._giornataScore);

    if (loading) return (
        <div className="min-h-screen flex justify-center items-center">
            <Loader2 className="w-10 h-10 text-primary animate-spin" />
        </div>
    );

    if (error) return (
        <div className="min-h-screen flex justify-center items-center p-4">
            <div className="bg-red-500/10 p-6 rounded-xl border border-red-500/20 text-red-500 flex flex-col items-center gap-2">
                <AlertCircle className="w-8 h-8" />
                <span>Errore caricamento: {error}</span>
            </div>
        </div>
    );

    // Stagione non ancora iniziata: nessuna giornata con un punteggio vero
    const isPreSeason = leaderboard.length === 0 || matchdaysGiocate.length === 0;

    if (isPreSeason) return (
        <main className="min-h-screen pt-24 pb-8 px-4 md:px-8 flex flex-col relative">
            <div className="relative z-30 flex flex-col flex-1 max-w-6xl mx-auto w-full">
                <SeasonBanner />
                <div className="my-6">
                    <h1 className="text-3xl md:text-5xl font-black font-oswald uppercase tracking-tight text-3d-metallic mb-3">Classifica Generale</h1>
                    <SeasonPill stagione={stagione} />
                </div>
                <WaitingFirstMatchday subtitle="La classifica si popolerà dopo la prima giornata di campionato." />
            </div>
        </main>
    );

    return (
        <main className="min-h-screen pt-28 pb-10 px-4 md:px-8 flex flex-col relative">

            <div className="relative z-30 flex flex-col flex-1 max-w-6xl mx-auto w-full">
                <SeasonBanner />

                <div data-rivela className="my-6 flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-3xl md:text-5xl font-black font-oswald uppercase tracking-tight text-3d-metallic mb-3">
                            Classifica Generale
                        </h1>
                        <SeasonPill stagione={stagione} />
                    </div>
                    <div className="flex flex-col items-start sm:items-end gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <SelettoreGiornata
                                giornate={numeriGiocati}
                                valore={giornataScelta}
                                onChange={(g) => {
                                    setGiornataScelta(g);
                                    if (g !== null) setMobileView("giornata");
                                }}
                                etichettaGenerale={`Ultima giocata · ${lastPlayedMatchday}`}
                            />
                            <button
                                type="button"
                                aria-pressed={mostraExtra}
                                onClick={() => setMostraExtra((v) => !v)}
                                className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-black uppercase tracking-wider",
                                    mostraExtra
                                        ? "border-[color:var(--calce)] bg-[color:var(--calce)] text-[color:var(--pece)]"
                                        : "border-[color:var(--filo)] text-[color:var(--fumo)]"
                                )}
                            >
                                Media e U5
                                <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", mostraExtra && "rotate-180")} />
                            </button>
                            {matchdaysGiocate.length > 1 && (
                                <button
                                    type="button"
                                    onClick={rivedi}
                                    className="cp-premuto inline-flex items-center gap-1.5 rounded-full border border-[color:var(--filo)] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[color:var(--fumo)] hover:border-[color:var(--lario)] hover:text-[color:var(--calce)]"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Rivedi la {lastPlayedMatchday}
                                </button>
                            )}
                        </div>
                        <p className="text-[color:var(--fumo)] text-[11px] hidden sm:block">
                            Evidenziati il <span className="bg-[color:var(--viola)] text-[color:var(--su-colore)] px-1.5 py-0.5 font-black">1º</span> e il <span className="bg-[color:var(--calce)] text-[color:var(--pece)] px-1.5 py-0.5 font-black">2º</span> punteggio di ogni giornata
                        </p>
                    </div>
                </div>

                {/* ===== TELEFONO: card per squadra ===== */}
                <div className="sm:hidden">
                    <div className="flex gap-1 mb-4 p-1 rounded-full border border-[color:var(--filo)] bg-[color:var(--fondale)] w-fit">
                        {([
                            { key: "totale" as const, label: "Totale", icon: Trophy },
                            { key: "giornata" as const, label: colonnaGiornata, icon: CalendarDays },
                        ]).map((v) => (
                            <button
                                key={v.key}
                                onClick={() => setMobileView(v.key)}
                                aria-pressed={mobileView === v.key}
                                className={cn(
                                    "relative flex items-center gap-1.5 px-4 py-2 text-xs font-black uppercase tracking-wider transition-colors",
                                    mobileView === v.key ? "text-[color:var(--pece)]" : "text-[color:var(--fumo)]"
                                )}
                            >
                                {mobileView === v.key && (
                                    <span className="absolute inset-0 rounded-full bg-[color:var(--calce)]" />
                                )}
                                <v.icon className="relative w-3.5 h-3.5" />
                                <span className="relative">{v.label}</span>
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-col gap-2">
                        {(mobileView === "totale" ? ordineTotale : giornataBoard)?.map((team, index) => {
                            const extra = extraDi(team);
                            const value = stripDecorations(mobileView === "totale" ? team.Generale : team[colonnaGiornata]) || "-";
                            const posVera = leaderboard.indexOf(team);
                            const quota = Math.max(4, Math.round(((totaleOra(team) - ultimoTot + 20) / (capolista - ultimoTot + 20)) * 100));
                            return (
                                <motion.div
                                    layout={mobileView === "totale" && !ridotto ? "position" : false}
                                    transition={molla}
                                    key={team.Team || index}
                                    className={cn(
                                        "relative flex items-center gap-3 p-3.5 rounded-[var(--ro-m)] border transition-colors",
                                        "shadow-[0_1px_2px_rgba(11,34,51,0.05),0_8px_20px_-14px_rgba(11,34,51,0.3)]",
                                        "bg-[color:var(--fondale)]",
                                        index === 0
                                            ? "border-[color:var(--vermiglio)]"
                                            : index < 3
                                              ? "border-[color:color-mix(in_srgb,var(--calce)_40%,transparent)]"
                                              : "border-[color:var(--filo)]"
                                    )}
                                >
                                    <span
                                        className={cn(
                                            "numerone w-9 h-9 shrink-0 flex items-center justify-center text-sm rounded-[var(--ro-s)]",
                                            index === 0
                                                ? "luccica text-[color:var(--su-colore)]"
                                                : index < 3
                                                  ? "bg-[color:var(--calce)] text-[color:var(--pece)]"
                                                  : "border border-[color:var(--filo)] text-[color:var(--fumo)]"
                                        )}
                                    >
                                        {mobileView === "totale" ? (assestato ? team.rank : index + 1) : index + 1}
                                    </span>

                                    <span className="flex-1 min-w-0">
                                        <span className="stampino flex items-center text-[15px] text-[color:var(--calce)]">
                                            <span className="truncate">{team.Team}</span>
                                            {mobileView === "totale" && assestato && <Delta d={deltaDi(team, posVera)} />}
                                        </span>
                                        {extra.nick ? (
                                            <span className="block truncate text-[11px] text-[color:var(--fumo)]">{extra.nick}</span>
                                        ) : null}
                                        {mostraExtra && mobileView === "totale" && extra.media != null && (
                                            <span className="mt-1 flex flex-col gap-1">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--fumo)]">
                                                    media {dueDecimali(extra.media)}
                                                </span>
                                                <UltimeCinque scores={extra.last5} />
                                            </span>
                                        )}
                                    </span>

                                    <span className="text-right shrink-0">
                                        <span className="numerone block text-[color:var(--lario)] text-[26px]">
                                            {mobileView === "totale" ? (
                                                <Conta da={totalePrima(team)} a={totaleOra(team)} via={assestato && !ridotto} fine={stripDecorations(team.Generale) ? numeroIt(totaleOra(team)) : value} />
                                            ) : value}
                                        </span>
                                        <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-[color:var(--fumo)] mt-1.5">
                                            {mobileView === "totale" ? "Totale" : colonnaGiornata}
                                        </span>
                                    </span>
                                    {mobileView === "totale" && (
                                        <span className="pointer-events-none absolute bottom-1.5 left-[60px] right-[96px] h-[3px] overflow-hidden rounded-full bg-[color:var(--velo)]" aria-hidden>
                                            <span
                                                className="block h-full origin-left rounded-full bg-[color-mix(in_srgb,var(--lario)_45%,transparent)]"
                                                style={{ width: `${quota}%`, animation: ridotto ? undefined : "cp-cresce 1.2s var(--molla) .8s both" }}
                                            />
                                        </span>
                                    )}
                                </motion.div>
                            );
                        })}
                    </div>
                </div>

                {/* ===== DESKTOP: tabella con tutte le giornate ===== */}
                <div className="hidden sm:flex flex-1 w-full flex-col rounded-[var(--ro-m)] border border-[color:var(--filo)] bg-[color:var(--fondale)] overflow-hidden
                                shadow-[0_1px_2px_rgba(11,34,51,0.05),0_10px_26px_-14px_rgba(11,34,51,0.3)]">
                    <div ref={tabellaRef} className="overflow-auto w-full max-h-[76vh] custom-scrollbar">
                        <table className="w-full text-left text-sm whitespace-nowrap border-collapse">
                            <thead className="sticky top-0 z-40">
                                <tr>
                                    <th className="sticky left-0 z-50 bg-[color:var(--pece)] p-3 w-14 text-center text-[10px] font-black uppercase tracking-[0.14em] text-[color:var(--fumo)] border-b border-r border-[color:var(--filo)]">
                                        #
                                    </th>
                                    <th className="sticky left-14 z-50 bg-[color:var(--pece)] p-3 min-w-[190px] text-[10px] font-black uppercase tracking-[0.14em] text-[color:var(--fumo)] border-b border-r border-[color:var(--filo)]">
                                        Squadra
                                    </th>
                                    <th className="sticky left-[calc(3.5rem+190px)] z-50 bg-[color:var(--secca)] p-3 text-center text-[10px] font-black uppercase tracking-[0.14em] text-[color:var(--lario)] border-b border-r border-[color:var(--filo-alto)]">
                                        Totale
                                    </th>
                                    {mostraExtra && (
                                    <>
                                    <th className="p-3 min-w-[64px] text-center text-[10px] font-black uppercase tracking-wider border-b border-r border-[color:var(--filo)] bg-[color:var(--pece)] text-[color:var(--fumo)]">
                                        Media
                                    </th>
                                    <th className="p-3 min-w-[148px] text-center text-[10px] font-black uppercase tracking-wider border-b border-r border-[color:var(--filo)] bg-[color:var(--pece)] text-[color:var(--fumo)]">
                                        Ultime 5
                                    </th>
                                    </>
                                    )}
                                    {matchdays.map((g) => (
                                        <th
                                            key={g}
                                            data-giornata={parseInt(g.replace(/\D/g, ""), 10)}
                                            className={cn(
                                                "p-3 min-w-[58px] text-center text-[10px] font-black uppercase tracking-wider border-b border-r border-[color:var(--filo)]",
                                                g === colonnaGiornata && giornataScelta !== null
                                                    ? "bg-[color:var(--secca)] text-[color:var(--lario)]"
                                                    : "bg-[color:var(--pece)] text-[color:var(--fumo)]"
                                            )}
                                        >
                                            {g}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {ordineTotale?.map((team, index) => (
                                    <motion.tr layout={ridotto ? false : "position"} transition={molla} key={String(team.Team || index)} className="group">
                                        <td
                                            className={cn(
                                                "sticky left-0 z-30 bg-[color:var(--pece)] p-2.5 text-center border-b border-r border-[color:var(--filo)]",
                                                "group-hover:bg-[color:var(--secca)]"
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    "numerone w-7 h-7 flex items-center justify-center text-[12px] mx-auto",
                                                    index === 0
                                                        ? "bg-[color:var(--vermiglio)] text-[color:var(--su-colore)]"
                                                        : index < 3
                                                          ? "bg-[color:var(--calce)] text-[color:var(--pece)]"
                                                          : "text-[color:var(--fumo)]"
                                                )}
                                            >
                                                {assestato ? team.rank : index + 1}
                                            </span>
                                        </td>

                                        <td className="sticky left-14 z-30 bg-[color:var(--pece)] py-2.5 px-3 border-b border-r border-[color:var(--filo)] group-hover:bg-[color:var(--secca)]">
                                            <span className="stampino text-[15px] text-[color:color-mix(in_srgb,var(--calce)_90%,transparent)] group-hover:text-[color:var(--calce)] transition-colors">
                                                {team.Team}
                                            </span>
                                            {assestato && <Delta d={deltaDi(team, leaderboard.indexOf(team))} />}
                                        </td>

                                        <td className="sticky left-[calc(3.5rem+190px)] z-30 bg-[color:var(--secca)] py-2.5 px-3 text-center border-b border-r border-[color:var(--filo-alto)] group-hover:bg-[color:var(--secca)]">
                                            <span className="numerone text-[color:var(--lario)] text-[22px]">
                                                <Conta da={totalePrima(team)} a={totaleOra(team)} via={assestato && !ridotto} fine={stripDecorations(team.Generale) ? numeroIt(totaleOra(team)) : "-"} />
                                            </span>
                                        </td>
                                        {mostraExtra && (
                                        <>
                                        <td className="p-2.5 text-center border-b border-r border-[color:var(--filo)] tabular-nums text-[color:var(--fumo)]">
                                            {extraDi(team).media != null ? dueDecimali(extraDi(team).media as number) : "–"}
                                        </td>
                                        <td className="p-2.5 text-center border-b border-r border-[color:var(--filo)]">
                                            <UltimeCinque scores={extraDi(team).last5} />
                                        </td>
                                        </>
                                        )}

                                        {matchdays.map((g) => {
                                            const value = toNumber(team[g]);
                                            const raw = stripDecorations(team[g]);
                                            // il miglior punteggio della giornata si riconosce a colpo d'occhio
                                            const isBest =
                                                value !== null && bestPerMatchday[g] != null && value === bestPerMatchday[g];
                                            const isSecond =
                                                value !== null && secondPerMatchday[g] != null && value === secondPerMatchday[g];
                                            return (
                                                <td
                                                    key={g}
                                                    className={cn(
                                                        "p-2.5 text-center border-b border-r border-[color:var(--filo)] tabular-nums transition-colors",
                                                        "group-hover:bg-[color:color-mix(in_srgb,var(--calce)_4%,transparent)]",
                                                        isBest
                                                            ? "bg-[color:var(--viola)] text-[color:var(--su-colore)] font-black"
                                                            : isSecond
                                                              ? "bg-[color:var(--calce)] text-[color:var(--pece)] font-black"
                                                              : "text-[color:var(--fumo)]",
                                                        g === colonnaGiornata && giornataScelta !== null && !isBest && !isSecond &&
                                                            "bg-[color:color-mix(in_srgb,var(--lario)_10%,transparent)] text-[color:var(--calce)] font-bold"
                                                    )}
                                                >
                                                    {raw || "-"}
                                                </td>
                                            );
                                        })}
                                    </motion.tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

        </main>
    );
}

export default function ClassificaPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex justify-center items-center">
                <Loader2 className="w-10 h-10 text-primary animate-spin" />
            </div>
        }>
            <ClassificaContent />
        </Suspense>
    );
}
