"use client";

/**
 * Il punto, in home: podio dell'ultima giornata o della classifica totale,
 * record e cucchiaio di legno della stagione, e cosa succede nelle coppe.
 *
 * Classifica, record e cucchiaio si ricalcolano dal foglio (colonne G) con
 * le stesse funzioni del Verdetto: niente regole scritte due volte. Le coppe
 * vengono dallo snapshot Fantaclub di `lib/coppe`.
 */

import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CalendarDays, Trophy, Flame, Shield } from "lucide-react";
import { SeasonLink } from "@/components/ui/SeasonLink";
import { cn } from "@/lib/utils";
import { formattaMigliaia, puntiGenerali } from "@/lib/numbers";
import { PREMIO_GIORNATA_PRIMO, PREMIO_GIORNATA_SECONDO, CLASSIFICA_GENERALE } from "@/lib/premi-2627";
import { giornateDisponibili, punteggiDiGiornata, primoESecondo, verdettoAllaGiornata, type SquadraRiga } from "@/lib/verdetto-storico";
import { calcolaGironi, giocata, GIRONI, type DatiCoppe } from "@/lib/coppe";
import gironi from "@/lib/coppe/gironi-2627.json";

function numero(n: number): string {
    const intero = Math.trunc(n);
    const dec = Math.round(Math.abs(n - intero) * 10);
    return formattaMigliaia(intero) + (dec ? `,${dec}` : "");
}

type Gradino = { squadra: string; valore: number; nota?: string; premio?: string };
type Modo = "giornata" | "totale";

export function IlPunto() {
    const ridotto = useReducedMotion();
    const [righe, setRighe] = useState<SquadraRiga[] | null>(null);
    const [modo, setModo] = useState<Modo>("giornata");

    useEffect(() => {
        let vivo = true;
        fetch("/api/classifica")
            .then((r) => r.json())
            .then((j) => vivo && setRighe(Array.isArray(j?.classifica) ? j.classifica : []))
            .catch(() => vivo && setRighe([]));
        return () => {
            vivo = false;
        };
    }, []);

    const calc = useMemo(() => {
        if (!righe || righe.length === 0) return null;
        const giornate = giornateDisponibili(righe);
        const ultima = giornate[giornate.length - 1];
        if (!ultima) return null;
        const punteggi = punteggiDiGiornata(righe, ultima);
        const ps = primoESecondo(punteggi);
        const premio = (p: number) =>
            ps && p === ps.primo.punteggio
                ? `+${numero(PREMIO_GIORNATA_PRIMO / ps.primo.squadre.length)} 🍆`
                : ps?.secondo && p === ps.secondo.punteggio
                  ? `+${numero(PREMIO_GIORNATA_SECONDO / ps.secondo.squadre.length)} 🍆`
                  : undefined;
        const giornata: Gradino[] = punteggi.slice(0, 3).map((p) => ({ squadra: p.squadra, valore: p.punteggio, premio: premio(p.punteggio) }));
        const ordinate = [...righe].sort((a, b) => puntiGenerali(b) - puntiGenerali(a));
        const capo = puntiGenerali(ordinate[0]);
        const totale: Gradino[] = ordinate.slice(0, 3).map((r, i) => ({
            squadra: String(r.Team ?? ""),
            valore: puntiGenerali(r),
            nota: i === 0 ? "in testa" : `−${numero(capo - puntiGenerali(r))}`,
            premio: CLASSIFICA_GENERALE[i] ? `${CLASSIFICA_GENERALE[i].importo} 🍆 a fine stagione` : undefined,
        }));
        const v = verdettoAllaGiornata(righe, ultima);
        return { ultima, giornata, totale, record: v.record, cucchiaio: v.cucchiaio };
    }, [righe]);

    const coppe = useMemo(() => {
        const d = gironi as unknown as DatiCoppe;
        const g = calcolaGironi(d);
        const pieni = Object.values(g.posizione).filter((r) => r.v === d.turniGiocati).map((r) => d.squadre[r.id].nome);
        let rec = { nome: "", p: 0 };
        Object.values(d.gironi).forEach((t) => t.forEach((turno) => turno.forEach((m) => {
            if (!giocata(m)) return;
            if (m[2] > rec.p) rec = { nome: d.squadre[m[0]].nome, p: m[2] };
            if (m[3] > rec.p) rec = { nome: d.squadre[m[1]].nome, p: m[3] };
        })));
        return { d, capi: GIRONI.map((k) => ({ g: k, nome: d.squadre[g.classifiche[k][0].id].nome, pt: g.classifiche[k][0].pt })), pieni, rec };
    }, []);

    const podio = calc ? (modo === "giornata" ? calc.giornata : calc.totale) : [];
    // in mezzo il primo, a sinistra il secondo, a destra il terzo
    const ordine = podio.length === 3 ? [podio[1], podio[0], podio[2]] : podio;
    const altezze = podio.length === 3 ? [110, 150, 82] : [150, 110, 82];
    const colori = podio.length === 3 ? ["bg-[color:var(--calce)]", "bg-[color:var(--viola)]", "bg-[color:var(--lario)]"] : [];
    const posti = podio.length === 3 ? [2, 1, 3] : [1, 2, 3];
    const ritardi = [0.18, 0, 0.32];

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-[0.2em] text-[color:var(--fumo)]">
                    {calc ? (modo === "giornata" ? `Giornata ${calc.ultima}` : `Dopo ${calc.ultima} giornate`) : "…"}
                </span>
                <div role="group" aria-label="Cosa mostrare" className="flex gap-0.5 rounded-full border border-[color:var(--filo)] bg-[color:var(--fondale)] p-[3px]">
                    {([["giornata", "Ultima giornata", CalendarDays], ["totale", "Classifica totale", Trophy]] as const).map(([k, label, Icona]) => (
                        <button key={k} type="button" aria-pressed={modo === k} onClick={() => setModo(k)}
                            className={cn("cp-premuto relative flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[11px] font-black uppercase tracking-[0.08em]",
                                modo === k ? "text-[color:var(--pece)]" : "text-[color:var(--fumo)]")}>
                            {modo === k && <motion.span layoutId="punto-modo" className="absolute inset-0 rounded-full bg-[color:var(--calce)]" transition={{ type: "spring", stiffness: 480, damping: 36 }} />}
                            <Icona className="relative h-3.5 w-3.5" />
                            <span className="relative">{label}</span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
                {/* ------------------------------------------------------- podio */}
                <SeasonLink href={modo === "giornata" ? "/verdetto" : "/classifica"} className="scheda group block p-4 md:col-span-2">
                    {calc ? (
                        <div key={modo} className="grid grid-cols-3 items-end gap-2.5">
                            {ordine.map((g, i) => (
                                <div key={g.squadra} className="flex min-w-0 flex-col">
                                    <motion.div
                                        className="min-w-0 px-1 pb-2 text-center"
                                        initial={ridotto ? false : { opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: ritardi[i] + 0.45 }}
                                    >
                                        <b className="stampino block truncate text-[14px] md:text-[16px] text-[color:var(--calce)]">{g.squadra}</b>
                                        <span className="numerone mt-1 block text-[26px] md:text-[32px] text-[color:var(--lario)]">{numero(g.valore)}</span>
                                        {g.nota && <small className="block text-[11px] text-[color:var(--fumo)]">{g.nota}</small>}
                                        {g.premio && (
                                            <em className="mt-1.5 inline-block rounded-full bg-[color-mix(in_srgb,var(--viola)_10%,transparent)] px-2 py-0.5 text-[10px] font-black not-italic text-[color:var(--viola)]">
                                                {g.premio}
                                            </em>
                                        )}
                                    </motion.div>
                                    <motion.div
                                        className={cn("grid origin-bottom place-items-start justify-center rounded-t-[var(--ro-m)] rounded-b-md pt-2.5", colori[i])}
                                        style={{ height: altezze[i] }}
                                        initial={ridotto ? false : { scaleY: 0 }}
                                        animate={{ scaleY: 1 }}
                                        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: ritardi[i] }}
                                    >
                                        <span className="numerone text-[38px] md:text-[44px] text-[color:var(--pece)]">{posti[i]}</span>
                                    </motion.div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="py-10 text-center text-sm text-[color:var(--fumo)]">
                            {righe ? "La prima giornata non è ancora stata giocata." : "…"}
                        </p>
                    )}
                    <span className="mt-3 inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--fumo)]">
                        {modo === "giornata" ? "Tutti i verdetti" : "Tutta la classifica"}
                        <ArrowRight className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-1" />
                    </span>
                </SeasonLink>

                {/* ------------------------------------------- record e cucchiaio */}
                <div className="grid gap-3">
                    <div className="scheda flex items-center gap-3.5 px-4 py-3.5">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[var(--ro-s)] bg-[color:var(--viola)] text-[color:var(--su-colore)]">
                            <Flame className="h-5 w-5" />
                        </span>
                        <span className="min-w-0">
                            <small className="block text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--viola)]">Miglior punteggio</small>
                            <b className="block truncate text-[17px] font-black">{calc?.record?.squadra ?? "…"}</b>
                            <span className="text-[13px] text-[color:var(--fumo)]">
                                {calc?.record ? <><b className="numerone text-[18px] text-[color:var(--calce)]">{numero(calc.record.punteggio)}</b> alla giornata {calc.record.giornata}</> : ""}
                            </span>
                        </span>
                    </div>
                    <div className="scheda flex items-center gap-3.5 px-4 py-3.5">
                        <motion.span
                            className="grid h-11 w-11 shrink-0 origin-[70%_70%] place-items-center rounded-[var(--ro-s)] bg-[color:var(--secca)] text-2xl"
                            initial={ridotto ? false : { rotate: 0 }}
                            whileInView={ridotto ? undefined : { rotate: [0, -18, 10, 0] }}
                            viewport={{ once: true }}
                            transition={{ duration: 1.2, delay: 0.4 }}
                            aria-hidden
                        >
                            🥄
                        </motion.span>
                        <span className="min-w-0">
                            <small className="block text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--vermiglio-testo)]">Cucchiaio di legno</small>
                            <b className="block truncate text-[17px] font-black">{calc?.cucchiaio?.squadra ?? "…"}</b>
                            <span className="text-[13px] text-[color:var(--fumo)]">
                                {calc?.cucchiaio ? <><b className="numerone text-[18px] text-[color:var(--calce)]">{numero(calc.cucchiaio.punteggio)}</b> alla giornata {calc.cucchiaio.giornata}</> : ""}
                            </span>
                        </span>
                    </div>
                </div>
            </div>

            {/* ----------------------------------------------------------- coppe */}
            <SeasonLink href="/coppe" className="scheda scatto scatto-viola group block p-4">
                <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-[color:var(--viola)]">
                        <Shield className="h-3.5 w-3.5" /> Coppe · turno {coppe.d.turniGiocati} di {coppe.d.turniTotali}
                    </span>
                    {coppe.pieni.length > 0 && (
                        <span className="text-[13px] text-[color:var(--fumo)]">
                            A punteggio pieno: <b className="text-[color:var(--calce)]">{coppe.pieni.join(" e ")}</b>
                        </span>
                    )}
                    <span className="text-[13px] text-[color:var(--fumo)]">
                        Record: <b className="text-[color:var(--calce)]">{coppe.rec.nome} {numero(coppe.rec.p)}</b>
                    </span>
                </div>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                    {coppe.capi.map((c, i) => (
                        <motion.div key={c.g} className="rounded-[var(--ro-s)] bg-[color:var(--pece)] px-3 py-2.5"
                            initial={ridotto ? false : { opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: i * 0.08 }}>
                            <small className="block text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--fumo)]">Girone {c.g}</small>
                            <b className="numerone block truncate text-[19px] uppercase">{c.nome}</b>
                            <span className="text-xs text-[color:var(--fumo)]">in testa con {c.pt} pt</span>
                        </motion.div>
                    ))}
                </div>
                <span className="mt-3 inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--viola)]">
                    Gironi, partite e tabellone se finisse oggi
                    <ArrowRight className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-1" />
                </span>
            </SeasonLink>
        </div>
    );
}
