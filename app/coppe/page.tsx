import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { SeasonBanner } from "@/components/ui/SeasonBanner";
import { SeasonPill } from "@/components/ui/SeasonPill";
import { SeasonLink } from "@/components/ui/SeasonLink";
import { CURRENT_SEASON } from "@/lib/seasons";
import type { DatiCoppe } from "@/lib/coppe";
import gironi from "@/lib/coppe/gironi-2627.json";
import { CoppeVivo } from "./CoppeVivo";

export const metadata: Metadata = {
    title: "Le Coppe",
    description: "Coppa Super Lega e Coppa UEFA della Fanta Laghèe: gironi, partite e tabellone se finisse oggi.",
};

/**
 * I dati arrivano da uno snapshot Fantaclub committato nel repo
 * (`lib/coppe/gironi-2627.json`): il connettore usa il login di Davide e un
 * job di produzione non può chiamarlo da solo. Va rinfrescato dopo ogni
 * giornata; finché non c'è il comando automatico (task 3 del brief Fantaclub)
 * si rigenera a mano e si lancia `scripts/test-coppe.mjs`.
 */
export default function CoppePage() {
    const dati = gironi as unknown as DatiCoppe;
    return (
        <main className="min-h-screen pt-28 pb-16 px-4 md:px-8 relative">
            <div className="relative z-30 max-w-5xl mx-auto space-y-6">
                <SeasonBanner />

                <header className="text-center space-y-4" data-rivela>
                    <h1 className="font-score text-5xl md:text-7xl font-bold text-3d-metallic uppercase tracking-wide">Le Coppe</h1>
                    <SeasonPill stagione={CURRENT_SEASON} />
                    <p className="text-xs text-[color:var(--fumo)]">
                        Dati Fantaclub dopo la giornata {dati.giornataLegaConsolidata} · aggiornati al {dati.lettoIl.split("-").reverse().join("/")}
                    </p>
                </header>

                <CoppeVivo dati={dati} />

                <SeasonLink href="/regolamento" className="group scheda flex items-center justify-between gap-4 px-5 py-4">
                    <span className="text-sm font-black uppercase tracking-wider text-[color:var(--calce)]">
                        Tutta la struttura, con calendario e regole di parità
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[color:var(--fumo)] transition-all duration-300 group-hover:translate-x-1 group-hover:text-[color:var(--calce)]" />
                </SeasonLink>
            </div>
        </main>
    );
}
