/**
 * Coppe 2026/27: gironi, tabellone e simulazione.
 *
 * Tutto si ricava dalle partite dei gironi (snapshot Fantaclub in
 * `gironi-2627.json`). Le classifiche non si leggono già fatte: si ricalcolano
 * dai risultati, così il test può confrontarle con quelle di Fantaclub e un
 * errore di trascrizione salta fuori subito.
 *
 * Funzioni pure, senza import: girano uguali in Next e in
 * `node --experimental-strip-types scripts/test-coppe.mjs`.
 */

export type SquadraCoppa = { nome: string; nick: string; girone: number };
/** [casa, ospite] se da giocare, [casa, ospite, punti1, punti2, gol1, gol2] se giocata */
export type PartitaGrezza = [number, number] | [number, number, number, number, number, number];
export type DatiCoppe = {
    fonte: string;
    lettoIl: string;
    giornataLegaConsolidata: number;
    turniTotali: number;
    turniGiocati: number;
    primaGiornataLega: number;
    squadre: Record<string, SquadraCoppa>;
    /** girone → turni → partite */
    gironi: Record<string, PartitaGrezza[][]>;
};

export type Esito = 'V' | 'N' | 'P';
export type RigaGirone = {
    id: number;
    pos: number;
    pt: number;
    v: number;
    n: number;
    p: number;
    gf: number;
    gs: number;
    fp: number;
    pg: number;
    forma: Esito[];
};
export type PartitaSquadra = {
    turno: number;
    avversario: number;
    giocata: boolean;
    fp?: number;
    fpAvv?: number;
    gol?: number;
    golAvv?: number;
    esito?: Esito;
};

export const GIRONI = [1, 2, 3, 4] as const;

/**
 * Fantapunti → gol. Ricavata dalle 100 partite giocate al 1 Dicembre 2026 e
 * verificata su tutte: sotto 66 nessun gol, 66–70 uno, poi uno ogni 4 punti.
 * Il PDF del regolamento salta la fascia 82,5–86 e dà 5 gol a 86,5–90: è un
 * refuso, Fantaclub ne assegna 6.
 */
export function golDaPunti(p: number): number {
    return p < 66 ? 0 : Math.max(1, Math.ceil((p - 66) / 4));
}

export const giocata = (m: PartitaGrezza): m is [number, number, number, number, number, number] => m.length > 2;

export type Zona = 'slBye' | 'slPre' | 'ueBye' | 'uePre';
export function zonaDi(pos: number): Zona {
    return pos <= 3 ? 'slBye' : pos <= 5 ? 'slPre' : pos <= 8 ? 'ueBye' : 'uePre';
}
export const ZONA_ETICHETTA: Record<Zona, string> = {
    slBye: 'Super Lega · BYE agli ottavi',
    slPre: 'Super Lega · turno preliminare',
    ueBye: 'Coppa UEFA · BYE agli ottavi',
    uePre: 'Coppa UEFA · turno preliminare',
};

/** Classifiche dei gironi e calendario di ogni squadra. */
export function calcolaGironi(d: DatiCoppe) {
    const classifiche: Record<number, RigaGirone[]> = {};
    const partite: Record<number, PartitaSquadra[]> = {};

    for (const g of GIRONI) {
        const righe = new Map<number, RigaGirone>();
        Object.entries(d.squadre).forEach(([id, s]) => {
            if (s.girone !== g) return;
            righe.set(Number(id), { id: Number(id), pos: 0, pt: 0, v: 0, n: 0, p: 0, gf: 0, gs: 0, fp: 0, pg: 0, forma: [] });
            partite[Number(id)] = [];
        });
        (d.gironi[String(g)] || []).forEach((turno, ti) => {
            turno.forEach((m) => {
                const [a, b] = m;
                if (!giocata(m)) {
                    partite[a]?.push({ turno: ti + 1, avversario: b, giocata: false });
                    partite[b]?.push({ turno: ti + 1, avversario: a, giocata: false });
                    return;
                }
                const lati: [number, number, number, number, number, number][] = [
                    [a, b, m[2], m[3], m[4], m[5]],
                    [b, a, m[3], m[2], m[5], m[4]],
                ];
                for (const [io, avv, fp, fpAvv, gol, golAvv] of lati) {
                    const r = righe.get(io);
                    if (!r) continue;
                    const esito: Esito = gol > golAvv ? 'V' : gol < golAvv ? 'P' : 'N';
                    r.pg++;
                    r.fp += fp;
                    r.gf += gol;
                    r.gs += golAvv;
                    if (esito === 'V') {
                        r.pt += 3;
                        r.v++;
                    } else if (esito === 'N') {
                        r.pt += 1;
                        r.n++;
                    } else r.p++;
                    r.forma.push(esito);
                    partite[io].push({ turno: ti + 1, avversario: avv, giocata: true, fp, fpAvv, gol, golAvv, esito });
                }
            });
        });
        // a pari punti Fantaclub ordina per somma dei fantapunti
        const ordinate = Array.from(righe.values()).sort((x, y) => y.pt - x.pt || y.fp - x.fp);
        ordinate.forEach((r, i) => (r.pos = i + 1));
        classifiche[g] = ordinate;
    }

    const posizione: Record<number, RigaGirone> = {};
    GIRONI.forEach((g) => classifiche[g].forEach((r) => (posizione[r.id] = r)));
    Object.values(partite).forEach((l) => l.sort((x, y) => x.turno - y.turno));
    return { classifiche, partite, posizione };
}

export type Gironi = ReturnType<typeof calcolaGironi>;

/** Quale linea si gioca una partita futura, se le due squadre ci stanno a cavallo. */
export function sfidaDiZona(pa: number, pb: number): string | null {
    const lo = Math.min(pa, pb);
    const hi = Math.max(pa, pb);
    if (lo >= 3 && lo <= 5 && hi >= 4 && hi <= 7) return 'Sfida per la Super Lega';
    if (lo >= 2 && lo <= 3 && hi <= 5) return 'Sfida per il BYE';
    if (lo >= 7 && lo <= 8 && hi >= 9) return 'Sfida per il BYE UEFA';
    return null;
}

/* ------------------------------------------------------------------ tabellone
 * Regola degli incroci, decisa con Davide il 1 Dicembre 2026 (il PDF dice chi
 * ha il BYE e chi va al preliminare, non come si accoppiano le squadre):
 *  1. teste di serie 1–20: piazzamento nel girone, poi punti, poi fantapunti;
 *  2. preliminare 13–20, 14–19, 15–18, 16–17;
 *  3. ottavi a tabellone fisso 1–16, 8–9, 5–12, 4–13 | 3–14, 6–11, 7–10, 2–15,
 *     dove 13–16 sono le vincenti del preliminare;
 *  4. due squadre dello stesso girone non si incrociano finché si può
 *     evitare: si scambia la peggio piazzata con quella della partita accanto;
 *  5. andata in casa della peggio piazzata, ritorno della testa di serie.
 * ------------------------------------------------------------------------- */

export type Coppa = 'sl' | 'ue';
export type TestaDiSerie = { id: number; seed: number; pos: number; pt: number; media: number; girone: number };
export type Lato = TestaDiSerie | { da: string; perdente?: boolean };
export type IncontroTabellone = { id: string; a: Lato; b: Lato };
export type Tabellone = { teste: TestaDiSerie[]; incontri: Record<string, IncontroTabellone>; scambi: string[] };
export type Risultati = Record<string, { vince: TestaDiSerie; perde: TestaDiSerie }>;

export const ORDINE_INCONTRI = ['P1', 'P2', 'P3', 'P4', 'O1', 'O2', 'O3', 'O4', 'O5', 'O6', 'O7', 'O8', 'Q1', 'Q2', 'Q3', 'Q4', 'S1', 'S2', 'F', 'F3'];
export const PROSSIMO: Record<string, string> = {
    P4: 'O1', P1: 'O4', P2: 'O5', P3: 'O8',
    O1: 'Q1', O2: 'Q1', O3: 'Q2', O4: 'Q2', O5: 'Q3', O6: 'Q3', O7: 'Q4', O8: 'Q4',
    Q1: 'S1', Q2: 'S1', Q3: 'S2', Q4: 'S2', S1: 'F', S2: 'F',
};
export const GIORNATE_TURNO: Record<string, string> = { P: 'G20 · G21', O: 'G23 · G24', Q: 'G26 · G27', S: 'G29 · G30', F: 'G32' };

export const isSquadra = (l: Lato | null | undefined): l is TestaDiSerie => !!l && 'seed' in l;

export function testeDiSerie(gir: Gironi, d: DatiCoppe, coppa: Coppa): TestaDiSerie[] {
    const base = coppa === 'sl' ? 0 : 5;
    const elenco: TestaDiSerie[] = [];
    GIRONI.forEach((g) =>
        gir.classifiche[g].forEach((r) => {
            const k = r.pos - base;
            if (k >= 1 && k <= 5)
                elenco.push({ id: r.id, seed: 0, pos: r.pos, pt: r.pt, media: r.pg ? r.fp / r.pg : 0, girone: d.squadre[r.id].girone });
        })
    );
    elenco.sort((x, y) => x.pos - y.pos || y.pt - x.pt || y.media - x.media);
    elenco.forEach((t, i) => (t.seed = i + 1));
    return elenco;
}

function separaGironi(coppie: [TestaDiSerie, TestaDiSerie][], nome: (id: number) => string, log: string[]) {
    const stesso = (x: TestaDiSerie, y: TestaDiSerie) => x.girone === y.girone;
    coppie.forEach((c, i) => {
        if (!stesso(c[0], c[1])) return;
        for (const j of [i + 1, i - 1, i + 2, i - 2, i + 3, i - 3]) {
            const altra = coppie[j];
            if (!altra) continue;
            if (!stesso(c[0], altra[1]) && !stesso(altra[0], c[1])) {
                log.push(`${nome(c[1].id)} e ${nome(altra[1].id)} si scambiano di posto: ${nome(c[1].id)} avrebbe trovato una squadra del suo girone.`);
                const t = c[1];
                c[1] = altra[1];
                altra[1] = t;
                return;
            }
        }
    });
    return coppie;
}

export function costruisciTabellone(gir: Gironi, d: DatiCoppe, coppa: Coppa): Tabellone {
    const teste = testeDiSerie(gir, d, coppa);
    const s = (n: number) => teste[n - 1];
    const nome = (id: number) => d.squadre[id]?.nome ?? String(id);
    const scambi: string[] = [];
    const pre = separaGironi([[s(13), s(20)], [s(14), s(19)], [s(15), s(18)], [s(16), s(17)]], nome, scambi);
    const bye = separaGironi([[s(8), s(9)], [s(5), s(12)], [s(6), s(11)], [s(7), s(10)]], nome, scambi);
    const M: Record<string, IncontroTabellone> = {};
    pre.forEach((c, i) => (M[`P${i + 1}`] = { id: `P${i + 1}`, a: c[0], b: c[1] }));
    M.O1 = { id: 'O1', a: s(1), b: { da: 'P4' } };
    M.O2 = { id: 'O2', a: bye[0][0], b: bye[0][1] };
    M.O3 = { id: 'O3', a: bye[1][0], b: bye[1][1] };
    M.O4 = { id: 'O4', a: s(4), b: { da: 'P1' } };
    M.O5 = { id: 'O5', a: s(3), b: { da: 'P2' } };
    M.O6 = { id: 'O6', a: bye[2][0], b: bye[2][1] };
    M.O7 = { id: 'O7', a: bye[3][0], b: bye[3][1] };
    M.O8 = { id: 'O8', a: s(2), b: { da: 'P3' } };
    const albero: [string, string, string][] = [
        ['Q1', 'O1', 'O2'], ['Q2', 'O3', 'O4'], ['Q3', 'O5', 'O6'], ['Q4', 'O7', 'O8'],
        ['S1', 'Q1', 'Q2'], ['S2', 'Q3', 'Q4'], ['F', 'S1', 'S2'],
    ];
    albero.forEach(([id, x, y]) => (M[id] = { id, a: { da: x }, b: { da: y } }));
    if (coppa === 'sl') M.F3 = { id: 'F3', a: { da: 'S1', perdente: true }, b: { da: 'S2', perdente: true } };
    return { teste, incontri: M, scambi };
}

export function risolvi(lato: Lato, ris: Risultati | null): TestaDiSerie | null {
    if (isSquadra(lato)) return lato;
    const r = ris?.[lato.da];
    if (!r) return null;
    return lato.perdente ? r.perde : r.vince;
}

/** Passa chi ha la media fantapunti più alta nei gironi; a parità la testa di serie. Gioco, non pronostico. */
export function simulaTabellone(t: Tabellone): Risultati {
    const ris: Risultati = {};
    for (const id of ORDINE_INCONTRI) {
        const m = t.incontri[id];
        if (!m) continue;
        const a = risolvi(m.a, ris);
        const b = risolvi(m.b, ris);
        if (!a || !b) continue;
        const vince = a.media > b.media || (a.media === b.media && a.seed < b.seed) ? a : b;
        ris[id] = { vince, perde: vince === a ? b : a };
    }
    return ris;
}

export function etichettaLato(l: Lato): string {
    if (isSquadra(l)) return '';
    const k = l.da;
    const tipo = k[0] === 'P' ? 'prelim.' : k[0] === 'O' ? 'ottavo' : k[0] === 'Q' ? 'quarto' : 'semi';
    return `${l.perdente ? 'Perdente' : 'Vincente'} ${tipo} ${k.slice(1)}`;
}

/** Gli incontri che una squadra giocherebbe vincendo sempre, dal primo alla finale. */
export function percorso(t: Tabellone, id: number): string[] {
    const inizio = Object.values(t.incontri).find((m) => (isSquadra(m.a) && m.a.id === id) || (isSquadra(m.b) && m.b.id === id));
    const out: string[] = [];
    let k: string | undefined = inizio?.id;
    while (k) {
        out.push(k);
        k = PROSSIMO[k];
    }
    return out;
}
