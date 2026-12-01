"use client";

/**
 * Podio a gradini: il primo in mezzo, il secondo a sinistra, il terzo a
 * destra. I gradini salgono dal basso, poi compaiono nomi e punteggi.
 * Usato in home (Il punto) e nel Verdetto: una sola versione da tenere a posto.
 */

import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export type Gradino = { squadra: string; valore: string; nota?: string; premio?: string };

const ALTEZZE = { 1: 150, 2: 110, 3: 82 } as const;
const COLORI = { 1: "bg-[color:var(--viola)]", 2: "bg-[color:var(--calce)]", 3: "bg-[color:var(--lario)]" } as const;
const RITARDI = { 1: 0, 2: 0.18, 3: 0.32 } as const;

export function Podio({ gradini, compatto }: { gradini: Gradino[]; compatto?: boolean }) {
    const ridotto = useReducedMotion();
    if (gradini.length === 0) return null;
    // con meno di tre squadre si mostrano in ordine, senza buchi
    const posti: (1 | 2 | 3)[] = gradini.length >= 3 ? [2, 1, 3] : gradini.length === 2 ? [2, 1] : [1];
    const scala = compatto ? 0.8 : 1;

    return (
        <div className={cn("grid items-end gap-2.5", gradini.length >= 3 ? "grid-cols-3" : gradini.length === 2 ? "grid-cols-2" : "grid-cols-1")}>
            {posti.map((p) => {
                const g = gradini[p - 1];
                return (
                    <div key={`${p}-${g.squadra}`} className="flex min-w-0 flex-col">
                        <motion.div
                            className="min-w-0 px-1 pb-2 text-center"
                            initial={ridotto ? false : { opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: RITARDI[p] + 0.45 }}
                        >
                            <b className="stampino line-clamp-2 block break-words text-[14px] text-[color:var(--calce)] md:text-[16px]">{g.squadra}</b>
                            <span className="numerone mt-1 block text-[26px] text-[color:var(--lario)] md:text-[32px]">{g.valore}</span>
                            {g.nota && <small className="block text-[11px] text-[color:var(--fumo)]">{g.nota}</small>}
                            {g.premio && (
                                <em className="mt-1.5 inline-block rounded-full bg-[color:color-mix(in_srgb,var(--viola)_10%,transparent)] px-2 py-0.5 text-[10px] font-black not-italic text-[color:var(--viola)]">
                                    {g.premio}
                                </em>
                            )}
                        </motion.div>
                        <motion.div
                            className={cn("grid origin-bottom place-items-start justify-center rounded-b-md rounded-t-[var(--ro-m)] pt-2.5", COLORI[p])}
                            style={{ height: ALTEZZE[p] * scala }}
                            initial={ridotto ? false : { scaleY: 0 }}
                            animate={{ scaleY: 1 }}
                            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: RITARDI[p] }}
                        >
                            <span className="numerone text-[38px] text-[color:var(--pece)] md:text-[44px]">{p}</span>
                        </motion.div>
                    </div>
                );
            })}
        </div>
    );
}
