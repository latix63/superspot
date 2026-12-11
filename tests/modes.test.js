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
console.log(`${n} groupes de tests OK`);
