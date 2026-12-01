import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import matter from 'gray-matter';
import { getSeason } from '@/lib/seasons';

export const runtime = 'nodejs';

const GITHUB_API = 'https://api.github.com';

function ghHeaders(token: string) {
    return {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'fantalaghee-publish',
    };
}

/** Confronto a tempo costante tra il token ricevuto e il secret configurato. */
function autenticato(request: NextRequest, secret: string): boolean {
    const header = request.headers.get('authorization') || '';
    const match = header.match(/^Bearer\s+(.+)$/);
    const fornito = match ? match[1] : '';
    const a = Buffer.from(fornito);
    const b = Buffer.from(secret);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

/** Valida a mano il payload, accumulando TUTTI gli errori trovati. */
function valida(payload: any): string[] {
    const errori: string[] = [];

    if (typeof payload?.title !== 'string' || !payload.title.trim()) {
        errori.push('title: mancante o vuoto');
    }

    if (typeof payload?.description !== 'string' || !payload.description.trim()) {
        errori.push('description: mancante o vuoto');
    } else if (payload.description.length > 200) {
        errori.push(`description: troppo lunga (${payload.description.length} caratteri, massimo 200)`);
    }

    if (typeof payload?.body_md !== 'string' || !payload.body_md.trim()) {
        errori.push('body_md: mancante o vuoto');
    } else if (payload.body_md.trim().length < 500) {
        errori.push(`body_md: troppo corto (${payload.body_md.trim().length} caratteri, minimo 500 - probabile generazione troncata)`);
    }

    if (typeof payload?.cover !== 'object' || payload.cover === null) {
        errori.push('cover: mancante');
    } else {
        const c = payload.cover;
        if (typeof c.titolo_principale !== 'string' || !c.titolo_principale.trim()) {
            errori.push('cover.titolo_principale: mancante o vuoto');
        } else if (c.titolo_principale.length > 60) {
            errori.push(`cover.titolo_principale: troppo lungo (${c.titolo_principale.length} caratteri, massimo 60)`);
        }

        if (typeof c.sottotitolo !== 'string' || !c.sottotitolo.trim()) {
            errori.push('cover.sottotitolo: mancante o vuoto');
        } else if (c.sottotitolo.length > 200) {
            errori.push(`cover.sottotitolo: troppo lungo (${c.sottotitolo.length} caratteri, massimo 200)`);
        }

        if (typeof c.image_prompt !== 'string' || !c.image_prompt.trim()) {
            errori.push('cover.image_prompt: mancante o vuoto');
        }

        if ('box1' in c || 'box2' in c || 'box3' in c) {
            errori.push('cover.box1/box2/box3: non vanno inclusi, li calcola il server dai dati reali di /api/verdetto');
        }
    }

    if (payload?.box1 !== undefined || payload?.box2 !== undefined || payload?.box3 !== undefined) {
        errori.push('box1/box2/box3: non vanno inclusi nel payload, li calcola il server dai dati reali di /api/verdetto');
    }

    if (payload?.giornata !== undefined && (typeof payload.giornata !== 'number' || !Number.isInteger(payload.giornata) || payload.giornata <= 0)) {
        errori.push('giornata: se presente deve essere un numero intero positivo');
    }

    if (payload?.stagione !== undefined && typeof payload.stagione !== 'string') {
        errori.push('stagione: se presente deve essere una stringa');
    }

    if (payload?.force !== undefined && typeof payload.force !== 'boolean') {
        errori.push('force: se presente deve essere booleano');
    }

    if (payload?.conferma !== undefined && typeof payload.conferma !== 'boolean') {
        errori.push('conferma: se presente deve essere booleano');
    }

    if (payload?.preview !== undefined && typeof payload.preview !== 'boolean') {
        errori.push('preview: se presente deve essere booleano');
    }

    return errori;
}

/** Scarta valori senza contenuto reale ('N/D', vuoto, NaN). */
function pulisci(v: any): string | null {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    if (!s || s === 'N/D' || s.toLowerCase() === 'nan') return null;
    return s;
}

function numeroDaCella(v: any): number | null {
    const s = pulisci(v);
    if (!s) return null;
    const m = s.replace(',', '.').match(/-?\d+(?:\.\d+)?/);
    if (!m) return null;
    const n = Number(m[0]);
    return Number.isFinite(n) ? n : null;
}

function formatPunti(n: number): string {
    const s = n.toFixed(1);
    return s.endsWith('.0') ? s.slice(0, -2) : s;
}

/** Top 5 della giornata dalle colonne G del foglio. Il podio del dashboard è solo 3. */
function costruisciBox1(dati: any, giornata?: number, classifica?: any[]) {
    const rows: string[] = [];
    const key = giornata ? `G${giornata}` : '';
    if (key && Array.isArray(classifica)) {
        const scored = classifica
            .map((c: any) => ({
                squadra: pulisci(c?.Team || c?.squadra),
                punteggio: numeroDaCella(c?.[key]),
            }))
            .filter((x): x is { squadra: string; punteggio: number } => !!x.squadra && x.punteggio !== null)
            .sort((a, b) => b.punteggio - a.punteggio);
        scored.slice(0, 5).forEach((p) => {
            rows.push(`${rows.length + 1}. ${p.squadra}|${formatPunti(p.punteggio)}`);
        });
    }
    if (rows.length < 5) {
        const podio = Array.isArray(dati?.podio) ? dati.podio : [];
        podio.forEach((p: any) => {
            const squadra = pulisci(p?.squadra);
            const punteggio = pulisci(p?.punteggio);
            if (squadra && punteggio && rows.length < 3) rows.push(`${rows.length + 1}. ${squadra}|${punteggio}`);
        });
    }
    return { title: '🏆 TOP 5 DI GIORNATA', rows };
}

function costruisciBox2(dati: any) {
    const classifica = Array.isArray(dati?.classifica) ? dati.classifica : [];
    const rows: string[] = [];
    classifica.slice(0, 5).forEach((c: any) => {
        const squadra = pulisci(c?.squadra);
        const punti = pulisci(c?.punti);
        if (squadra && punti) rows.push(`${rows.length + 1}. ${squadra}|${punti}`);
    });
    return { title: '📊 CLASSIFICA GENERALE', rows };
}

function costruisciBox3(dati: any) {
    const rows: string[] = [];

    const campione = pulisci(dati?.campioneDiGiornata);
    if (campione) rows.push(`Campione|${campione}`);

    const recPunteggio = pulisci(dati?.recordAssoluto?.punteggio);
    const recSquadra = pulisci(dati?.recordAssoluto?.squadra);
    if (recPunteggio && recSquadra) rows.push(`Record|${recPunteggio} ${recSquadra}`);

    const cucSquadra = pulisci(dati?.cucchiaioDiLegno?.squadra);
    const cucPunteggio = pulisci(dati?.cucchiaioDiLegno?.punteggio);
    if (cucSquadra && cucPunteggio) rows.push(`Cucchiaio|${cucSquadra} ${cucPunteggio}`);

    return { title: '📌 I VERDETTI', rows };
}

/** GET contenuti da GitHub: restituisce lo sha se il file esiste già, null se non esiste. */
async function trovaShaEsistente(owner: string, repo: string, repoPath: string, token: string): Promise<string | null> {
    const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents/${repoPath}?ref=main`, {
        headers: ghHeaders(token),
        cache: 'no-store',
    });
    if (res.status === 404) return null;
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`GitHub ha risposto ${res.status} nel controllo esistenza file: ${body.slice(0, 200)}`);
    }
    const json = await res.json();
    return json?.sha || null;
}

/** PUT contenuti su GitHub: crea o sovrascrive (se sha è passato) il file su main. */
async function committaFile(owner: string, repo: string, repoPath: string, content: string, message: string, token: string, sha: string | null): Promise<string> {
    const body: Record<string, unknown> = {
        message,
        content: Buffer.from(content, 'utf8').toString('base64'),
        branch: 'main',
    };
    if (sha) body.sha = sha;

    const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents/${repoPath}`, {
        method: 'PUT',
        headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        const body_ = await res.text().catch(() => '');
        throw new Error(`GitHub ha rifiutato il commit (${res.status}): ${body_.slice(0, 300)}`);
    }
    const json = await res.json();
    return json?.commit?.sha || '';
}

/** DELETE contenuti su GitHub. */
async function eliminaFile(owner: string, repo: string, repoPath: string, sha: string, message: string, token: string): Promise<void> {
    const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents/${repoPath}`, {
        method: 'DELETE',
        headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, sha, branch: 'main' }),
    });
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`GitHub ha rifiutato la cancellazione (${res.status}): ${body.slice(0, 300)}`);
    }
}

/** Giornata più alta tra i gazzetta-g{N}.md realmente presenti su main (fonte: GitHub, non lo snapshot Vercel). */
async function trovaUltimaGiornataPubblicata(owner: string, repo: string, token: string): Promise<number> {
    const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents/public/articoli/md?ref=main`, {
        headers: ghHeaders(token),
        cache: 'no-store',
    });
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`GitHub ha risposto ${res.status} nel leggere l'elenco articoli: ${body.slice(0, 200)}`);
    }
    const json = await res.json();
    let max = 0;
    if (Array.isArray(json)) {
        for (const entry of json) {
            const m = String(entry?.name || '').match(/^gazzetta-g(\d+)\.md$/);
            if (m) max = Math.max(max, parseInt(m[1], 10));
        }
    }
    return max;
}


/** Legge il frontmatter di un .md su GitHub e dice se è bozza (draft: true). */
async function isDraftSuGitHub(owner: string, repo: string, repoPath: string, token: string): Promise<boolean> {
    const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents/${repoPath}?ref=main`, {
        headers: ghHeaders(token),
        cache: 'no-store',
    });
    if (res.status === 404) return false;
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`GitHub ha risposto ${res.status} nel leggere ${repoPath}: ${body.slice(0, 200)}`);
    }
    const json = await res.json();
    const raw = Buffer.from(String(json?.content || ''), 'base64').toString('utf8');
    const { data } = matter(raw);
    return data?.draft === true;
}

/**
 * Cancella un articolo pubblicato (e la sua copertina) — "cancella ultima giornata" o una
 * giornata specifica. Richiede conferma esplicita: senza `conferma:true` risponde con
 * un'anteprima di cosa verrebbe cancellato, senza toccare nulla (è un'operazione difficile
 * da invertire, non va eseguita al primo colpo su un'ambiguità).
 *
 * Body opzionale: { giornata?: number, conferma?: boolean }
 * - giornata assente -> cancella la giornata pubblicata più alta ("ultima giornata")
 */
export async function DELETE(request: NextRequest) {
    const publishSecret = process.env.GAZZETTA_PUBLISH_SECRET;
    if (!publishSecret) {
        return NextResponse.json(
            { ok: false, error: 'GAZZETTA_PUBLISH_SECRET non configurato sul server: impossibile autenticare la cancellazione.' },
            { status: 500 }
        );
    }
    if (!autenticato(request, publishSecret)) {
        return NextResponse.json({ ok: false, error: 'Autenticazione mancante o non valida.' }, { status: 401 });
    }

    const ghToken = process.env.GAZZETTA_GH_TOKEN;
    if (!ghToken) {
        return NextResponse.json(
            { ok: false, error: 'GAZZETTA_GH_TOKEN non configurato sul server: impossibile cancellare da GitHub.' },
            { status: 500 }
        );
    }

    let payload: any = {};
    try {
        const testo = await request.text();
        if (testo) payload = JSON.parse(testo);
    } catch {
        return NextResponse.json({ ok: false, error: 'Corpo della richiesta non è JSON valido.' }, { status: 400 });
    }

    if (payload?.giornata !== undefined && (typeof payload.giornata !== 'number' || !Number.isInteger(payload.giornata) || payload.giornata <= 0)) {
        return NextResponse.json({ ok: false, error: 'giornata: se presente deve essere un numero intero positivo' }, { status: 400 });
    }

    const owner = process.env.GITHUB_REPO_OWNER || 'dritall';
    const repo = process.env.GITHUB_REPO_NAME || 'fantalaghee';

    let giornata: number;
    try {
        giornata = typeof payload.giornata === 'number' ? payload.giornata : await trovaUltimaGiornataPubblicata(owner, repo, ghToken);
    } catch (e: any) {
        return NextResponse.json({ ok: false, error: `Impossibile leggere l'elenco degli articoli pubblicati: ${e.message}` }, { status: 502 });
    }

    if (giornata <= 0) {
        return NextResponse.json({ ok: false, error: 'Nessun articolo della Gazzetta risulta pubblicato: niente da cancellare.' }, { status: 404 });
    }

    const slug = `gazzetta-g${giornata}`;
    const repoPathMd = `public/articoli/md/${slug}.md`;
    // Copertina attuale: .webp. Si prova anche il .png legacy e entrambi gli hero,
    // così una giornata pubblicata prima del passaggio non lascia file orfani.
    const assetPaths = [
        `public/image/gazzetta/${slug}.webp`,
        `public/image/gazzetta/${slug}.png`,
        `public/image/gazzetta/${slug}-hero.webp`,
        `public/image/gazzetta/${slug}-hero.png`,
    ];

    let shaMd: string | null;
    try {
        shaMd = await trovaShaEsistente(owner, repo, repoPathMd, ghToken);
    } catch (e: any) {
        return NextResponse.json({ ok: false, error: `Impossibile verificare l'articolo su GitHub: ${e.message}` }, { status: 502 });
    }
    if (!shaMd) {
        return NextResponse.json(
            { ok: false, error: `L'articolo della giornata ${giornata} (${slug}) non esiste su GitHub: niente da cancellare.` },
            { status: 404 }
        );
    }

    if (payload.conferma !== true) {
        return NextResponse.json({
            ok: true,
            richiedeConferma: true,
            giornata,
            slug,
            messaggio: `Stai per cancellare irreversibilmente l'articolo della giornata ${giornata} (${slug}) e la sua copertina. Ripeti la chiamata con "conferma": true per procedere.`,
        });
    }

    try {
        await eliminaFile(owner, repo, repoPathMd, shaMd, `Gazzetta: cancella articolo giornata ${giornata}`, ghToken);
    } catch (e: any) {
        return NextResponse.json({ ok: false, error: `Cancellazione dell'articolo fallita: ${e.message}` }, { status: 502 });
    }

    const fileRimossi = [repoPathMd];
    for (const repoPathAsset of assetPaths) {
        try {
            const shaAsset = await trovaShaEsistente(owner, repo, repoPathAsset, ghToken);
            if (shaAsset) {
                await eliminaFile(owner, repo, repoPathAsset, shaAsset, `Gazzetta: cancella copertina giornata ${giornata}`, ghToken);
                fileRimossi.push(repoPathAsset);
            }
        } catch (e) {
            // best-effort: un'immagine che non si riesce a togliere non deve bloccare la cancellazione dell'articolo
            console.error(`Cancellazione immagine ${repoPathAsset} fallita:`, e);
        }
    }

    return NextResponse.json({
        ok: true,
        giornataCancellata: giornata,
        slug,
        fileRimossi,
    });
}

export async function POST(request: NextRequest) {
    const publishSecret = process.env.GAZZETTA_PUBLISH_SECRET;
    if (!publishSecret) {
        return NextResponse.json(
            { ok: false, error: 'GAZZETTA_PUBLISH_SECRET non configurato sul server: impossibile pubblicare in sicurezza.' },
            { status: 500 }
        );
    }
    if (!autenticato(request, publishSecret)) {
        return NextResponse.json({ ok: false, error: 'Autenticazione mancante o non valida.' }, { status: 401 });
    }

    let payload: any;
    try {
        payload = await request.json();
    } catch {
        return NextResponse.json({ ok: false, error: 'Corpo della richiesta non è JSON valido.' }, { status: 400 });
    }

    const errori = valida(payload);
    if (errori.length > 0) {
        return NextResponse.json(
            { ok: false, error: 'Payload non valido: correggi i campi indicati e riprova.', dettagli: errori },
            { status: 400 }
        );
    }

    // Presidio: senza `conferma: true` non si scrive nulla su GitHub (né bozza né live).
    // preview:true = bozza offline (draft nel frontmatter, non in elenco sito) per generare la copertina.
    // preview assente/false = go-live vero, solo dopo OK testo + OK immagine.
    if (payload.conferma !== true) {
        return NextResponse.json(
            {
                ok: false,
                error: 'Operazione non confermata. Mostra prima la bozza all\'utente e chiedi il suo OK esplicito; '
                    + 'solo dopo che l\'utente ha risposto di sì, ripeti questa chiamata aggiungendo "conferma": true. '
                    + 'Non aggiungere "conferma": true di tua iniziativa.',
                richiedeConferma: true,
            },
            { status: 409 }
        );
    }

    const preview = payload.preview === true;

    const ghToken = process.env.GAZZETTA_GH_TOKEN;
    if (!ghToken) {
        return NextResponse.json(
            { ok: false, error: 'GAZZETTA_GH_TOKEN non configurato sul server: impossibile committare su GitHub.' },
            { status: 500 }
        );
    }

    const url = new URL(request.url);
    const origin = url.origin;
    const season = getSeason(typeof payload.stagione === 'string' ? payload.stagione : undefined);
    const stagione = season.slug;
    const force = payload.force === true;

    // 1. Giornata: dal payload, oppure da /api/gazzetta/stato
    let giornata: number;
    if (typeof payload.giornata === 'number') {
        giornata = payload.giornata;
    } else {
        const statoRes = await fetch(`${origin}/api/gazzetta/stato?stagione=${encodeURIComponent(stagione)}`, { cache: 'no-store' });
        const stato = await statoRes.json();
        if (stato.stato !== 'PRONTA' && !force) {
            return NextResponse.json(
                { ok: false, error: stato.motivo || 'La gazzetta non è pronta per essere pubblicata.' },
                { status: 409 }
            );
        }
        giornata = stato.giornata;
    }

    // 2. Slug e percorso
    const slug = `gazzetta-g${giornata}`;
    const repoPath = `public/articoli/md/${slug}.md`;
    const owner = process.env.GITHUB_REPO_OWNER || 'dritall';
    const repo = process.env.GITHUB_REPO_NAME || 'fantalaghee';

    // 3. Idempotenza: il file esiste già su main?
    let shaEsistente: string | null;
    try {
        shaEsistente = await trovaShaEsistente(owner, repo, repoPath, ghToken);
    } catch (e: any) {
        return NextResponse.json(
            { ok: false, error: `Impossibile verificare se l'articolo esiste già su GitHub: ${e.message}` },
            { status: 502 }
        );
    }
    // Idempotenza:
    // - file live esistente → serve force
    // - file draft esistente → si può sovrascrivere senza force (promuovere a live o aggiornare bozza)
    // - go-live su draft esistente → ok senza force
    let esistenteEDraft = false;
    if (shaEsistente) {
        try {
            esistenteEDraft = await isDraftSuGitHub(owner, repo, repoPath, ghToken);
        } catch (e: any) {
            return NextResponse.json(
                { ok: false, error: `Impossibile leggere se l'articolo esistente è bozza: ${e.message}` },
                { status: 502 }
            );
        }
        const puoSovrascrivereSenzaForce = esistenteEDraft; // bozza sempre updatable/promuovibile
        if (!force && !puoSovrascrivereSenzaForce) {
            return NextResponse.json(
                { ok: false, error: `L'articolo della giornata ${giornata} (${slug}) esiste già online. Passa force:true per sovrascriverlo.` },
                { status: 409 }
            );
        }
    }

    // 4. Dati reali per i tre box (mai dal payload)
    let dati: any;
    try {
        const verdettoRes = await fetch(`${origin}/api/verdetto?stagione=${encodeURIComponent(stagione)}`, { cache: 'no-store' });
        dati = await verdettoRes.json();
        if (!verdettoRes.ok || dati?.error) {
            throw new Error(dati?.details || dati?.error || `/api/verdetto ha risposto ${verdettoRes.status}`);
        }
    } catch (e: any) {
        return NextResponse.json(
            { ok: false, error: `Impossibile leggere i dati della giornata da /api/verdetto: ${e.message}. Niente è stato pubblicato.` },
            { status: 502 }
        );
    }

    let classificaPiena: any[] = [];
    try {
        const classificaRes = await fetch(`${origin}/api/classifica?stagione=${encodeURIComponent(stagione)}`, { cache: 'no-store' });
        const classificaJson = await classificaRes.json();
        classificaPiena = Array.isArray(classificaJson?.classifica) ? classificaJson.classifica : [];
    } catch {
        classificaPiena = [];
    }

    const box1 = costruisciBox1(dati, giornata, classificaPiena);
    const box2 = costruisciBox2(dati);
    const box3 = costruisciBox3(dati);

    // 5. Composizione del file (frontmatter via gray-matter, mai YAML a mano)
    const isoDate = new Date().toISOString().slice(0, 10);
    const frontmatter: Record<string, unknown> = {
        title: payload.title,
        date: isoDate,
        description: payload.description,
        author: "L'Oracolo del Laghèe",
        image: `/image/gazzetta/${slug}.webp`,
        stagione,
        cover: {
            giornata,
            titolo_principale: payload.cover.titolo_principale,
            sottotitolo: payload.cover.sottotitolo,
            image_prompt: payload.cover.image_prompt,
            box1,
            box2,
            box3,
        },
    };
    // Bozza: presente sul repo (così la GitHub Action genera la copertina) ma nascosta al sito.
    if (preview) {
        frontmatter.draft = true;
    }
    const fileContent = matter.stringify(`${payload.body_md.trim()}
`, frontmatter);

    // 6. Commit su GitHub
    const commitMsg = preview
        ? `Gazzetta: bozza giornata ${giornata} (preview copertina)`
        : `Gazzetta: giornata ${giornata}`;
    let commitSha: string;
    try {
        commitSha = await committaFile(owner, repo, repoPath, fileContent, commitMsg, ghToken, shaEsistente);
    } catch (e: any) {
        return NextResponse.json(
            { ok: false, error: `Commit su GitHub fallito: ${e.message}. Riprova; se persiste controlla GAZZETTA_GH_TOKEN.` },
            { status: 502 }
        );
    }

    // 7. Risposta
    return NextResponse.json(
        {
            ok: true,
            slug,
            giornata,
            commit: commitSha,
            preview,
            pubblicato: !preview,
            liveUrl: `https://www.fantalaghee.live/gazzetta/${slug}`,
            coverUrl: `https://www.fantalaghee.live/image/gazzetta/${slug}.webp`,
            nota: preview
                ? 'Bozza salvata come draft: non compare in elenco né è leggibile sul sito. Attendi la copertina, poi pubblica senza preview dopo OK immagine.'
                : 'Articolo pubblicato online.',
        },
        { status: 201 }
    );
}
