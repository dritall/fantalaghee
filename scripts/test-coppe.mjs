/**
 * Controlli sulle coppe: classifiche dei gironi, conversione punti→gol e
 * tabellone.
 *
 *   node --experimental-strip-types scripts/test-coppe.mjs
 *
 * Le classifiche attese sono quelle di Fantaclub (`classifica_calendario`,
 * competizione 1) lette il 1 Dicembre 2026 dopo il turno 5: se lo snapshot
 * viene aggiornato, vanno aggiornate anche queste.
 */
import { readFileSync } from 'node:fs';
import { calcolaGironi, golDaPunti, giocata, costruisciTabellone, simulaTabellone, isSquadra, percorso } from '../lib/coppe/index.ts';

let failures = 0;
const ok = (name, cond, extra = '') => {
    if (cond) console.log(`  ok  ${name}`);
    else { failures++; console.log(`  FAIL ${name}${extra ? ': ' + extra : ''}`); }
};

const d = JSON.parse(readFileSync(new URL('../lib/coppe/gironi-2627.json', import.meta.url)));
const gir = calcolaGironi(d);

// squadraId → [punti, V, N, P, GF, GS, somma fantapunti] secondo Fantaclub
const ATTESE = {
    1: [[750032,15,5,0,0,29,14,438.5],[750747,12,4,0,1,23,18,414.5],[765732,10,3,1,1,22,16,409.5],[754023,7,2,1,2,25,23,423.5],[749997,7,2,1,2,21,22,404.5],[764606,6,2,0,3,22,22,407],[764602,4,1,1,3,20,30,402],[765582,4,1,1,3,10,17,358.5],[762323,3,1,0,4,19,23,399],[758214,3,0,3,2,15,21,381.5]],
    2: [[750001,13,4,1,0,28,13,433],[758836,12,4,0,1,29,19,432.5],[750445,10,3,1,1,26,21,423],[750090,8,2,2,1,19,19,397],[759391,7,2,1,2,26,23,425.5],[752643,7,2,1,2,20,20,401.5],[762481,6,2,0,3,18,23,388.5],[753873,4,1,1,3,25,30,419.5],[765611,4,1,1,3,10,15,358.5],[750065,0,0,0,5,7,25,350.5]],
    3: [[754471,15,5,0,0,30,16,440],[751303,10,3,1,1,18,10,392.5],[753582,9,3,0,2,19,20,395],[760003,8,2,2,1,16,17,383.5],[750676,7,2,1,2,21,13,408.5],[764397,7,2,1,2,20,19,403],[762638,7,2,1,2,15,15,382],[753725,3,0,3,2,14,17,371],[750106,3,1,0,4,7,22,325.5],[759096,1,0,1,4,10,21,362.5]],
    4: [[750036,11,3,2,0,24,14,415],[761419,10,3,1,1,23,20,416],[753893,10,3,1,1,24,19,413.5],[749987,9,3,0,2,20,21,402.5],[750395,7,2,1,2,21,19,402],[750746,7,2,1,2,19,19,395.5],[754713,6,2,0,3,15,18,380.5],[759011,5,1,2,2,25,23,418.5],[753865,4,1,1,3,15,23,379],[754769,1,0,1,4,9,19,354]],
};
for (const g of [1, 2, 3, 4]) {
    const calc = gir.classifiche[g].map((r) => [r.id, r.pt, r.v, r.n, r.p, r.gf, r.gs, r.fp]);
    ok(`girone ${g} identico a Fantaclub (ordine compreso)`, JSON.stringify(calc) === JSON.stringify(ATTESE[g]), JSON.stringify(calc));
}

let scarti = 0, n = 0;
for (const g of Object.keys(d.gironi)) for (const t of d.gironi[g]) for (const m of t) {
    if (!giocata(m)) continue; n++;
    if (golDaPunti(m[2]) !== m[4] || golDaPunti(m[3]) !== m[5]) scarti++;
}
ok(`soglie gol giuste su tutte le ${n} partite giocate`, scarti === 0 && n === 100, `${scarti} scarti`);
ok('86,5 punti valgono 6 gol, non 5 come nel PDF', golDaPunti(86.5) === 6 && golDaPunti(90) === 6 && golDaPunti(82.5) === 5);
ok('sotto 66 nessun gol, 66 e 70 uno', golDaPunti(65.5) === 0 && golDaPunti(66) === 1 && golDaPunti(70) === 1 && golDaPunti(70.5) === 2);

for (const coppa of ['sl', 'ue']) {
    const t = costruisciTabellone(gir, d, coppa);
    const ids = new Set();
    Object.values(t.incontri).forEach((m) => [m.a, m.b].forEach((l) => isSquadra(l) && ids.add(l.id)));
    ok(`${coppa}: 20 squadre, ognuna una volta`, t.teste.length === 20 && ids.size === 20);
    const stesso = Object.values(t.incontri).filter((m) => isSquadra(m.a) && isSquadra(m.b) && m.a.girone === m.b.girone);
    ok(`${coppa}: nessun incrocio noto fra squadre dello stesso girone`, stesso.length === 0, stesso.map((m) => m.id).join(','));
    const s = simulaTabellone(t);
    ok(`${coppa}: la simulazione arriva alla finale`, !!s.F && (coppa === 'ue' || !!s.F3));
    ok(`${coppa}: tabellone deterministico`, JSON.stringify(costruisciTabellone(gir, d, coppa)) === JSON.stringify(t));
}
const sl = costruisciTabellone(gir, d, 'sl');
ok('Brianza Boys: preliminare 1, poi ottavo 4', percorso(sl, 749987).join('>') === 'P1>O4>Q2>S1>F', percorso(sl, 749987).join('>'));
ok('lo scambio evita Brianza Boys–Stratosvarious (stesso girone)', sl.scambi.length > 0 && isSquadra(sl.incontri.P1.b) && sl.incontri.P1.b.id !== 750395);

if (failures) { console.log(`\n${failures} controlli falliti`); process.exit(1); }
console.log('\ntutto ok');
