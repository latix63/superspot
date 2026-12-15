// Tests de la progression : node tests/progress.test.js
const assert = require('assert');
require('../cars.js');
const P = require('../progress.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const m = (brand, model, generation, years) => { const r = P.matchCar({ brand, model, generation, years }); return r && r.car ? r.car.id : r && r.brand ? 'brand:' + r.brand : null; };

t('alias et normalisation', () => {
  assert.strictEqual(m('Porsche', '911 GT3 RS'), 'porsche-911-gt3-rs');
  assert.strictEqual(m('Porsche', 'GT3RS'), 'porsche-911-gt3-rs');
  assert.strictEqual(m('Porsche', 'GT3 RS', '992'), 'porsche-911-gt3-rs');
  assert.strictEqual(m('Porsche', '911 Carrera 4S', '992'), 'porsche-911');
  assert.strictEqual(m('Porsche', '911 Carrera', '964'), 'porsche-911-classic');
  assert.strictEqual(m('Mercedes-AMG', 'GT R'), 'mercedes-amg-gt');
  assert.strictEqual(m('Mercedes-Benz', 'CLS 63 AMG'), 'brand:mercedes');
  assert.strictEqual(m('Lamborghini', 'Huracán EVO'), 'lamborghini-huracan');
  assert.strictEqual(m('Nissan', 'Skyline GT-R', 'R34'), 'nissan-skyline-gtr');
  assert.strictEqual(m('Nissan', 'GT-R', 'R35'), 'nissan-gtr-r35');
  assert.strictEqual(m('Toyota', 'Supra', 'A80'), 'toyota-supra-mk4');
  assert.strictEqual(m('Toyota', 'GR Supra', 'A90'), 'toyota-gr-supra');
  assert.strictEqual(m('Mazda', 'MX-5', 'ND'), 'mazda-mx5');
  assert.strictEqual(m('Volkswagen', 'T-Roc'), 'vw-troc');
  assert.strictEqual(m('Volkswagen', 'Up!'), 'brand:volkswagen');
  assert.strictEqual(m('Renault', 'Clio', '', '2007'), 'renault-clio-3');
  assert.strictEqual(m('Renault', 'Clio', '', '2021-2024'), 'renault-clio-5');
  assert.strictEqual(m('Renault', 'Clio III'), 'renault-clio-3');
  assert.strictEqual(m('Renault', 'Clio'), 'brand:renault');
  assert.strictEqual(m('Volkswagen', 'Golf GTI', '', '2018'), 'vw-golf-gti');
  assert.strictEqual(m('Renault', 'Megane RS', '', '2019'), 'renault-megane-rs');
  assert.strictEqual(m('Peugeot', '208', '', '2020'), 'peugeot-208');
  assert.strictEqual(m('Citroën', 'C3'), 'citroen-c3');
  assert.strictEqual(m('Mercedes-Benz', 'C 220 d'), 'mercedes-classe-c');
  assert.strictEqual(m('Inconnue', 'Truc'), null);
});
t('pas de version rare par défaut', () => {
  assert.strictEqual(m('Ferrari', '458'), 'ferrari-458-italia');
  assert.strictEqual(m('Ferrari', '458 Spider'), 'ferrari-458-spider');
  assert.strictEqual(m('Ferrari', '458 Speciale'), 'ferrari-458-speciale');
  assert.strictEqual(m('Ferrari', '458 Speciale Aperta'), 'ferrari-458-speciale-aperta');
  assert.strictEqual(m('Ferrari', 'LaFerrari'), 'ferrari-laferrari');
});
t('les années départagent', () => {
  assert.strictEqual(m('Honda', 'NSX', '', '2016-2022'), 'honda-nsx-nc1');
  assert.strictEqual(m('Honda', 'NSX', '', '1990-2005'), 'honda-nsx-na1');
  assert.strictEqual(m('Honda', 'NSX'), 'brand:honda'); // ambigu sans années : pas de découverte rare inventée
  assert.strictEqual(m('Ford', 'GT', '', '2017-2022'), 'ford-gt-2017');
});
t('niveaux et titres', () => {
  assert.strictEqual(P.levelFor(0), 1);
  assert.strictEqual(P.levelFor(P.CONFIG.levelXp(5)), 5);
  assert.strictEqual(P.levelFor(P.CONFIG.levelXp(5) - 1), 4);
  assert.strictEqual(P.titleFor(1), 'Spotter débutant');
  assert.strictEqual(P.titleFor(12), 'Photographe amateur');
  assert.strictEqual(P.levelFor(1e9), 100);
  for (let L = 2; L <= 100; L++) assert.ok(P.CONFIG.levelXp(L) > P.CONFIG.levelXp(L - 1));
});
const shot = (id, model, extra = {}) => ({ id, car: { brand: 'Ferrari', model, confidence: 0.9, value: 150000, label: 'Ferrari ' + model }, pano: 'P' + id, ll: [43.7 + Math.random() * 0.01, 7.4], city: 'Monaco', ...extra });
t('découverte, doublons et anti-F5', () => {
  const p = P.newProfile();
  const a = P.registerShot(p, shot(1, '458'));
  assert.strictEqual(a.type, 'new'); assert.strictEqual(a.xp, 75); assert.strictEqual(p.xp, 75);
  assert.strictEqual(P.registerShot(p, shot(1, '458')).type, 'skip'); // même photo (F5)
  assert.strictEqual(p.xp, 75);
  const same = shot(2, '458', { pano: 'P1', ll: p.discoveries['ferrari-458-italia'].first.ll });
  assert.strictEqual(P.registerShot(p, same).type, 'dup'); // même voiture, autre angle
  const other = P.registerShot(p, shot(3, '458', { ll: [48.85, 2.35] }));
  assert.strictEqual(other.type, 'repeat'); assert.strictEqual(other.xp, 2);
  assert.strictEqual(p.discoveries['ferrari-458-italia'].count, 2);
  assert.strictEqual(P.registerShot(p, shot(4, 'F40', { car: { brand: 'Ferrari', model: 'F40', confidence: 0.3 } })).type, 'uncertain');
  assert.ok(!p.discoveries['ferrari-f40']);
  const o = P.registerShot(p, { id: 5, car: { brand: 'Volkswagen', model: 'Up!', confidence: 0.8, label: 'Volkswagen Up!' }, pano: 'X' });
  assert.strictEqual(o.type, 'other'); assert.strictEqual(o.xp, 5);
});
t('récompenses de partie et duel une seule fois', () => {
  const p = P.newProfile();
  const g = P.rewardGame(p, 'abc', { cityKey: 'monaco', cityName: 'Monaco' });
  assert.strictEqual(g.xp, 35); assert.ok(g.newCity);
  assert.strictEqual(P.rewardGame(p, 'abc', { cityKey: 'monaco' }), null);
  assert.strictEqual(P.rewardGame(p, 'def', { cityKey: 'monaco' }).xp, 20);
  assert.strictEqual(P.rewardDuel(p, 'X1', true).xp, 65);
  assert.strictEqual(P.rewardDuel(p, 'X1', true), null);
  assert.strictEqual(p.stats.duelWins, 1);
});
t('migration, export et import', () => {
  const old = { xp: 120, discoveries: { 'ferrari-f40': { count: 1 } } };
  const p = P.migrate(old);
  assert.strictEqual(p.v, 1); assert.deepStrictEqual(p.favorites, []); assert.strictEqual(p.xp, 120);
  assert.ok(p.discoveries['ferrari-f40']);
  const back = P.importProfile(P.exportProfile(p));
  assert.strictEqual(back.xp, 120);
  assert.throws(() => P.importProfile('{"a":1}'));
  assert.throws(() => P.importProfile('pas du json'));
  assert.strictEqual(P.migrate(null).xp, 0);
});
t('trophées', () => {
  const p = P.newProfile();
  assert.deepStrictEqual(P.checkTrophies(p), []);
  p.stats.shots = 1;
  P.registerShot(p, shot(10, 'F40'));
  const got = P.checkTrophies(p).map((x) => x.trophy.id).sort();
  assert.deepStrictEqual(got, ['first-find', 'first-flash', 'legend', 'millionaire'].filter((id) => id !== 'millionaire'));
  assert.deepStrictEqual(P.checkTrophies(p), []); // une seule fois
  P.registerShot(p, { id: 11, car: { brand: 'Ferrari', model: 'Enzo', confidence: 0.9, value: 4000000 }, pano: 'E', ll: [1, 1] });
  assert.ok(P.checkTrophies(p).some((x) => x.trophy.id === 'millionaire'));
  for (let i = 0; i < 10; i++) P.rewardDuel(p, 'd' + i, true, 'Frérot');
  const ids = P.checkTrophies(p).map((x) => x.trophy.id);
  for (const id of ['duel-1', 'duel-win', 'duel-wins-10', 'invincible', 'rival']) assert.ok(ids.includes(id), id);
  P.rewardDuel(p, 'perdu', false, 'Frérot');
  assert.strictEqual(p.stats.duelStreak, 0); assert.strictEqual(p.stats.bestStreak, 10);
  assert.ok(P.trophyState(p).every((t) => t.current <= t.goal));
  const ids2 = new Set(); for (const t of P.TROPHIES) { assert.ok(!ids2.has(t.id)); ids2.add(t.id); assert.ok(P.TIER[t.tier]); }
});
t('jury IA : validation et records', () => {
  const J = require('../jury.js');
  const r = J.normalize({ vehicule_eligible: true, cadrage: 30, angle: '18', visibilite: 19.6, composition: -3, interet: 7, commentaire: '  Beau   trois-quarts ', ameliorations: 'x' }, 'L');
  assert.deepStrictEqual(r.parts, { cadrage: 25, angle: 18, visibilite: 20, composition: 0, interet: 18 });
  assert.strictEqual(r.raritySource, 'cardex'); assert.strictEqual(r.total, 81); assert.strictEqual(r.photo100, 79);
  assert.strictEqual(r.comment, 'Beau trois-quarts');
  const ia = J.normalize({ cadrage: 10, angle: 10, visibilite: 10, composition: 10, interet: 9 }, null);
  assert.strictEqual(ia.raritySource, 'ia'); assert.strictEqual(ia.total, 49);
  const rej = J.normalize({ vehicule_eligible: false, raison_rejet: 'pas de voiture', cadrage: 3, angle: 2, visibilite: 0, composition: 4, interet: 20 }, 'M');
  assert.strictEqual(rej.parts.interet, 0); assert.ok(!rej.eligible);
  assert.throws(() => J.normalize({ angle: 3 }));
  assert.throws(() => J.normalize(null));
  const p = P.newProfile();
  P.registerShot(p, shot(20, 'F40'));
  const a = P.recordScore(p, 20, { total: 92, parts: { cadrage: 25 } }, 'ferrari-f40');
  assert.strictEqual(a.xp, 25); assert.strictEqual(a.record, false); assert.strictEqual(a.modelBest, null);
  assert.strictEqual(P.recordScore(p, 20, { total: 99, parts: {} }, 'ferrari-f40'), null); // une seule note par photo
  const b = P.recordScore(p, 21, { total: 95, parts: {} }, 'ferrari-f40');
  assert.ok(b.record); assert.strictEqual(b.modelBest, 92);
  assert.strictEqual(p.discoveries['ferrari-f40'].bestScore, 95);
  const ids = P.checkTrophies(p).map((x) => x.trophy.id);
  assert.ok(ids.includes('jury-1') && ids.includes('good-angle') && !ids.includes('eye'));
});
t('catalogue cohérent', () => {
  const C = require('../cars.js');
  const ids = new Set();
  for (const c of C.CARS) {
    assert.ok(!ids.has(c.id), 'id en double ' + c.id); ids.add(c.id);
    assert.ok(C.BRANDS[c.brand], 'marque ' + c.brand);
    assert.ok(C.CATEGORIES[c.cat], 'catégorie ' + c.cat);
    assert.ok(P.CONFIG.rarity[c.rarity], 'rareté ' + c.rarity);
  }
  console.log('   ', C.CARS.length, 'modèles,', Object.keys(C.BRANDS).length, 'marques');
});
t('modèles ajoutés par l\'IA', () => {
  const C = require('../cars.js');
  const n0 = C.CARS.length;
  const p = P.newProfile();
  const car = (id, brand, model, extra) => ({ id, car: { brand, model, confidence: 0.85, label: `${brand} ${model}`, ...extra }, pano: 'Z' + id, ll: [10 + id, 10] });
  // modèle hors catalogue avec rareté proposée : nouvelle fiche
  const a = P.registerShot(p, car(1, 'Peugeot', 'RCZ', { rarity: 'U', cat: 'sport', country: 'fr', years: '2010-2015' }));
  assert.strictEqual(a.type, 'new'); assert.ok(a.ai); assert.strictEqual(a.car.rarity, 'U'); assert.strictEqual(a.xp, 25);
  assert.strictEqual(a.car.brandName, 'Peugeot'); assert.strictEqual(a.car.country, 'fr');
  assert.strictEqual(C.CARS.length, n0 + 1);
  assert.ok(p.custom['ai-peugeotrcz']);
  // la même voiture ailleurs : nouvel exemplaire, pas une deuxième fiche
  const b = P.registerShot(p, car(2, 'Peugeot', 'RCZ', { rarity: 'R' }));
  assert.strictEqual(b.type, 'repeat'); assert.strictEqual(C.CARS.length, n0 + 1);
  // marque inconnue : créée, avec son pays
  const c = P.registerShot(p, car(3, 'Hongqi', 'H9', { rarity: 'K', cat: 'luxe', country: 'cn' }));
  assert.strictEqual(c.type, 'new'); assert.strictEqual(c.car.brandName, 'Hongqi'); assert.strictEqual(c.car.country, 'cn');
  // Mythique proposé sans certitude : ramené à Épique
  const d = P.registerShot(p, car(4, 'Ferrari', 'Monza SP2', { rarity: 'M', confidence: 0.7, cat: 'hyper' }));
  assert.strictEqual(d.car.rarity, 'E');
  // rareté invalide ou absente : reste dans « autres voitures »
  assert.strictEqual(P.registerShot(p, car(5, 'Renault', 'Espace', { rarity: 'Z' })).type, 'other');
  assert.strictEqual(P.registerShot(p, car(6, 'Renault', 'Laguna', {})).type, 'other');
  // rechargement du profil : les fiches IA reviennent dans le catalogue, une seule fois
  const q = P.migrate(JSON.parse(JSON.stringify(p)));
  P.adoptCustom(q); P.adoptCustom(q);
  assert.strictEqual(C.CARS.filter((x) => x.ai).length, 3);
  assert.strictEqual(P.matchCar({ brand: 'Peugeot', model: 'RCZ' }).car.id, 'ai-peugeotrcz');
  // un modèle du catalogue n'est jamais doublé par l'IA
  assert.strictEqual(P.registerShot(p, car(7, 'Ferrari', 'F40', { rarity: 'C' })).car.rarity, 'L');
});

// Générations : code Gemini, puis années
t('générations (code Gemini, puis années)', () => {
  const C = require('../cars.js');
  const c3 = C.CARS.find((c) => c.id === 'citroen-c3');
  assert.strictEqual(P.genOf(c3, { generation: 'II', years: '' }), 'II');
  assert.strictEqual(P.genOf(c3, { generation: '', years: '2017-2020' }), 'III');
  assert.strictEqual(P.genOf(c3, { generation: '', years: '2005' }), 'I');
  assert.strictEqual(P.genOf(c3, { label: 'Citroën C3 (2010–2016)' }), 'II');
  const golf = C.CARS.find((c) => c.id === 'vw-golf');
  assert.strictEqual(P.genOf(golf, { generation: 'Mk7.5', years: '' }), 'Mk7');
  assert.strictEqual(P.genOf(golf, { generation: 'Golf IV', years: '1998-2003' }), 'Mk4');
  const m3 = C.CARS.find((c) => c.id === 'bmw-m3');
  assert.strictEqual(P.genOf(m3, { generation: 'E92', years: '' }), 'E90/E92');
  assert.strictEqual(P.genOf(C.CARS.find((c) => c.id === 'ferrari-f40'), { years: '1990' }), '');
  const p = P.newProfile();
  const ev = P.registerShot(p, { id: 'g1', car: { status: 'ok', src: 'gemini', brand: 'Citroën', model: 'C3', generation: '', years: '2017-2021', confidence: 0.9, label: 'Citroën C3 (2017–2021)' }, pano: 'x', ll: { lat: 1, lng: 2 }, city: 'Paris', t: 1 });
  assert.strictEqual(ev.type, 'new');
  assert.strictEqual(ev.gen, 'III');
  assert.strictEqual(p.discoveries['citroen-c3'].history[0].gen, 'III');
});
t('fusion PC + mobile', () => {
  const a = P.newProfile(100), b = P.newProfile(50);
  P.registerShot(a, shot(1, 'F40'));
  a.stats.games = 4; a.favorites.push('ferrari-f40'); a.trophies.x = 300;
  P.registerShot(b, { ...shot(2, 'F40'), pano: 'autre', ll: { lat: 10, lng: 10 } });
  P.registerShot(b, shot(3, 'Enzo'));
  b.stats.games = 2; b.trophies.x = 200; b.xp += 500;
  const { profile: m, added } = P.mergeProfiles(a, b);
  assert.strictEqual(m.created, 50);
  assert.strictEqual(m.xp, b.xp);
  assert.deepStrictEqual(added, ['ferrari-enzo']);
  assert.strictEqual(m.discoveries['ferrari-f40'].count, 2);
  assert.strictEqual(m.stats.games, 4);
  assert.strictEqual(m.trophies.x, 200);
  assert.deepStrictEqual(m.favorites, ['ferrari-f40']);
  const again = P.mergeProfiles(m, b).profile;
  assert.strictEqual(again.discoveries['ferrari-f40'].count, 2);
  assert.strictEqual(again.xp, m.xp);
  assert.strictEqual(a.discoveries['ferrari-enzo'], undefined);
});
t('catalogue fixe et trophées IA par modèle unique', () => {
  const p = P.newProfile();
  const official = P.progress(p);
  const levels = [5, 15, 30, 50, 100];
  const aiAwards = () => P.checkTrophies(p).filter(e => e.trophy.id.startsWith('ai-'));
  for (let i = 1; i <= 100; i++) {
    const car = { brand: 'Peugeot', model: 'Test' + i, confidence: 1, rarity: 'U', cat: 'sport' };
    P.registerShot(p, { id: 'ai' + i, car, pano: 'test' + i });
    assert.deepStrictEqual(aiAwards().map(e => e.trophy.goal), levels.includes(i) ? [i] : []);
    P.registerShot(p, { id: 'bis' + i, car, pano: 'autre' + i });
    assert.strictEqual(aiAwards().length, 0);
  }
  assert.deepStrictEqual(P.progress(p), official);
  assert.strictEqual(P.progress(p, c => c.ai).found, 100);
  const restored = P.migrate(JSON.parse(JSON.stringify(p)));
  assert.strictEqual(P.checkTrophies(restored).length, 0);
  assert.strictEqual(restored.xp, p.xp);
});
t('favoris : retrait durable après plusieurs synchronisations et réajout volontaire', () => {
  const id = 'lamborghini-aventador-svj';
  const cloud = P.newProfile();
  delete cloud.favoriteChanges;
  cloud.favorites = [id, 'ferrari-f40'];
  const local = P.migrate(cloud);
  assert.strictEqual(P.toggleFavorite(local, id, 100), false);
  const merge = (a, b) => P.mergeProfiles(a, b).profile;
  const saved = P.importProfile(P.exportProfile(merge(local, cloud)));
  for (const p of [merge(saved, cloud), merge(cloud, saved)]) {
    assert.deepStrictEqual(p.favorites, ['ferrari-f40']);
  }
  const mobile = merge(cloud, saved);
  assert.strictEqual(P.toggleFavorite(mobile, id, 100), true);
  assert.ok(merge(saved, mobile).favorites.includes(id));
  assert.ok(merge(mobile, saved).favorites.includes(id));
});

t('favoris : actions concurrentes et retrait prioritaire à date égale', () => {
  const a = P.newProfile(), b = P.newProfile();
  P.toggleFavorite(a, 'a', 10);
  P.toggleFavorite(b, 'a', 5);
  P.toggleFavorite(b, 'a', 10);
  P.toggleFavorite(a, 'b', 11);
  P.toggleFavorite(b, 'c', 12);
  for (const [x, y] of [[a, b], [b, a]]) {
    assert.deepStrictEqual(P.mergeProfiles(x, y).profile.favorites.sort(), ['b', 'c']);
  }
});
console.log(`${n} groupes de tests OK`);
