// Tests des objectifs (Car Bingo) : node tests/modes.test.js
const assert = require('assert');
require('../cars.js');
const P = require('../progress.js');
const M = require('../modes.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const car = (brand, model, extra = {}) => ({ status: 'ok', src: 'gemini', brand, model, confidence: 0.9, ...extra });

t('faits sur une voiture reconnue', () => {
  const f = M.facts(car('Ferrari', '488 GTB', { years: '2015-2019', value: 220000, color: 'Rouge', body: 'coupé' }));
  assert.strictEqual(f.id, 'ferrari-488'); assert.strictEqual(f.brand, 'ferrari'); assert.strictEqual(f.country, 'it');
  assert.strictEqual(f.color, 'rouge'); assert.strictEqual(f.body, 'coupe'); assert.strictEqual(f.year, 2015); assert.strictEqual(f.cat, 'super');
  const g = M.facts(car('Toyota', 'Hilux', { color: 'blanche', body: 'pick-up' }));
  assert.strictEqual(g.color, 'blanc'); assert.strictEqual(g.body, 'pickup'); assert.strictEqual(g.country, 'jp');
  // hors catalogue : catégorie, rareté et pays donnés par l'IA
  const h = M.facts(car('Hongqi', 'H9', { cat: 'luxe', rarity: 'K', country: 'cn', color: 'noir' }));
  assert.strictEqual(h.id, ''); assert.strictEqual(h.cat, 'luxe'); assert.strictEqual(h.country, 'cn');
  assert.strictEqual(M.facts(car('Ferrari', 'F40', { confidence: 0.3 })), null);
  assert.strictEqual(M.facts({ status: 'pending' }), null);
});
t('critères', () => {
  const f = M.facts(car('Porsche', '911 GT3 RS', { years: '2022-', value: 300000, color: 'jaune', body: 'coupe' }));
  for (const id of ['brand:porsche', 'country:de', 'color:jaune', 'body:coupe', 'value:200000', 'rarity:R', 'era:new']) assert.ok(M.meets(id, f), id);
  for (const id of ['brand:ferrari', 'country:it', 'color:rouge', 'body:cabriolet', 'value:500000', 'era:old', 'cat:jdm']) assert.ok(!M.meets(id, f), id);
  assert.strictEqual(M.criterion('color:rouge').label, 'Voiture rouge');
  assert.strictEqual(M.criterion('country:jp').label, 'Voiture japonaise');
  assert.strictEqual(M.criterion('value:1000000').label, 'Plus de 1 M€');
  assert.strictEqual(M.criterion('nimporte:quoi'), null);
});
t('toutes les grilles sont valides', () => {
  for (const v of Object.keys(M.BINGO_VARIANTS)) for (const size of [3, 4]) for (let i = 0; i < 20; i++) {
    const g = M.bingoGrid(v, size, 'seed' + i);
    assert.strictEqual(g.cells.length, size * size, `${v} ${size}`);
    assert.strictEqual(new Set(g.cells.map((c) => c.id)).size, size * size, 'doublon ' + v);
    for (const c of g.cells) assert.ok(M.criterion(c.id), c.id);
  }
  // même graine = même grille
  assert.deepStrictEqual(M.bingoGrid('classic', 3, 'abc'), M.bingoGrid('classic', 3, 'abc'));
  assert.notDeepStrictEqual(M.bingoGrid('classic', 3, 'abc').cells, M.bingoGrid('classic', 3, 'abd').cells);
});
t('lignes et victoire', () => {
  assert.strictEqual(M.bingoLines(3).length, 8);
  assert.strictEqual(M.bingoLines(4).length, 10);
  const g = { size: 3, cells: [...Array(9)].map((_, i) => ({ id: 'color:rouge', shot: null })) };
  for (const i of [0, 4]) g.cells[i].shot = 'x';
  assert.ok(!M.bingoWon(g, 'line'));
  g.cells[8].shot = 'y'; // diagonale
  assert.ok(M.bingoWon(g, 'line')); assert.ok(!M.bingoWon(g, 'lines2')); assert.ok(!M.bingoWon(g, 'full'));
  for (const i of [1, 7]) g.cells[i].shot = 'z'; // colonne du milieu
  assert.ok(M.bingoWon(g, 'lines2'));
  g.cells.forEach((c) => { c.shot = 'w'; });
  assert.ok(M.bingoWon(g, 'full')); assert.ok(M.bingoWon(g, 'max'));
  assert.strictEqual(M.bingoState(g).lines, 8);
});
t('une photo remplit plusieurs cases, une seule fois', () => {
  const g = { size: 3, cells: ['brand:ferrari', 'color:rouge', 'country:it', 'color:noir', 'body:cabriolet', 'value:100000', 'era:old', 'cat:jdm', 'brand:porsche'].map((id) => ({ id, shot: null })) };
  const hits = M.bingoApply(g, 's1', car('Ferrari', 'Roma', { color: 'rouge', body: 'coupe', value: 200000 }));
  assert.deepStrictEqual(hits, [0, 1, 2, 5]);
  assert.deepStrictEqual(M.bingoApply(g, 's1', car('Ferrari', 'Roma', { color: 'rouge' })), []); // même photo
  assert.deepStrictEqual(M.bingoApply(g, 's2', car('Ferrari', 'F8', { color: 'rouge' })), []); // cases déjà prises
  assert.deepStrictEqual(M.bingoApply(g, 's3', car('Porsche', '911', { color: 'noir', body: 'cabriolet' }), false), [3]); // une case seulement
  assert.deepStrictEqual(M.bingoApply(g, 's4', car('Porsche', '911', { confidence: 0.2, color: 'noir', body: 'cabriolet' })), []); // incertaine
});
t('XP du Bingo une seule fois et trophées', () => {
  const p = P.newProfile();
  const r = P.rewardBingo(p, 'g1', { filled: 5, won: true, full: false });
  assert.strictEqual(r.xp, 5 * 5 + 40); assert.strictEqual(P.rewardBingo(p, 'g1', { filled: 9 }), null);
  assert.strictEqual(P.rewardBingo(p, 'g2', { filled: 9, won: true, full: true }).xp, 45 + 40 + 100);
  const ids = P.checkTrophies(p).map((e) => e.trophy.id);
  assert.ok(ids.includes('bingo-1') && ids.includes('bingo-full'));
  assert.strictEqual(p.stats.bingos, 2);
});
t('Wanted : cibles, indices et validation', () => {
  const data = require('fs').readFileSync(require('path').join(__dirname, '../data.js'), 'utf8');
  for (const [diff, d] of Object.entries(M.WANTED)) for (const [id, spots] of d.targets) {
    assert.ok(M.criterion(id), id);
    for (const sp of spots) assert.ok(data.includes(`id: '${sp}'`), 'destination ' + sp);
  }
  const w = M.wantedPick('normal', 'x');
  assert.deepStrictEqual(w, M.wantedPick('normal', 'x'));
  assert.ok(w.spots.includes(w.spot));
  assert.strictEqual(M.wantedHints(w).length, 1);
  assert.strictEqual(M.wantedHints(M.wantedPick('expert', 'y')).length, 0);
  const t911 = { diff: 'normal', target: 'family:porsche-911' };
  assert.ok(M.wantedMatch(t911, car('Porsche', '911 Carrera S', { years: '2019-' })));
  assert.ok(M.wantedMatch(t911, car('Porsche', '911 GT3 RS', { years: '2022-' }))); // une version compte
  assert.ok(!M.wantedMatch(t911, car('Porsche', 'Cayenne')));
  assert.ok(!M.wantedMatch(t911, car('Porsche', '911', { confidence: 0.3 })));
  assert.ok(M.wantedMatch({ diff: 'easy', target: 'brand:ferrari' }, car('Ferrari', 'Purosangue')));
  const p = P.newProfile();
  assert.strictEqual(P.rewardWanted(p, 'w1', { found: true, diff: 'expert', xp: 200 }).xp, 200);
  assert.strictEqual(P.rewardWanted(p, 'w1', { found: true, diff: 'expert', xp: 200 }), null);
  assert.strictEqual(P.rewardWanted(p, 'w2', { found: false, diff: 'easy', xp: 30 }).xp, 0);
  const ids = P.checkTrophies(p).map((e) => e.trophy.id);
  assert.ok(ids.includes('wanted-1') && ids.includes('wanted-expert'));
});
t('missions du jour et de la semaine', () => {
  const day = new Date(2026, 11, 11, 15, 0).getTime(); // vendredi
  assert.strictEqual(M.dayKey(day), '2026-12-11');
  assert.strictEqual(M.weekKey(day), '2026-12-07'); // lundi
  assert.strictEqual(M.periodEnd('day', day), new Date(2026, 11, 12).getTime());
  assert.strictEqual(M.periodEnd('week', day), new Date(2026, 11, 14).getTime());
  const p = P.newProfile();
  const m = M.ensureMissions(p, day);
  assert.strictEqual(m.daily.length, 3); assert.strictEqual(m.weekly.length, 3);
  // mêmes missions pour tout le monde le même jour, d'autres le lendemain
  assert.deepStrictEqual(M.ensureMissions(P.newProfile(), day + 3600e3).daily.map((x) => x.id), m.daily.map((x) => x.id));
  const tomorrow = M.ensureMissions(P.newProfile(), day + 86400e3);
  assert.strictEqual(tomorrow.day, '2026-12-12');
  for (const id of Object.keys(M.MISSIONS)) assert.ok(M.MISSIONS[id].on || M.MISSIONS[id].distinct, id);
  // missions imposées pour tester chaque type
  p.missions.daily = [{ id: 'd-de3', n: 0, seen: [], done: 0 }, { id: 'd-brands3', n: 0, seen: [], done: 0 }, { id: 'd-jury80', n: 0, seen: [], done: 0 }];
  p.missions.weekly = [{ id: 'w-cities7', n: 0, seen: [], done: 0 }, { id: 'w-duel3', n: 0, seen: [], done: 0 }, { id: 'w-new15', n: 0, seen: [], done: 0 }];
  const shot = (brand, model, isNew = false) => M.missionEvent(p, { type: 'shot', car: car(brand, model), isNew }, day);
  assert.deepStrictEqual(shot('Porsche', '911'), []);
  assert.deepStrictEqual(shot('Porsche', 'Cayenne'), []); // même marque : pas une marque de plus
  assert.strictEqual(p.missions.daily[1].n, 1);
  const done = shot('BMW', 'M3', true);
  assert.deepStrictEqual(done.map((d) => d.id), ['d-de3']); // 3 allemandes
  assert.deepStrictEqual(shot('Ferrari', 'F40').map((d) => d.id), ['d-brands3']);
  assert.deepStrictEqual(shot('Audi', 'R8'), []); // déjà accomplies : plus rien
  assert.strictEqual(p.missions.weekly[2].n, 1);
  assert.deepStrictEqual(M.missionEvent(p, { type: 'jury', score: 79 }, day), []);
  assert.strictEqual(M.missionEvent(p, { type: 'jury', score: 81 }, day)[0].xp, 40);
  M.missionEvent(p, { type: 'game', city: 'monaco' }, day);
  M.missionEvent(p, { type: 'game', city: 'monaco' }, day);
  assert.strictEqual(p.missions.weekly[0].n, 1);
  M.missionEvent(p, { type: 'duel', won: false }, day);
  M.missionEvent(p, { type: 'duel', won: true }, day);
  assert.strictEqual(p.missions.weekly[1].n, 1);
  const st = M.missionState(p, day);
  assert.strictEqual(st.daily.filter((x) => x.done).length, 3);
  // le profil survit à la migration
  assert.deepStrictEqual(P.migrate(JSON.parse(JSON.stringify(p))).missions, p.missions);
});
t('collections thématiques', () => {
  const C = require('../cars.js');
  for (const col of M.COLLECTIONS) {
    if (col.slots) for (const ids of col.slots) for (const id of ids) assert.ok(C.CARS.find((c) => c.id === id), `${col.id} : ${id}`);
    else assert.ok(C.CARS.filter((c) => col.rule.test(c, { bestValue: 2e6 })).length >= col.rule.count, `${col.id} faisable`);
    assert.ok(M.DIFF[col.diff], col.id);
  }
  const p = P.newProfile();
  const find = (id, value = 0) => { p.discoveries[id] = { count: 1, bestValue: value, first: {}, sightings: [], history: [] }; };
  ['ferrari-laferrari', 'mclaren-p1'].forEach((id) => find(id));
  let st = M.collectionState(p).find((c) => c.id === 'holy-trinity');
  assert.strictEqual(st.n, 2); assert.ok(!st.complete);
  assert.deepStrictEqual(M.checkCollections(p), []);
  find('porsche-918');
  const done = M.checkCollections(p);
  assert.deepStrictEqual(done.map((d) => d.id), ['holy-trinity']);
  assert.strictEqual(p.xp, 1000);
  assert.deepStrictEqual(M.checkCollections(p), []); // une seule fois
  // une case accepte plusieurs modèles ; une découverte compte pour plusieurs collections
  find('toyota-gr-supra'); find('nissan-skyline-gtr'); find('mazda-rx7'); find('acura-nsx');
  assert.ok(M.collectionState(p).find((c) => c.id === 'jdm-legends').complete);
  assert.strictEqual(M.collectionState(p).find((c) => c.id === 'super-10s').n, 3); // LaFerrari, P1 et 918
  // règle sur la valeur
  for (const id of ['ferrari-f40', 'ferrari-f50', 'ferrari-enzo']) find(id, 2e6);
  assert.strictEqual(M.collectionState(p).find((c) => c.id === 'millionaires').n, 3);
  const ids = P.checkTrophies(p).map((e) => e.trophy.id);
  assert.ok(ids.includes('collections-1'));
});
t('défi du jour', () => {
  const spots = [{ id: 'monaco', points: [[1, 2], [3, 4]] }, { id: 'tokyo', points: [[5, 6]] }, { id: 'w|1|2|x|y', world: true, points: [[0, 0]] }];
  const a = M.dailyChallenge('2026-12-11', spots), b = M.dailyChallenge('2026-12-11', spots);
  assert.deepStrictEqual(a, b); // le même pour tout le monde
  assert.ok(['monaco', 'tokyo'].includes(a.spot) && a.ms >= 180000 && M.criterion(a.theme));
  for (const th of M.DAILY_THEMES) assert.ok(M.criterion(th), th);
  const days = new Set(Array.from({ length: 20 }, (_, i) => M.dailyChallenge(`2026-12-${String(i + 1).padStart(2, '0')}`, spots).theme));
  assert.ok(days.size > 5, 'le thème change selon le jour');
  const car = (brand, model, color) => ({ status: 'ok', brand, model, color, confidence: 0.9 });
  const sc = M.dailyScore([car('Ferrari', 'LaFerrari', 'rouge'), car('Ferrari', 'LaFerrari', 'rouge'), { status: 'ok', confidence: 0.2 }], 'color:rouge');
  assert.ok(sc.rows[0].bonus); assert.strictEqual(sc.rows[0].pts, M.DAILY_POINTS[sc.rows[0].rarity] * 2);
  assert.strictEqual(sc.rows[1].pts, 0); // même modèle
  assert.strictEqual(sc.rows[2].pts, 0); // non reconnue
  assert.strictEqual(sc.total, sc.rows[0].pts);
  const p = P.newProfile();
  assert.strictEqual(M.dailyBegin(p, '2026-12-10'), true);
  assert.strictEqual(M.dailyBegin(p, '2026-12-10'), false); // une seule tentative officielle
  const r = M.dailyFinish(p, '2026-12-10', 300);
  assert.strictEqual(r.streak, 1); assert.ok(r.record); assert.strictEqual(r.xp, 50);
  assert.strictEqual(M.dailyFinish(p, '2026-12-10', 999), null);
  M.dailyBegin(p, '2026-12-11');
  assert.strictEqual(M.dailyFinish(p, '2026-12-11', 100).streak, 2);
  M.dailyBegin(p, '2026-12-13');
  assert.strictEqual(M.dailyFinish(p, '2026-12-13', 0).streak, 1); // jour manqué
  assert.strictEqual(p.daily.best, 300); assert.strictEqual(p.daily.bestStreak, 2);
  assert.strictEqual(M.dayBefore('2027-01-01'), '2026-12-31');
  assert.ok(P.checkTrophies(p).map((e) => e.trophy.id).includes('daily-1'));
});
t('contrats', () => {
  const t0 = new Date(2026, 11, 11, 15).getTime();
  const per = M.contractPeriod(t0);
  assert.ok(per.end > t0 && per.end - t0 <= 3 * 86400000);
  assert.strictEqual(new Date(per.end).getHours(), 0);
  assert.strictEqual(M.contractPeriod(per.end - 1).key, per.key);
  assert.notStrictEqual(M.contractPeriod(per.end).key, per.key);
  for (let k = 0; k < 60; k++) {
    const offers = M.contractOffers(`c${k}`);
    assert.strictEqual(offers.length, 3);
    for (const o of offers) { assert.ok(o.req.length >= 1, o.id); assert.ok(o.xp > 0 && o.client); }
  }
  assert.deepStrictEqual(M.contractOffers('c7'), M.contractOffers('c7'));
  const p = P.newProfile();
  const st = M.contractState(p, t0);
  const [model, second, cover] = st.offers;
  assert.ok(st.offers.every((o) => o.status === 'open'));
  assert.ok(M.contractAccept(p, model.id, t0));
  assert.ok(M.contractAccept(p, cover.id, t0));
  assert.ok(!M.contractAccept(p, second.id, t0)); // 2 au plus
  // une photo qui ne remplit pas les conditions ne livre rien
  assert.deepStrictEqual(M.contractEvent(p, { type: 'shot', city: 'nowhere', f: { id: 'x', name: 'X', brand: 'x' } }, t0), []);
  // fausse photo qui remplit la commande « modèle » dans la bonne ville
  const crit = M.criterion(model.req[0]);
  const car = crit.car;
  const f = { id: car.id, name: car.name, brand: car.brand, country: car.country, cat: car.cat, rarity: car.rarity, value: 0, color: '', body: '', year: 2020 };
  assert.deepStrictEqual(M.contractEvent(p, { type: 'shot', city: 'ailleurs', f }, t0), []); // mauvaise ville
  const d = M.contractEvent(p, { type: 'shot', city: model.spot, f }, t0);
  assert.deepStrictEqual(d.map((x) => x.id), [model.id]);
  assert.strictEqual(M.contractState(p, t0).offers[0].status, 'done');
  assert.ok(M.contractAccept(p, second.id, t0)); // une place s'est libérée
  assert.ok(M.contractDrop(p, second.id, t0));
  // période suivante : nouvelles offres, rien d'actif
  assert.strictEqual(M.contractState(p, per.end + 1000).active, 0);
});
t('Bingo et Wanted en duel', () => {
  assert.strictEqual(M.duelWantedPick('monaco', 'AB|1'), M.duelWantedPick('monaco', 'AB|1')); // même cible pour les deux joueurs
  for (const sp of ['monaco', 'tokyo', 'xyz']) assert.ok(M.criterion(M.duelWantedPick(sp, 's')), sp);
  assert.strictEqual(M.duelWantedScore(null), 0);
  assert.strictEqual(M.duelWantedScore(61500), 161);
  const g = M.bingoGrid('classic', 3, 'AB|1');
  assert.deepStrictEqual(g, M.bingoGrid('classic', 3, 'AB|1'));
  assert.strictEqual(M.duelBingoScore(g), 0);
});
console.log(`${n} groupes de tests OK`);
t('Bingo : cases faciles selon le pays de la destination', () => {
  for (let i = 0; i < 20; i++) {
    const g = M.bingoGrid('classic', 3, 'ny' + i, 'US');
    assert.strictEqual(g.cells.length, 9);
    assert.ok(g.cells.some((c) => M.LOCAL_EASY.us.includes(c.id)));
    assert.strictEqual(new Set(g.cells.map((c) => c.id)).size, 9);
  }
  assert.ok(M.meets('taxi:1', M.facts(car('Toyota', 'Camry', { taxi: true }))));
  assert.ok(!M.meets('taxi:1', M.facts(car('Toyota', 'Camry'))));
});
t('Bingo : case « Nouveau modèle au CarDex »', () => {
  const g = { cells: [{ id: 'new:1', shot: null }] };
  const c = car('Porsche', '911');
  const id = M.facts(c).id;
  assert.ok(id);
  assert.deepStrictEqual(M.bingoApply(g, 's1', c, true, [id]), []);
  assert.deepStrictEqual(M.bingoApply(g, 's1', c, true, []), [0]);
  for (const v of Object.values(M.BINGO_VARIANTS)) assert.ok(!v.pool.includes('rarity:U'));
});
t('Bingo classique : au plus 1 case difficile en 3×3, cases « moins de »', () => {
  const HARD = /^(brand:(ferrari|lamborghini|mclaren|rollsroyce|bentley|astonmartin)|cat:(super|hyper|luxe)|value:([2-9]\d{5}|\d{7,})|rarity:[RELM])$/;
  for (let i = 0; i < 50; i++) assert.ok(M.bingoGrid('classic', 3, 'h' + i, 'FR').cells.filter((c) => HARD.test(c.id)).length <= 1);
  assert.ok(M.meets('under:20000', M.facts(car('Renault', 'Clio', { value: 12000 }))));
  assert.ok(!M.meets('under:20000', M.facts(car('Renault', 'Clio'))));
});
t('Bingo : joker remplace une case non cochée', () => {
  const g = M.bingoGrid('classic', 3, 'jk', 'FR');
  const before = g.cells[0].id;
  const id = M.bingoSwap(g, 0, 1);
  assert.ok(id && id !== before && g.cells.filter((c) => c.id === id).length === 1);
  g.cells[1].shot = 's'; assert.strictEqual(M.bingoSwap(g, 1, 1), null);
});
