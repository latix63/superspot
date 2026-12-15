// node tests/monuments.test.js — SuperSpot Monuments : géométrie, indices, manches, données, traductions
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const MON = require('../monuments/core.js');
const MONUMENTS = require('../monuments/data.js');

// ---- géométrie ----
const paris = { lat: 48.8566, lng: 2.3522 }, london = { lat: 51.5074, lng: -0.1278 };
assert.ok(Math.abs(MON.distance(paris, london) - 343500) < 2000, 'Paris–Londres ≈ 343 km');
assert.ok(Math.abs(MON.bearing({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })) < 1e-9, 'plein nord');
assert.ok(Math.abs(MON.bearing({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) - 90) < 1e-9, 'plein est');
const far = MON.destination(paris, 135, 1500);
assert.ok(Math.abs(MON.distance(paris, far) - 1500) < 1, 'destination à 1,5 km');
assert.ok(Math.abs(MON.bearing(paris, far) - 135) < 0.1, 'dans la bonne direction');
assert.equal(MON.angleGap(350, 10), 20);
assert.equal(MON.angleGap(10, 190), 180);

// ---- photo ----
const eiffel = MONUMENTS.find((m) => m.id === 'eiffel');
const from = MON.destination(eiffel, 300, 500); // à 500 m au nord-ouest
const toward = MON.bearing(from, eiffel);
assert.equal(MON.checkPhoto({ ...from, heading: toward, pitch: 10, fov: 60 }, eiffel).ok, true, 'monument au centre du cadre');
assert.equal(MON.checkPhoto({ ...from, heading: toward + 180, pitch: 10, fov: 60 }, eiffel).reason, 'aim', 'dos au monument');
assert.equal(MON.checkPhoto({ ...from, heading: toward, pitch: -80, fov: 60 }, eiffel).reason, 'pitch', 'photo du sol');
assert.equal(MON.checkPhoto({ ...from, heading: toward, pitch: 85, fov: 30 }, eiffel).reason, 'pitch', 'photo du ciel');
const tooFar = MON.destination(eiffel, 300, eiffel.r + 200);
assert.equal(MON.checkPhoto({ ...tooFar, heading: MON.bearing(tooFar, eiffel), pitch: 5, fov: 60 }, eiffel).reason, 'far');
// bord du cadre : accepté tant que le monument (sa largeur comprise) touche le champ
assert.equal(MON.checkPhoto({ ...from, heading: toward + 33, pitch: 10, fov: 60 }, eiffel).ok, true, 'monument au bord du cadre');
assert.equal(MON.checkPhoto({ ...from, heading: toward + 60, pitch: 10, fov: 60 }, eiffel).ok, false, 'hors du cadre');
assert.ok(Math.abs(MON.zoomToFov(1) - 90) < 1e-9, 'zoom 1 = 90°');

// ---- indices : chrono commun, et demande = pour les deux ----
assert.equal(MON.hintsUnlocked(0), 1, 'premier indice tout de suite');
assert.equal(MON.hintsUnlocked(61000), 2);
assert.equal(MON.hintsUnlocked(10000, 2), 3, 'indices demandés en avance');
assert.equal(MON.hintsUnlocked(9e9, 0), MON.HINTS.length);
assert.equal(MON.nextHintIn(0), 60000);
assert.equal(MON.nextHintIn(9e9), null);
assert.ok(MON.soloPoints(0) === 5000 && MON.soloPoints(60000) > MON.soloPoints(120000));
assert.equal(MON.soloPoints(0, 2), 4500);

// ---- départ ----
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (const m of MONUMENTS) for (const diff of ['easy', 'normal', 'hard']) {
  const p = MON.spawnCandidate(m, diff, rnd);
  assert.ok(MON.spawnOk(p, m), `${m.id} : départ hors de portée photo`);
  assert.ok(MON.distance(p, m) < m.r + 4500, `${m.id} : départ pas trop loin`);
}

// ---- manches ----
assert.equal(MON.roundWinner(null, null), null);
assert.equal(MON.roundWinner({ ms: 5 }, null), 'host');
assert.equal(MON.roundWinner(null, { ms: 5 }), 'guest');
assert.equal(MON.roundWinner({ ms: 9 }, { ms: 5 }), 'guest', 'messages croisés : le plus rapide gagne chez les deux');
assert.equal(MON.roundWinner({ ms: 5 }, { ms: 5 }), 'host');
assert.deepEqual(MON.scores([{ host: { ms: 1 } }, { guest: { ms: 2 } }, { host: { ms: 3 }, guest: { ms: 1 } }, {}]), { host: 1, guest: 2 });
const draw = MON.drawMonuments(MONUMENTS, 5, ['eiffel'], rnd);
assert.equal(new Set(draw).size, 5);
assert.ok(!draw.includes('eiffel'), 'évite les monuments joués récemment');
const z = MON.zoneCircle(eiffel, rnd);
assert.ok(MON.distance(z.center, eiffel) < z.radius, 'le cercle contient le monument');

// ---- données ----
const ids = new Set();
for (const m of MONUMENTS) {
  assert.ok(/^[a-z0-9-]+$/.test(m.id) && !ids.has(m.id), `id ${m.id}`);
  ids.add(m.id);
  assert.ok(Math.abs(m.lat) <= 90 && Math.abs(m.lng) <= 180 && m.r > 0 && m.w > 0 && m.h > 0, `${m.id} : coordonnées`);
  assert.ok(/^[a-z]{2}$/.test(m.cc), `${m.id} : pays`);
  for (const l of ['fr', 'en']) {
    for (const k of ['name', 'city', 'story']) assert.ok(m[k][l], `${m.id} : ${k}.${l}`);
    assert.equal(m.hints[l].length, 3, `${m.id} : 3 indices en ${l}`);
  }
}
assert.ok(MONUMENTS.length >= 25);

// ---- traductions : chaque texte français du jeu a sa traduction dans les 5 langues ----
const dicts = {};
for (const l of ['en', 'es', 'de', 'ru', 'zh']) {
  let d = {};
  new Function('I18N_SET', fs.readFileSync(path.join(__dirname, '..', 'monuments', 'i18n', `${l}.js`), 'utf8'))((o) => { d = o; });
  dicts[l] = d;
}
const keys = Object.keys(dicts.en);
for (const l of Object.keys(dicts)) assert.deepEqual(Object.keys(dicts[l]).sort(), keys.slice().sort(), `mêmes phrases en ${l}`);
const game = fs.readFileSync(path.join(__dirname, '..', 'monuments', 'game.js'), 'utf8');
const used = new Set();
for (const re of [/\btr\('((?:[^'\\]|\\.)*)'\)/g, /\btoast\('((?:[^'\\]|\\.)*)'/g, /textContent = '((?:[^'\\]|\\.)*)'/g, /\btr\(S\.duel \? '((?:[^'\\]|\\.)*)' : '((?:[^'\\]|\\.)*)'\)/g, /\? '((?:[^'\\]|\\.)*)'\s*:\s*'((?:[^'\\]|\\.)*)'/g]) {
  for (const m of game.matchAll(re)) for (const s of m.slice(1)) if (s && /\p{L}/u.test(s) && !/^[a-z -]+$/.test(s)) used.add(s.replace(/\\'/g, "'"));
}
assert.ok(used.size > 40, `textes trouvés dans game.js : ${used.size}`);
for (const s of used) assert.ok(s in dicts.en, `traduction manquante : « ${s} »`);
const html = fs.readFileSync(path.join(__dirname, '..', 'monuments.html'), 'utf8');
for (const s of ['Jouer en solo', 'Créer une salle', 'Lancer la partie', 'Monuments photographiés']) {
  assert.ok(html.includes(s) && s in dicts.en, s);
}
console.log(`monuments : ${MONUMENTS.length} monuments, ${used.size} textes traduits, tests OK`);
