"use client";

/**
 * La fascia che scorre sotto la testata.
 *
 * Solo cose che servono adesso: flash della settimana (record, giornata,
 * Gazzetta) e le coppe. Niente montepremi, quote, 🍆 in testata:
 * in homepage i crawler/AI overview le prendevano per verdura.
 */

import { useEffect, useState } from "react";
import { CURRENT_SEASON } from "@/lib/seasons";
import { calcolaGironi, GIRONI, type DatiCoppe } from "@/lib/coppe";
import gironi from "@/lib/coppe/gironi-2627.json";

type Voce = { forte: string; debole: string };

// I numeri fissi (squadre, rosa, budget, giornate) sono stati tolti il
// 1 Dicembre 2026 su richiesta di Davide: a stagione avviata non dicono
// niente. Restano i fatti della settimana più quelli delle coppe.
const COPPE: Voce[] = (() => {
    const d = gironi as unknown as DatiCoppe;
    const g = calcolaGironi(d);
    const pieni = Object.values(g.posizione).filter((r) => r.v === d.turniGiocati).map((r) => d.squadre[r.id].nome);
    const voci: Voce[] = GIRONI.map((k) => ({
        forte: `Girone ${k}`,
        debole: `coppe · in testa ${d.squadre[g.classifiche[k][0].id].nome}`,
    }));
    if (pieni.length) voci.unshift({ forte: "Coppe", debole: `a punteggio pieno ${pieni.join(" e ")}` });
    return voci;
})();

function itNum(n: string | number) {
    return String(n).replace(".", ",");
}

function Serie({ voci, ariaHidden }: { voci: Voce[]; ariaHidden?: boolean }) {
    return (
        <div className="flex shrink-0 items-center" aria-hidden={ariaHidden || undefined}>
            {voci.map((v, i) => (
                <span key={`${v.forte}-${v.debole}-${i}`} className="flex items-center gap-2.5 px-5 whitespace-nowrap">
                    <span className="numerone text-[13px] text-[color:var(--su-chiaro)]">{v.forte}</span>
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[color:color-mix(in_srgb,var(--su-chiaro)_80%,transparent)]">
                        {v.debole}
                    </span>
                    <span className="ml-3 h-1.5 w-1.5 rotate-45 bg-[color:color-mix(in_srgb,var(--su-chiaro)_40%,transparent)]" />
                </span>
            ))}
        </div>
    );
}

export function FasciaScorre() {
    const [flash, setFlash] = useState<Voce[]>([]);

    useEffect(() => {
        let vivo = true;
        (async () => {
            const extra: Voce[] = [];
            try {
                const [vRes, aRes] = await Promise.all([
                    fetch("/api/verdetto?stagione=2627"),
                    fetch("/api/articles"),
                ]);
                if (vRes.ok) {
                    const v = await vRes.json();
                    const rec = v?.recordAssoluto;
                    if (rec?.punteggio) {
                        extra.push({
                            forte: itNum(rec.punteggio),
                            debole: rec.squadra
                                ? `record 26/27 · ${rec.squadra}`
                                : "il record da battere",
                        });
                    }
                    if (v?.campioneDiGiornata && v?.numeroGiornata) {
                        extra.push({
                            forte: `G${v.numeroGiornata}`,
                            debole: `${v.campioneDiGiornata} vince la giornata`,
                        });
                    }
                }
                if (aRes.ok) {
                    const arts = await aRes.json();
                    if (Array.isArray(arts)) {
                        const news = arts
                            .filter((a: { placeholder?: boolean; stagione?: string }) =>
                                !a.placeholder && a.stagione === CURRENT_SEASON
                            )
                            .slice(0, 2);
                        for (const a of news) {
                            const titolo = String(a.title || "").replace(/^LA GAZZETTA[:\s]*/i, "");
                            extra.push({
                                forte: "📰",
                                debole: titolo.length > 72 ? `${titolo.slice(0, 70)}…` : titolo,
                            });
                        }
                    }
                }
            } catch {
                /* la fascia resta sui numeri fissi */
            }
            if (vivo) setFlash(extra);
        })();
        return () => {
            vivo = false;
        };
    }, []);

    const voci: Voce[] = [
        ...flash,
        ...COPPE,
        { forte: "Il Fantacalcio del Lario", debole: "dal 2025" },
    ];

    return (
        <div
            className="relative z-40 overflow-hidden border-y-2 border-[color:var(--pece)] bg-[color:var(--vermiglio)] py-1.5"
            role="complementary"
            aria-label="I numeri della lega"
        >
            <div className="fascia-scorre">
                <Serie voci={voci} />
                <Serie voci={voci} ariaHidden />
            </div>
        </div>
    );
}
