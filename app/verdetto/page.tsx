"use client";

/**
 * Il Verdetto: leader, record, cucchiaio di legno, podio della giornata,
 * top 5 e montepremi.
 *
 * Rifatto il 2 Dicembre 2026 sui token del sito: prima usava ancora i colori
 * del vecchio tema notturno (titoli gialli e ciano su fondo bianco, ombre
 * nere) e Chart.js per cinque barre. Ora la top 5 sono barre in CSS che si
 * riempiono, il podio è lo stesso della home (`components/ui/Podio`).
 *
 * "Attuale" legge il foglio del Verdetto (montepremi compreso); le giornate
 * passate si ricalcolano dalle colonne G1…G38 della classifica.
 */

import { Suspense, useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { Loader2, Trophy, Medal, Flame, Coins, Crown, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";
import { WaitingFirstMatchday } from "@/components/ui/WaitingFirstMatchday";
import { CURRENT_SEASON } from "@/lib/seasons";
import { SeasonBanner } from "@/components/ui/SeasonBanner";
import { SeasonPill } from "@/components/ui/SeasonPill";
import { Podio } from "@/components/ui/Podio";
import { toNumber, formattaMigliaia } from "@/lib/numbers";
import { giornateDisponibili, verdettoAllaGiornata, primoESecondo, type VerdettoGiornata } from "@/lib/verdetto-storico";
import { PREMIO_GIORNATA_PRIMO, PREMIO_GIORNATA_SECONDO } from "@/lib/premi-2627";
import { SelettoreGiornata } from "@/components/ui/SelettoreGiornata";

/** 1052.5 → "1.052,5"; accetta anche le stringhe del foglio ("1052,5") */
function numero(v: unknown): string {
    const n = typeof v === "number" ? v : toNumber(v);
    if (n === null) return String(v ?? "–");
    const intero = Math.trunc(n);
    const dec = Math.round(Math.abs(n - intero) * 100);
    const parte = dec === 0 ? "" : dec % 10 === 0 ? `,${dec / 10}` : `,${String(dec).padStart(2, "0")}`;
    return formattaMigliaia(intero) + parte;
}

const ETICHETTA = "text-[10px] font-black uppercase tracking-[0.18em]";

/** Riquadro di un verdetto: icona piena a sinistra, chi e quanto a destra. */
function Verdetto({ icona: Icona, titolo, tinta, squadra, valore, nota, ritardo }: {
    icona: typeof Trophy; titolo: string; tinta: string; squadra: string; valore?: string; nota?: string; ritardo: number;
}) {
    const ridotto = useReducedMotion();
    return (
        <motion.div
            initial={ridotto ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: ritardo }}
            className="scheda flex items-center gap-4 p-4 md:p-5"
        >
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[var(--ro-s)] text-[color:var(--su-colore)]" style={{ background: tinta }}>
                <Icona className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
                <small className={cn(ETICHETTA, "block")} style={{ color: tinta }}>{titolo}</small>
                <b className="stampino mt-1 block truncate text-[20px] text-[color:var(--calce)]">{squadra || "–"}</b>
                {(valore || nota) && (
                    <span className="mt-0.5 block text-[13px] text-[color:var(--fumo)]">
                        {valore && <b className="numerone mr-1.5 text-[20px] text-[color:var(--calce)]">{valore}</b>}
                        {nota}
                    </span>
                )}
            </span>
        </motion.div>
    );
}

function Pannello({ titolo, icona: Icona, tinta = "var(--lario)", children, className }: {
    titolo: string; icona?: typeof Trophy; tinta?: string; children: React.ReactNode; className?: string;
}) {
    return (
        <section className={cn("scheda flex flex-col p-4 md:p-5", className)}>
            <h2 className={cn(ETICHETTA, "mb-4 flex items-center gap-2")} style={{ color: tinta }}>
                {Icona && <Icona className="h-4 w-4 shrink-0" />}
                {titolo}
            </h2>
            {children}
        </section>
    );
}

/** Top 5 a barre: la prima piena, le altre in proporzione al distacco. */
function Top5({ righe }: { righe: { squadra: string; punti: number; mediaPunti?: number }[] }) {
    const ridotto = useReducedMotion();
    if (righe.length === 0) return <p className="text-sm text-[color:var(--fumo)]">Nessun dato.</p>;
    const max = righe[0].punti;
    const min = righe[righe.length - 1].punti;
    const ampiezza = Math.max(1, max - min);
    return (
        <ol className="grid gap-3">
            {righe.map((r, i) => {
                const w = righe.length === 1 ? 100 : 55 + 45 * ((r.punti - min) / ampiezza);
                return (
                    <li key={r.squadra} className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3">
                        <span className={cn("numerone grid h-7 w-7 place-items-center rounded-[var(--ro-xs)] text-[13px]",
                            i === 0 ? "luccica text-[color:var(--su-colore)]" : i < 3 ? "bg-[color:var(--calce)] text-[color:var(--pece)]" : "border border-[color:var(--filo)] text-[color:var(--fumo)]")}>
                            {i + 1}
                        </span>
                        <span className="min-w-0">
                            <b className="stampino block truncate text-[15px] text-[color:var(--calce)]">{r.squadra}</b>
                            <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-[color:var(--secca)]">
                                <motion.span
                                    className={cn("block h-full rounded-full", i === 0 ? "bg-[color:var(--viola)]" : "bg-[color:var(--lario)]")}
                                    initial={ridotto ? false : { width: 0 }}
                                    animate={{ width: `${w}%` }}
                                    transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.2 + i * 0.08 }}
                                />
                            </span>
                        </span>
                        <span className="text-right">
                            <b className="numerone block text-[22px] text-[color:var(--lario)]">{numero(r.punti)}</b>
                            <small className="block text-[10px] tabular-nums text-[color:var(--fumo)]">
                                {i === 0 ? (r.mediaPunti ? `media ${numero(r.mediaPunti)}` : "in testa") : `−${numero(max - r.punti)}`}
                            </small>
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}

function RigaPremio({ squadra, premio, medaglia }: { squadra: string; premio: string | number; medaglia?: number }) {
    return (
        <div className="flex items-center justify-between gap-3 rounded-[var(--ro-s)] px-2.5 py-2 transition-colors hover:bg-[color:var(--velo)]">
            <span className="flex min-w-0 items-center gap-2">
                {medaglia !== undefined && <span className="shrink-0 text-sm">{["🥇", "🥈", "🥉", "4️⃣"][medaglia] || `${medaglia + 1}.`}</span>}
                <span className="truncate text-[13px] font-semibold text-[color:var(--calce)]">{squadra}</span>
            </span>
            <span className="shrink-0 text-[13px] font-black tabular-nums text-[color:var(--viola)]">{numero(premio)} 🍆</span>
        </div>
    );
}

function VerdettoContent() {
    const searchParams = useSearchParams();
    const stagione = searchParams.get("stagione") || CURRENT_SEASON;
    const ridotto = useReducedMotion();

    const [data, setData] = useState<any>(null);
    const [righeClassifica, setRigheClassifica] = useState<any[]>([]);
    const [giornataScelta, setGiornataScelta] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // I coriandoli partono al tocco su un premio: la libreria si scarica solo allora.
    const coriandoli = useCallback((e: React.MouseEvent) => {
        if (ridotto) return;
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const x = (rect.left + rect.width / 2) / window.innerWidth;
        const y = (rect.top + rect.height / 2) / window.innerHeight;
        import("canvas-confetti").then(({ default: confetti }) => {
            // il canvas vuole colori veri: sono --viola, --lario, --vermiglio, --calce
            confetti({ particleCount: 60, spread: 70, origin: { x, y }, colors: ["#6D28D9", "#157C97", "#EE5124", "#0B2233"] });
        });
    }, [ridotto]);

    useEffect(() => {
        (async () => {
            setLoading(true);
            try {
                const res = await fetch(`/api/verdetto?stagione=${stagione}`);
                if (!res.ok) throw new Error("Errore nel caricamento dati");
                const j = await res.json();
                if (j.error) throw new Error(j.details);
                setData(j);
            } catch (err: any) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        })();
    }, [stagione]);

    useEffect(() => {
        let vivo = true;
        fetch(`/api/classifica?stagione=${stagione}`)
            .then((r) => r.json())
            .then((j) => vivo && setRigheClassifica(j?.classifica || []))
            .catch(() => null);
        return () => { vivo = false; };
    }, [stagione]);

    if (loading) return (
        <div className="flex min-h-screen items-center justify-center pt-24">
            <Loader2 className="h-12 w-12 animate-spin text-[color:var(--lario)]" />
        </div>
    );

    if (error) return (
        <div className="flex min-h-screen items-center justify-center px-4 pt-24">
            <div className="scheda border-l-[5px] border-l-[color:var(--vermiglio)] p-6 text-sm text-[color:var(--calce)]">
                Il verdetto non si è caricato: {error}. Riprova tra poco.
            </div>
        </div>
    );

    const giornate = giornateDisponibili(righeClassifica);
    const isPreSeason =
        !data ||
        (!Number(data.numeroGiornata) &&
            (!Array.isArray(data.classifica) || data.classifica.every((d: any) => !Number(d.punti))) &&
            giornate.length === 0);

    if (isPreSeason) return (
        <main className="relative min-h-screen px-4 pb-12 pt-24 md:px-8">
            <div className="relative z-30 mx-auto max-w-4xl space-y-8">
                <SeasonBanner />
                <div className="space-y-4 text-center">
                    <h1 className="font-score text-3d-metallic text-5xl font-bold uppercase tracking-wide md:text-7xl">Il Verdetto</h1>
                    <SeasonPill stagione={stagione} />
                </div>
                <WaitingFirstMatchday subtitle="Premi, record e classifiche compariranno qui dopo la prima giornata di campionato." />
            </div>
        </main>
    );

    const storico: VerdettoGiornata | null =
        giornataScelta !== null && righeClassifica.length > 0 ? verdettoAllaGiornata(righeClassifica, giornataScelta) : null;
    const numeroG = storico ? storico.giornata : Number(data.numeroGiornata) || giornate[giornate.length - 1];

    // podio della giornata con i premi (20 e 10 🍆, divisi a pari merito)
    const punteggiPodio: { squadra: string; punteggio: number }[] = storico
        ? storico.podio
        : (data.podio || []).map((p: any) => ({ squadra: p.squadra, punteggio: toNumber(p.punteggio) ?? 0 }));
    const ps = primoESecondo(punteggiPodio);
    const premioDi = (p: number) =>
        ps && p === ps.primo.punteggio ? `+${numero(PREMIO_GIORNATA_PRIMO / ps.primo.squadre.length)} 🍆`
            : ps?.secondo && p === ps.secondo.punteggio ? `+${numero(PREMIO_GIORNATA_SECONDO / ps.secondo.squadre.length)} 🍆`
                : undefined;
    const gradini = punteggiPodio.slice(0, 3).map((p) => ({ squadra: p.squadra, valore: numero(p.punteggio), premio: premioDi(p.punteggio) }));

    const top5: { squadra: string; punti: number; mediaPunti?: number }[] = (storico ? storico.classifica : data.classifica || [])
        .slice(0, 5)
        .map((r: any) => ({ squadra: r.squadra, punti: Number(r.punti) || 0, mediaPunti: Number(r.mediaPunti) || undefined }));

    const leader: string = storico ? storico.leader : data.leaderAttuale;
    const record = storico
        ? { squadra: storico.record?.squadra ?? "", punteggio: storico.record?.punteggio, giornata: storico.record ? `Giornata ${storico.record.giornata}` : "" }
        : data.recordAssoluto;
    const cucchiaio = storico
        ? { squadra: storico.cucchiaio?.squadra ?? "", punteggio: storico.cucchiaio?.punteggio, giornata: storico.cucchiaio ? `Giornata ${storico.cucchiaio.giornata}` : "" }
        : data.cucchiaioDiLegno;
    const quando = (g: unknown) => (g && g !== "N/D" ? `alla ${String(g).toLowerCase()}` : undefined);

    return (
        <main className="relative min-h-screen px-4 pb-16 pt-28 md:px-8">
            <div className="relative z-30 mx-auto max-w-6xl space-y-6 md:space-y-8">
                <SeasonBanner />

                <header className="space-y-4 text-center">
                    <h1 className="font-score text-3d-metallic text-5xl font-bold uppercase tracking-wide md:text-7xl">Il Verdetto</h1>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        <SeasonPill stagione={stagione} />
                        <span className={cn("timbro", storico ? "bg-[color:var(--viola)] text-[color:var(--su-colore)]" : "bg-[color:var(--calce)] text-[color:var(--pece)]")}>
                            Giornata {numeroG}
                        </span>
                    </div>
                </header>

                {giornate.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <SelettoreGiornata
                            giornate={giornate}
                            valore={giornataScelta}
                            onChange={setGiornataScelta}
                            etichettaGenerale={`Attuale · giornata ${data?.numeroGiornata ?? giornate[giornate.length - 1]}`}
                        />
                        {storico && <span className="text-xs text-[color:var(--fumo)]">Ricalcolata dai punteggi di classifica</span>}
                    </div>
                )}

                <div key={numeroG} className="grid gap-3 md:grid-cols-3">
                    <Verdetto icona={Crown} titolo="Leader" tinta="var(--vermiglio-testo)" squadra={leader} ritardo={0.05}
                        nota={top5[0] && top5[0].squadra === leader ? `${numero(top5[0].punti)} punti in classifica` : undefined} />
                    <Verdetto icona={Flame} titolo="Record della stagione" tinta="var(--viola)" squadra={record.squadra}
                        valore={record.punteggio != null && record.punteggio !== "N/D" ? numero(record.punteggio) : undefined} nota={quando(record.giornata)} ritardo={0.12} />
                    <Verdetto icona={Medal} titolo="Cucchiaio di legno 🥄" tinta="var(--lario)" squadra={cucchiaio.squadra}
                        valore={cucchiaio.punteggio != null && cucchiaio.punteggio !== "N/D" ? numero(cucchiaio.punteggio) : undefined} nota={quando(cucchiaio.giornata)} ritardo={0.19} />
                </div>

                <div key={`p-${numeroG}`} className="grid gap-4 lg:grid-cols-5">
                    <Pannello titolo={`Podio della giornata ${numeroG}`} icona={Trophy} tinta="var(--viola)" className="lg:col-span-2">
                        <Podio gradini={gradini} compatto />
                    </Pannello>
                    <Pannello titolo={`Top 5 dopo ${numeroG} giornate`} icona={BarChart3} className="lg:col-span-3">
                        <Top5 righe={top5} />
                    </Pannello>
                </div>

                {storico ? (
                    <section className="space-y-4">
                        <div className="flex items-center gap-3">
                            <span className="timbro bg-[color:var(--viola)] text-[color:var(--su-colore)]"><Coins className="h-3 w-3" />Premi</span>
                            <span className="h-[2px] flex-1 bg-[color:var(--filo)]" />
                        </div>

                        <div className="grid gap-4 md:grid-cols-3">
                            {storico.premio && (
                                <Pannello titolo="Premi della giornata" icona={Medal} tinta="var(--viola)">
                                    {storico.premio.vincitori.map((s) => (
                                        <RigaPremio key={s} squadra={s} premio={storico.premio!.quota} medaglia={0} />
                                    ))}
                                    {storico.premio.secondi?.squadre.map((s) => (
                                        <RigaPremio key={s} squadra={s} premio={PREMIO_GIORNATA_SECONDO / storico.premio!.secondi!.squadre.length} medaglia={1} />
                                    ))}
                                    {storico.premio.vincitori.length > 1 && (
                                        <p className="mt-2 text-xs text-[color:var(--fumo)]">Pari merito a {numero(storico.premio.punteggio)}: il premio si divide.</p>
                                    )}
                                </Pannello>
                            )}

                            {storico.melanzaneVinte.length > 0 && (
                                <Pannello titolo={`🍆 vinte dalla 1ª alla ${storico.giornata}ª`} icona={Coins} tinta="var(--viola)" className="md:col-span-2">
                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                                        {storico.melanzaneVinte.map((m) => (
                                            <div key={m.squadra} className="rounded-[var(--ro-s)] bg-[color:var(--pece)] px-3 py-2.5">
                                                <span className="block truncate text-xs font-semibold text-[color:var(--calce)]">{m.squadra}</span>
                                                <span className="numerone mt-1 block text-[20px] text-[color:var(--viola)]">{numero(m.melanzane)} 🍆</span>
                                                <span className="block text-[10px] text-[color:var(--fumo)]">
                                                    {[m.primi > 0 && `${m.primi}× 1°`, m.secondi > 0 && `${m.secondi}× 2°`].filter(Boolean).join(" · ")}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </Pannello>
                            )}
                        </div>

                        <p className="max-w-[75ch] text-xs leading-relaxed text-[color:var(--fumo)]">
                            Qui contano solo i premi di giornata: {PREMIO_GIORNATA_PRIMO} 🍆 al primo e {PREMIO_GIORNATA_SECONDO} 🍆 al secondo, divisi a pari merito.
                            Campionato e coppe si assegnano sulla classifica finale.{" "}
                            <button onClick={() => setGiornataScelta(null)} className="font-bold text-[color:var(--lario)] underline underline-offset-2">
                                Torna alla giornata attuale
                            </button>{" "}
                            per il montepremi completo.
                        </p>
                    </section>
                ) : (
                    <section className="space-y-4">
                        <div className="flex items-center gap-3">
                            <span className="timbro bg-[color:var(--viola)] text-[color:var(--su-colore)]"><Coins className="h-3 w-3" />Montepremi</span>
                            <span className="h-[2px] flex-1 bg-[color:var(--filo)]" />
                        </div>

                        {data.premi?.riepilogo?.length > 0 && (
                            <Pannello titolo="Totale per squadra" icona={Coins} tinta="var(--viola)">
                                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                                    {data.premi.riepilogo.map((p: any, i: number) => (
                                        <motion.button
                                            type="button"
                                            key={p.squadra}
                                            onClick={coriandoli}
                                            initial={ridotto ? false : { opacity: 0, y: 12 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: 0.05 * Math.min(i, 10) }}
                                            className={cn("scatto flex flex-col items-center rounded-[var(--ro-m)] px-3 py-3.5 text-center",
                                                i === 0 ? "bg-[color:var(--viola)] text-[color:var(--su-colore)]"
                                                    : i < 3 ? "bg-[color:var(--calce)] text-[color:var(--pece)]"
                                                        : "bg-[color:var(--pece)] text-[color:var(--calce)]")}
                                        >
                                            {i < 3 && <span className="mb-1 text-lg">{["🥇", "🥈", "🥉"][i]}</span>}
                                            <span className="line-clamp-2 text-xs font-bold leading-tight">{p.squadra}</span>
                                            <span className={cn("numerone mt-1.5 text-[26px]", i < 3 ? "" : "text-[color:var(--viola)]")}>{numero(p.totale)} 🍆</span>
                                        </motion.button>
                                    ))}
                                </div>
                                <p className="mt-3 text-[11px] text-[color:var(--fumo)]">Tocca una squadra per festeggiare.</p>
                            </Pannello>
                        )}

                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {data.premi?.classifica?.length > 0 && (
                                <Pannello titolo="Classifica generale" icona={Trophy}>
                                    {data.premi.classifica.map((p: any, i: number) => <RigaPremio key={i} squadra={p.squadra} premio={p.premio} medaglia={i} />)}
                                </Pannello>
                            )}
                            {data.premi?.giornata?.length > 0 && (
                                <Pannello titolo="Premi di giornata" icona={Medal}>
                                    <div className="custom-scrollbar max-h-[300px] overflow-y-auto pr-1">
                                        {data.premi.giornata.map((p: any, i: number) => <RigaPremio key={i} squadra={p.squadra} premio={p.premio} />)}
                                    </div>
                                </Pannello>
                            )}
                            {data.premi?.migliorPunteggio?.info && data.premi.migliorPunteggio.info !== "N/D" && (
                                <Pannello titolo="Miglior punteggio" icona={Flame} tinta="var(--viola)">
                                    <button type="button" onClick={coriandoli} className="flex flex-1 flex-col items-center justify-center py-4 text-center">
                                        <span className="text-sm font-semibold text-[color:var(--calce)]">{data.premi.migliorPunteggio.info}</span>
                                        <span className="numerone mt-2 text-4xl text-[color:var(--viola)]">{numero(data.premi.migliorPunteggio.premio)} 🍆</span>
                                    </button>
                                </Pannello>
                            )}
                            {data.premi?.superLega?.length > 0 && (
                                <Pannello titolo="Coppa Super Lega" icona={Trophy} tinta="var(--viola)">
                                    {data.premi.superLega.map((p: any, i: number) => <RigaPremio key={i} squadra={p.squadra} premio={p.premio} medaglia={i} />)}
                                </Pannello>
                            )}
                            {data.premi?.coppaUefa?.length > 0 && (
                                <Pannello titolo="Coppa UEFA" icona={Trophy}>
                                    {data.premi.coppaUefa.map((p: any, i: number) => <RigaPremio key={i} squadra={p.squadra} premio={p.premio} medaglia={i} />)}
                                </Pannello>
                            )}
                        </div>
                    </section>
                )}
            </div>
        </main>
    );
}

export default function VerdettoPage() {
    return (
        <Suspense fallback={
            <div className="flex min-h-screen items-center justify-center pt-24">
                <Loader2 className="h-12 w-12 animate-spin text-[color:var(--lario)]" />
            </div>
        }>
            <VerdettoContent />
        </Suspense>
    );
}
