"use client";

import { Fragment, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, ArrowRight, Newspaper, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateToItalian } from "@/lib/date-utils";
import { ARCHIVED_SEASON, SEASONS } from "@/lib/seasons";
import { SeasonLink } from "@/components/ui/SeasonLink";

interface Article {
    id: string;
    date: string;
    title: string;
    description?: string;
    imageUrl: string;
    stagione?: string;
    placeholder?: boolean;
}

/** Riquadro "in attesa": la redazione non ha ancora pubblicato niente. */
function ComingSoon({ className }: { className?: string }) {
    return (
        <div
            className={cn(
                "group relative rounded-[1.75rem] border border-dashed border-[color:var(--filo-alto)] bg-[color:color-mix(in_srgb,var(--fondale)_70%,transparent)] backdrop-blur-xl overflow-hidden",
                className
            )}
        >
            <span className="absolute inset-0 bg-gradient-to-br from-[color:color-mix(in_srgb,var(--lario)_10%,transparent)] via-transparent to-[color:color-mix(in_srgb,var(--vermiglio)_10%,transparent)]" />
            <div className="relative h-full flex flex-col items-center justify-center gap-3 text-center px-6 py-16">
                <span className="relative w-16 h-16 rounded-2xl flex items-center justify-center bg-[color:var(--velo-alto)] border border-[color:var(--filo-alto)]">
                    <Newspaper className="w-7 h-7 text-[color:var(--lario)]" />
                    <Sparkles className="w-4 h-4 text-[color:var(--lario)] absolute -top-1.5 -right-1.5 animate-pulse" />
                </span>
                <span className="font-oswald text-xl text-[color:var(--calce)] tracking-wide uppercase">In preparazione</span>
                <span className="text-sm text-[color:var(--fumo)] font-serif italic max-w-[240px]">
                    La Redazione sta scaldando i motori per la prima uscita di stagione 🏆
                </span>
            </div>
        </div>
    );
}

/** Card di un numero arretrato. */
function ArticleCard({ article, index }: { article: Article; index: number }) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.45, delay: (index % 6) * 0.06, ease: [0.22, 1, 0.36, 1] }}
            whileHover={{ y: -6, transition: { type: "spring", stiffness: 380, damping: 24 } }}
            className="h-full"
        >
            <SeasonLink
                href={`/gazzetta/${article.id}`}
                className="group relative flex flex-col h-full rounded-[1.5rem] overflow-hidden border border-[color:var(--filo)] bg-[color:var(--fondale)]
                           shadow-[0_10px_34px_var(--ombra)] transition-all duration-300
                           hover:shadow-[0_18px_46px_var(--ombra)] hover:border-[color:var(--filo-alto)]"
            >
                {/* la copertina è il contenuto: prende tutto lo spazio che può */}
                <div className="relative aspect-[4/3] overflow-hidden shrink-0">
                    <div
                        className="absolute inset-0 bg-cover bg-top transition-transform duration-700 group-hover:scale-105"
                        style={{ backgroundImage: `url(${article.imageUrl})` }}
                    />
                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[color:var(--fondale)] to-transparent" />
                </div>

                <div className="relative flex flex-col flex-1 p-5 pt-3">
                    <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[color:var(--lario)]">
                        {formatDateToItalian(article.date)}
                    </span>
                    <h3 className="mt-2 font-oswald text-lg font-black uppercase leading-tight text-[color:var(--calce)] group-hover:text-[color:var(--vermiglio-testo)] transition-colors line-clamp-3">
                        {article.title}
                    </h3>
                    <span className="mt-auto pt-4 inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[color:var(--fumo)] group-hover:text-[color:var(--vermiglio-testo)] transition-colors">
                        Leggi
                        <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                    </span>
                </div>
            </SeasonLink>
        </motion.div>
    );
}

export default function GazzettaPage() {
    const [articles, setArticles] = useState<Article[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function loadArticles() {
            try {
                const res = await fetch("/api/articles");
                if (res.ok) setArticles(await res.json());
            } catch (error) {
                console.error("Failed to load articles", error);
            } finally {
                setLoading(false);
            }
        }
        loadArticles();
    }, []);

    // L'ultima uscita apre la pagina a tutta larghezza; il resto va in archivio.
    const real = articles.filter((a) => !a.placeholder);
    const latest = real[0] || null;
    const rest = latest ? articles.filter((a) => a.id !== latest.id) : articles;
    const onlyPlaceholders = real.length === 0;

    return (
        <main className="min-h-screen pt-28 pb-16 px-4 md:px-8 relative">
            <div className="relative z-30 max-w-6xl mx-auto space-y-10">

                {/* ===== TESTATA ===== */}
                <header className="text-center space-y-4">
                    <h1 className="sr-only">La Gazzetta del Laghèe</h1>
                    <div className="testata-mark text-[#8E1147] w-full max-w-3xl mx-auto" aria-hidden="true" />
                    <div className="flex items-center gap-4 justify-center max-w-2xl mx-auto font-testata text-[10px] md:text-xs uppercase tracking-[0.34em] text-[color:var(--fumo)]">
                        <span className="h-px flex-1 bg-[color:var(--filo-alto)]" />
                        Tutto il Lario per la Vita
                        <span className="h-px flex-1 bg-[color:var(--filo-alto)]" />
                    </div>
                    <p className="text-lg text-[color:var(--fumo)] font-lora italic">
                        &ldquo;L&apos;unica testata che non ha paura di prendere 65.5&rdquo;
                    </p>
                </header>

                {loading ? (
                    <div className="flex justify-center py-20">
                        <Loader2 className="w-10 h-10 text-[#C2185B] animate-spin" />
                    </div>
                ) : onlyPlaceholders ? (
                    <ComingSoon />
                ) : (
                    <>
                        {/* ===== NUMERO IN PRIMA PAGINA ===== */}
                        {latest && (
                            <motion.section
                                initial={{ opacity: 0, y: 22 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                                aria-label="Ultimo numero"
                            >
                                <div className="flex items-center gap-3 mb-4">
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] border-2 border-[#8E1147] px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-[#FDF3F7]">
                                        <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-pulse" />
                                        In edicola
                                    </span>
                                    <span className="h-px flex-1 bg-[color:var(--velo-alto)]" />
                                </div>

                                <SeasonLink
                                    href={`/gazzetta/${latest.id}`}
                                    className="group relative grid md:grid-cols-2 rounded-[var(--ro-l)] overflow-hidden border border-[color:var(--filo)] bg-[color:var(--fondale)]
                                               shadow-[0_18px_56px_var(--ombra)] transition-all duration-300
                                               hover:border-[color:var(--filo-alto)] hover:shadow-[0_26px_70px_var(--ombra)]"
                                >
                                    <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[380px] overflow-hidden">
                                        <div
                                            className="absolute inset-0 bg-cover bg-top transition-transform duration-[900ms] ease-out group-hover:scale-[1.05]"
                                            style={{ backgroundImage: `url(${latest.imageUrl})` }}
                                        />
                                        {/* sfumatura verso il testo: in basso su telefono, a destra su desktop */}
                                        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[color:var(--fondale)] to-transparent md:hidden" />
                                        <div className="hidden md:block absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-[color:var(--fondale)] to-transparent" />
                                    </div>

                                    <div className="relative flex flex-col justify-center p-6 md:p-9">
                                        <span className="text-[11px] font-black uppercase tracking-[0.2em] text-[color:var(--lario)]">
                                            {formatDateToItalian(latest.date)}
                                        </span>
                                        <h2 className="mt-3 font-oswald text-3xl md:text-4xl font-black uppercase leading-[1.05] tracking-tight text-[color:var(--calce)]">
                                            {latest.title}
                                        </h2>
                                        {latest.description && (
                                            <p className="mt-4 text-sm md:text-base text-[color:var(--fumo)] font-lora italic leading-relaxed line-clamp-4">
                                                {latest.description}
                                            </p>
                                        )}
                                        <span className="mt-6 inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-[color:var(--vermiglio-testo)]">
                                            Leggi il numero
                                            <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1.5" />
                                        </span>
                                    </div>
                                </SeasonLink>
                            </motion.section>
                        )}

                        {/* ===== ARRETRATI ===== */}
                        {rest.length > 0 && (
                            <section aria-label="Numeri precedenti">
                                <div className="flex items-center gap-3 mb-4">
                                    <h2 className="text-[10px] font-black uppercase tracking-[0.26em] text-[color:var(--fumo)]">
                                        Numeri precedenti
                                    </h2>
                                    <span className="h-px flex-1 bg-[color:var(--velo-alto)]" />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
                                    {rest.map((article, index) => {
                                        // Il divisore separa due stagioni: se gli arretrati
                                        // sono già tutti d'archivio non serve, lo direbbe
                                        // subito dopo il titolo di sezione.
                                        const prev = rest[index - 1];
                                        const isFirstArchived =
                                            article.stagione === ARCHIVED_SEASON &&
                                            (!prev || prev.stagione !== ARCHIVED_SEASON);

                                        return (
                                            <Fragment key={article.id || index}>
                                                {isFirstArchived && (
                                                    <div className="col-span-full my-2">
                                                        <div className="flex items-center gap-4 rounded-full border border-[color:var(--filo)] bg-[color:var(--velo)] px-4 py-2.5">
                                                            <span className="h-px flex-1 bg-[color:var(--filo-alto)]" />
                                                            <span className="text-[11px] uppercase tracking-[0.22em] font-black whitespace-nowrap text-[color:var(--calce)]">
                                                                Stagione {SEASONS[ARCHIVED_SEASON].label}
                                                            </span>
                                                            <span className="h-px flex-1 bg-[color:var(--filo-alto)]" />
                                                        </div>
                                                    </div>
                                                )}

                                                {article.placeholder ? (
                                                    <ComingSoon className="h-full" />
                                                ) : (
                                                    <ArticleCard article={article} index={index} />
                                                )}
                                            </Fragment>
                                        );
                                    })}
                                </div>
                            </section>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}
