"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { History, ArrowRight } from "lucide-react";
import { useSeason } from "@/lib/season-link";
import { SEASONS, CURRENT_SEASON } from "@/lib/seasons";

function SeasonBannerInner() {
    const season = useSeason();
    const pathname = usePathname();

    // In stagione corrente non c'è niente da segnalare.
    if (season.slug === CURRENT_SEASON) return null;

    return (
        <div
            className="flex items-center gap-3 rounded-2xl border border-[color:color-mix(in_srgb,var(--archivio)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--archivio)_12%,transparent)] px-4 py-3
                       text-[color:var(--calce)] backdrop-blur-md animate-fade-up"
            role="status"
        >
            <span className="w-8 h-8 rounded-xl bg-[color:color-mix(in_srgb,var(--archivio)_15%,transparent)] border border-[color:color-mix(in_srgb,var(--archivio)_35%,transparent)] flex items-center justify-center shrink-0">
                <History className="w-4 h-4 text-[color:var(--archivio)]" />
            </span>
            <p className="flex-1 text-xs sm:text-sm font-semibold leading-snug">
                Stai consultando l&apos;archivio della stagione{" "}
                <span className="tabular-nums font-black">{season.label}</span>.
            </p>
            <Link
                href={pathname}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[color:color-mix(in_srgb,var(--archivio)_15%,transparent)] border border-[color:color-mix(in_srgb,var(--archivio)_40%,transparent)]
                           px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-[color:var(--calce)]
                           hover:bg-[color:color-mix(in_srgb,var(--archivio)_25%,transparent)] transition-colors"
            >
                Torna al {SEASONS[CURRENT_SEASON].label}
                <ArrowRight className="w-3.5 h-3.5" />
            </Link>
        </div>
    );
}

/** Avviso che compare solo quando si sta navigando una stagione archiviata. */
export function SeasonBanner() {
    return (
        <Suspense fallback={null}>
            <SeasonBannerInner />
        </Suspense>
    );
}
