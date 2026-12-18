// =====================================================================
//  SUPERSPOT — Progression permanente : CarDex, raretés, XP, niveaux
//  Logique pure (sans DOM) : testable avec Node (tests/progress.test.js).
//  Tous les réglages d'équilibrage sont dans CONFIG.
// =====================================================================
(function (root) {
  const CARDEX = root.CARDEX || (typeof require !== 'undefined' ? require('./cars.js') : null);

  const CONFIG = {
    version: 1,
    rarity: {
      C: { name: 'Commune', color: '#9aa0a6', xp: 5, order: 0 },
      K: { name: 'Courante', color: '#c8d3e0', xp: 15, order: 1 },
      U: { name: 'Peu commune', color: '#3ecf6e', xp: 25, order: 2 },
      R: { name: 'Rare', color: '#2f8cff', xp: 75, order: 3 },
      E: { name: 'Épique', color: '#a64dff', xp: 150, order: 4 },
      L: { name: 'Légendaire', color: '#ffc21a', xp: 500, order: 5 },
      M: { name: 'Mythique', color: '#ff2a3d', xp: 1500, order: 6 },
    },
    xp: {
      gameDone: 20,        // partie terminée (résultats atteints), une fois par partie
      newCity: 15,         // première partie terminée dans une destination
      duelPlayed: 15,      // duel terminé (3 manches)
      duelWin: 50,         // duel gagné
      repeatSighting: 2,   // modèle déjà découvert, mais nouvel exemplaire (autre rue)
      offCatalog: 5,       // voiture reconnue hors catalogue, première fois
      photo80: 10,         // photo notée 80/100 ou plus par le jury IA
      photo90: 25,         // photo notée 90/100 ou plus
      bingoCell: 5,        // case de Car Bingo validée
      bingoWin: 40,        // objectif de la grille atteint
      bingoFull: 100,      // grille complète
    },
    aiMinConfidence: 0.6,     // rareté proposée par l'IA pour un modèle hors catalogue
    aiMinConfidenceTop: 0.8,  // en dessous, une rareté Légendaire ou Mythique proposée devient Épique
    minConfidence: 0.5,    // en dessous, l'identification est jugée incertaine : pas de découverte
    dupMeters: 30,         // même modèle à moins de 30 m d'une découverte précédente = même voiture
    maxLevel: 100,
    // XP totale pour atteindre le niveau L : 40 × (L−1)^1.6 (rapide au début, plus long ensuite)
    levelXp: (L) => Math.round(40 * Math.pow(Math.max(0, L - 1), 1.6)),
    titles: [
      [1, 'Spotter débutant'], [5, 'Chasseur de supercars'], [10, 'Photographe amateur'],
      [15, 'Photographe professionnel'], [25, 'Spotter expert'], [40, 'Chasseur d\'hypercars'],
      [50, 'Légende du carspotting'], [75, 'Maître du carspotting'], [100, 'SuperSpot Legend'],
    ],
    caps: { rewarded: 800, history: 20, sightings: 40, others: 300 },
  };

  // ---------- Niveaux ----------
  function levelFor(xp) {
    let L = 1;
    while (L < CONFIG.maxLevel && xp >= CONFIG.levelXp(L + 1)) L++;
    return L;
  }
  function titleFor(level) {
    let t = CONFIG.titles[0][1];
    for (const [l, name] of CONFIG.titles) if (level >= l) t = name;
    return t;
  }
  function levelInfo(xp) {
    const level = levelFor(xp);
    const from = CONFIG.levelXp(level);
    const to = level >= CONFIG.maxLevel ? from : CONFIG.levelXp(level + 1);
    return { level, title: titleFor(level), xp, from, to, pct: to > from ? (xp - from) / (to - from) : 1 };
  }

  // ---------- Normalisation : texte Gemini → modèle du catalogue ----------
  const words = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  // toutes les suites de mots consécutifs, collées : « 911 GT3 RS » → 911, gt3, rs, 911gt3, gt3rs, 911gt3rs
  function grams(t) {
    const w = words(t), out = new Set();
    for (let i = 0; i < w.length; i++) for (let j = i + 1; j <= Math.min(w.length, i + 4); j++) out.add(w.slice(i, j).join(''));
    return out;
  }
  function parseYears(y) {
    const m = String(y || '').match(/(\d{4})\s*(?:[-–à]\s*(\d{4})?)?/);
    if (!m) return null;
    const a = +m[1];
    const open = /[-–]\s*$/.test(String(y).trim()) || /[-–]\s*(aujourd|present|now)/i.test(String(y));
    return [a, m[2] ? +m[2] : open ? 9999 : a];
  }
  function brandKey(brand) {
    if (!CARDEX) return null;
    const k = CARDEX.key(brand);
    if (CARDEX.brandIndex[k]) return CARDEX.brandIndex[k];
    // « Mercedes-AMG GmbH », « Ferrari S.p.A. » : on cherche une marque connue au début
    const hit = Object.keys(CARDEX.brandIndex).filter((a) => a.length >= 3 && k.startsWith(a)).sort((a, b) => b.length - a.length)[0];
    return hit ? CARDEX.brandIndex[hit] : null;
  }
  // Renvoie { car } (modèle du catalogue), { brand } (marque connue, modèle hors catalogue) ou null
  function matchCar({ brand, model, generation, years }) {
    if (!CARDEX || !model) return null;
    const b = brandKey(brand) || brandKey(model);
    const g = grams(`${model} ${generation || ''}`);
    const gen = grams(generation); // un code de génération exact (964, R34, A80…) est plus précis que le nom du modèle
    const yr = parseYears(years);
    let best = null, bestLen = 0, tie = false;
    for (const c of CARDEX.CARS) {
      if (b && c.brand !== b) continue;
      if (!b) continue; // sans marque reconnue, trop risqué
      const cy = parseYears(c.years);
      if (yr && cy && (yr[1] < cy[0] - 1 || yr[0] > cy[1] + 1)) continue; // années incompatibles
      for (const k of c.keys) {
        if (!g.has(k)) continue;
        const score = k.length + (gen.has(k) ? 100 : 0);
        if (score > bestLen) { best = c; bestLen = score; tie = false; }
        else if (score === bestLen && best !== c) tie = true;
      }
    }
    if (best && tie && yr) {
      // égalité : le modèle dont la génération commence le plus près des années données par Gemini, s'il se démarque
      const cands = CARDEX.CARS.filter((c) => c.brand === b && c.keys.some((k) => g.has(k) && k.length + (gen.has(k) ? 100 : 0) === bestLen));
      const dist = (c) => { const cy = parseYears(c.years); return cy ? Math.abs(cy[0] - yr[0]) : 99; };
      cands.sort((x, y) => dist(x) - dist(y));
      if (cands.length && (cands.length === 1 || dist(cands[1]) - dist(cands[0]) >= 3)) return { car: cands[0] };
    }
    if (best && !tie) return { car: best };
    return b ? { brand: b } : null;
  }

  // Génération d'un modèle du catalogue (car.gens) d'après le code ou les années renvoyés par Gemini ; '' si inconnue
  function genOf(car, { generation, years, label } = {}) {
    if (!car || !car.gens || !car.gens.length) return '';
    const toks = new Set(words(generation));
    const flat = words(generation).join('');
    for (const g of car.gens) {
      if (/gén/.test(g.code)) continue;
      const parts = g.code.split('/').map((x) => words(x).join('')).filter(Boolean);
      if (parts.some((k) => toks.has(k) || k === flat)) return g.code;
    }
    const yr = parseYears(years) || parseYears((String(label || '').match(/\((\d{4}[^)]*)\)/) || [])[1]);
    if (!yr) return '';
    const span = (g) => parseYears(g.years);
    const inside = car.gens.filter((g) => { const s = span(g); return s && yr[0] >= s[0] && yr[0] <= s[1]; });
    const pool = inside.length ? inside : car.gens.filter((g) => { const s = span(g); return s && yr[0] >= s[0] - 1 && yr[0] <= s[1] + 1; });
    pool.sort((a, b) => Math.abs(span(a)[0] - yr[0]) - Math.abs(span(b)[0] - yr[0]));
    return pool.length ? pool[0].code : '';
  }

  // ---------- Profil ----------
  function newProfile(now = Date.now()) {
    return {
      v: CONFIG.version, created: now, xp: 0,
      discoveries: {},   // id du catalogue → fiche de découverte
      others: {},        // voitures reconnues hors catalogue, sans rareté
      custom: {},        // modèles ajoutés au CarDex par l'IA (id → définition), propres à ce joueur
      favorites: [],
      favoriteChanges: {}, // dernière action par modèle, retraits compris
      cities: {},        // destinations où une partie a été terminée
      stats: { games: 0, kept: 0, duels: 0, duelWins: 0, shots: 0, worldGames: 0, nightGames: 0, duelStreak: 0, bestStreak: 0, judged: 0, bestScore: 0, scores90: 0, perfectFrames: 0, missions: 0, bingoGames: 0, bingos: 0, bingoFull: 0, bingoCells: 0, wantedGames: 0, wantedFound: 0, wantedExpert: 0, contracts: 0 },
      opponents: {},     // pseudo de l'adversaire → nombre de duels
      trophies: {},      // id du trophée → date de déblocage
      missions: {},      // missions du jour et de la semaine (voir modes.js)
      collections: {},   // collections thématiques terminées (id → date)
      contracts: {},     // contrats acceptés et livrés de la période en cours (voir modes.js)
      daily: {},         // défi du jour : { days: { 'AAAA-MM-JJ': { score, started, at } }, best, streak, bestStreak, last }
      rewarded: [],      // clés déjà récompensées (photos, parties, duels) : pas de double XP après F5
    };
  }
  function toggleFavorite(p, id, now = Date.now()) {
    const active = !p.favorites.includes(id);
    // Deux clics dans la même milliseconde restent ordonnés.
    const at = Math.max(now, (p.favoriteChanges[id]?.at || 0) + 1);
    p.favoriteChanges[id] = { at, active };
    if (active) p.favorites.push(id);
    else p.favorites = p.favorites.filter(item => item !== id);
    return active;
  }

  function mergeFavorites(out, other) {
    // Les anciens profils ne connaissent que les ajouts sans date.
    const favorites = new Set([...out.favorites, ...(other?.favorites || [])]);
    const changes = new Map();
    for (const source of [out.favoriteChanges, other?.favoriteChanges]) {
      for (const [id, change] of Object.entries(source || {})) {
        if (!Number.isSafeInteger(change?.at) || change.at < 0 || typeof change.active !== 'boolean') continue;
        const prev = changes.get(id);
        // En cas d'égalité entre appareils, le retrait prime dans les deux sens.
        if (!prev || change.at > prev.at || (change.at === prev.at && !change.active)) changes.set(id, change);
      }
    }
    for (const [id, change] of changes) {
      if (change.active) favorites.add(id);
      else favorites.delete(id);
    }
    out.favoriteChanges = Object.fromEntries(changes);
    out.favorites = [...favorites];
  }

  // Migration des anciennes sauvegardes : chaque version ajoute ce qui manque, sans rien perdre
  function migrate(p) {
    if (!p || typeof p !== 'object') return newProfile();
    const base = newProfile(p.created || Date.now());
    const out = { ...base, ...p };
    for (const k of ['discoveries', 'others', 'custom', 'cities', 'opponents', 'trophies', 'missions', 'collections', 'daily', 'contracts']) if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = {};
    for (const k of ['favorites', 'rewarded']) if (!Array.isArray(out[k])) out[k] = [];
    mergeFavorites(out);
    out.stats = { ...base.stats, ...(p.stats || {}) };
    out.xp = Math.max(0, Math.round(+out.xp || 0));
    out.v = CONFIG.version;
    return out;
  }
  const wasRewarded = (p, key) => p.rewarded.includes(key);
  function markRewarded(p, key) {
    p.rewarded.push(key);
    if (p.rewarded.length > CONFIG.caps.rewarded) p.rewarded.splice(0, p.rewarded.length - CONFIG.caps.rewarded);
  }
  function addXp(p, n) {
    const before = levelFor(p.xp);
    p.xp += Math.max(0, Math.round(n));
    return { gained: n, levelUp: levelFor(p.xp) > before ? levelFor(p.xp) : 0 };
  }
  function meters(a, b) {
    if (!a || !b) return Infinity;
    const R = 6371000, r = Math.PI / 180;
    const dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function sameCar(entry, sh) {
    return (entry.sightings || []).some((x) => (sh.pano && x.pano === sh.pano) || meters(x.ll, sh.ll) < CONFIG.dupMeters);
  }

  // Les modèles ajoutés par l'IA rejoignent le catalogue en mémoire (à refaire à chaque chargement du profil)
  function adoptCustom(p) {
    if (!CARDEX || !CARDEX.addCar || !p || !p.custom) return;
    for (const d of Object.values(p.custom)) if (d && d.id && CONFIG.rarity[d.rarity] && d.brand && d.model) CARDEX.addCar(d);
  }
  // Voiture hors catalogue avec une rareté estimée par l'IA → nouvelle fiche du CarDex
  function customFrom(c, ok) {
    let r = String(c.rarity || '').toUpperCase();
    if (!CONFIG.rarity[r] || !c.brand || !c.model || (+c.confidence || 0) < CONFIG.aiMinConfidence) return null;
    // garde-fou : Légendaire et Mythique seulement si l'IA est très sûre du modèle
    if ((r === 'L' || r === 'M') && (+c.confidence || 0) < CONFIG.aiMinConfidenceTop) r = 'E';
    const bk = brandKey(c.brand) || CARDEX.key(c.brand);
    if (!bk) return null;
    const known = CARDEX.BRANDS[bk];
    const country = String(c.country || '').toLowerCase();
    return {
      id: `ai-${ok}`.slice(0, 60), brand: bk, brandName: known ? known[0] : String(c.brand).trim().slice(0, 30),
      country: known ? known[1] : /^[a-z]{2}$/.test(country) ? country : '',
      model: String(c.model).trim().slice(0, 40), cat: CARDEX.CATEGORIES[c.cat] ? c.cat : 'daily', rarity: r,
      years: String(c.years || '').slice(0, 12), t: Date.now(),
    };
  }

  // Enregistre une photo gardée. info = { id, car: {brand, model, generation, years, confidence, value, label}, pano, ll, city, place, t }
  // Renvoie un événement : new | repeat | dup | other | other-repeat | uncertain | skip
  function registerShot(p, info) {
    const key = `shot:${info.id}`;
    if (wasRewarded(p, key)) return { type: 'skip' };
    const c = info.car || {};
    if ((+c.confidence || 0) < CONFIG.minConfidence) { markRewarded(p, key); return { type: 'uncertain', label: c.label }; }
    markRewarded(p, key);
    p.stats.kept++;
    const t = info.t || Date.now();
    const sight = { t, pano: info.pano || '', ll: info.ll || null, city: info.city || '', place: info.place || '' };
    if (info.addr) sight.addr = String(info.addr).slice(0, 120);
    adoptCustom(p);
    let m = matchCar(c);
    let added = null;
    if (!(m && m.car) && CARDEX && CARDEX.addCar) {
      // jamais vue et hors catalogue : l'IA lui a donné une rareté, elle entre dans le CarDex
      const def = customFrom(c, CARDEX.key(`${c.brand} ${c.model}`));
      if (def) {
        p.custom[def.id] = def;
        const car = CARDEX.addCar(def);
        delete p.others[CARDEX.key(`${c.brand} ${c.model}`)];
        m = { car };
        added = car;
      }
    }
    if (m && m.car) {
      const id = m.car.id;
      const gen = genOf(m.car, c);
      if (gen) sight.gen = gen;
      let d = p.discoveries[id];
      if (!d) {
        d = p.discoveries[id] = { first: { ...sight, label: c.label || m.car.name }, count: 1, bestValue: +c.value || 0, last: t, sightings: [sight], history: [sight] };
        const xp = CONFIG.rarity[m.car.rarity].xp;
        return { type: 'new', car: m.car, gen, ai: !!added, xp, ...addXp(p, xp) };
      }
      if (sameCar(d, sight)) return { type: 'dup', car: m.car, xp: 0 };
      d.count++;
      d.last = t;
      d.bestValue = Math.max(d.bestValue || 0, +c.value || 0);
      d.sightings.push(sight);
      d.history.push(sight);
      if (d.sightings.length > CONFIG.caps.sightings) d.sightings.shift();
      if (d.history.length > CONFIG.caps.history) d.history.shift();
      const xp = CONFIG.xp.repeatSighting;
      return { type: 'repeat', car: m.car, gen, xp, ...addXp(p, xp) };
    }
    // hors catalogue : gardé dans « Autres voitures repérées »
    const ok = CARDEX ? CARDEX.key(`${c.brand} ${c.model}`) : '';
    if (!ok) return { type: 'uncertain', label: c.label };
    const o = p.others[ok];
    if (o) {
      if (!(o.panos || []).includes(sight.pano)) { o.count++; (o.panos = o.panos || []).push(sight.pano); if (o.panos.length > 20) o.panos.shift(); }
      return { type: 'other-repeat', label: o.label, xp: 0 };
    }
    p.others[ok] = { label: c.label || `${c.brand} ${c.model}`, brand: m && m.brand ? m.brand : '', first: sight, count: 1, panos: [sight.pano], value: +c.value || 0 };
    const keys = Object.keys(p.others);
    if (keys.length > CONFIG.caps.others) delete p.others[keys[0]];
    const xp = CONFIG.xp.offCatalog;
    return { type: 'other', label: p.others[ok].label, xp, ...addXp(p, xp) };
  }

  // Fin de partie : XP de participation (une fois par partie) + nouvelle destination
  function rewardGame(p, gameKey, { cityKey, cityName, cityPlace, world = false, t = Date.now() } = {}) {
    const key = `game:${gameKey}`;
    if (wasRewarded(p, key)) return null;
    markRewarded(p, key);
    p.stats.games++;
    if (world) p.stats.worldGames++;
    if (new Date(t).getHours() < 5) p.stats.nightGames++;
    let xp = CONFIG.xp.gameDone, newCity = false;
    if (cityKey) {
      const c = p.cities[cityKey];
      if (!c) { p.cities[cityKey] = { name: cityName || '', place: cityPlace || '', first: t, games: 1 }; xp += CONFIG.xp.newCity; newCity = true; }
      else c.games++;
    }
    return { xp, newCity, ...addXp(p, xp) };
  }
  // Fin d'une partie de Car Bingo : XP par case, bonus de Bingo et de carton plein (une fois par partie)
  function rewardBingo(p, gameKey, { filled = 0, won = false, full = false } = {}) {
    const key = `bingo:${gameKey}`;
    if (wasRewarded(p, key)) return null;
    markRewarded(p, key);
    p.stats.bingoGames++;
    p.stats.bingoCells += filled;
    if (won) p.stats.bingos++;
    if (full) p.stats.bingoFull++;
    const xp = filled * CONFIG.xp.bingoCell + (won ? CONFIG.xp.bingoWin : 0) + (full ? CONFIG.xp.bingoFull : 0);
    return { xp, ...addXp(p, xp) };
  }
  // Fin d'une partie Wanted : XP si la cible a été trouvée (une fois par partie)
  function rewardWanted(p, gameKey, { found = false, diff = 'easy', xp: gain = 0 } = {}) {
    const key = `wanted:${gameKey}`;
    if (wasRewarded(p, key)) return null;
    markRewarded(p, key);
    p.stats.wantedGames++;
    if (found) p.stats.wantedFound++;
    if (found && diff === 'expert') p.stats.wantedExpert++;
    const xp = found ? Math.max(0, Math.round(+gain || 0)) : 0;
    return { xp, ...addXp(p, xp) };
  }
  function rewardDuel(p, duelKey, won, opponent) {
    const key = `duel:${duelKey}`;
    if (wasRewarded(p, key)) return null;
    markRewarded(p, key);
    p.stats.duels++;
    if (won) p.stats.duelWins++;
    p.stats.duelStreak = won ? p.stats.duelStreak + 1 : 0;
    p.stats.bestStreak = Math.max(p.stats.bestStreak, p.stats.duelStreak);
    const opp = String(opponent || '').trim().toLowerCase().slice(0, 16);
    if (opp) p.opponents[opp] = (p.opponents[opp] || 0) + 1;
    const xp = CONFIG.xp.duelPlayed + (won ? CONFIG.xp.duelWin : 0);
    return { xp, ...addXp(p, xp) };
  }

  // ---------- Progression du CarDex ----------
  function progress(p, filter = c => !c.ai) {
    const cars = CARDEX.CARS.filter(filter);
    const found = cars.filter((c) => p.discoveries[c.id]).length;
    return { found, total: cars.length, pct: cars.length ? found / cars.length : 0 };
  }

  // ---------- Jury IA ----------
  // Enregistre la note d'une photo gardée (une seule fois par photo). carId : modèle CarDex éventuel.
  function recordScore(p, shotId, jury, carId) {
    const key = `jury:${shotId}`;
    if (wasRewarded(p, key) || !jury) return null;
    markRewarded(p, key);
    const s = jury.total;
    const prevBest = p.stats.bestScore;
    p.stats.judged++;
    p.stats.bestScore = Math.max(p.stats.bestScore, s);
    if (s >= 90) p.stats.scores90++;
    if (jury.parts && jury.parts.cadrage >= 25) p.stats.perfectFrames++;
    let modelBest = null;
    const d = carId && p.discoveries[carId];
    if (d) { modelBest = d.bestScore || null; d.bestScore = Math.max(d.bestScore || 0, s); }
    const xp = s >= 90 ? CONFIG.xp.photo90 : s >= 80 ? CONFIG.xp.photo80 : 0;
    return { record: p.stats.judged > 1 && s > prevBest, modelBest, xp, ...addXp(p, xp) };
  }

  // ---------- Trophées ----------
  // value(p) donne la progression actuelle, goal l'objectif. Seulement des données réellement suivies par le jeu.
  const TIER = { bronze: { name: 'Bronze', color: '#cd7f32', xp: 25 }, argent: { name: 'Argent', color: '#c9d1d9', xp: 50 }, or: { name: 'Or', color: '#ffc21a', xp: 100 }, platine: { name: 'Platine', color: '#9fe8ff', xp: 250 } };
  const found = (p, f = () => true) => (CARDEX ? CARDEX.CARS.filter((c) => p.discoveries[c.id] && f(c)).length : 0);
  const inCity = (p, name) => Object.values(p.discoveries).filter((d) => (d.sightings || []).some((x) => x.city === name)).length;
  const maxValue = (p) => Math.max(0, ...Object.values(p.discoveries).map((d) => d.bestValue || 0), ...Object.values(p.others).map((o) => o.value || 0));
  const TROPHIES = [
    // Photographie
    { id: 'first-flash', cat: 'Photographie', name: 'Premier flash', desc: 'Prendre ton premier cliché.', tier: 'bronze', goal: 1, value: (p) => p.stats.shots },
    { id: 'shots-100', cat: 'Photographie', name: 'Mitrailleur', desc: 'Prendre 100 clichés.', tier: 'argent', goal: 100, value: (p) => p.stats.shots },
    { id: 'paparazzi', cat: 'Photographie', name: 'Paparazzi', desc: 'Prendre 1 000 clichés.', tier: 'or', goal: 1000, value: (p) => p.stats.shots },
    { id: 'jury-1', cat: 'Photographie', name: 'Devant le jury', desc: 'Faire noter une photo par le jury IA.', tier: 'bronze', goal: 1, value: (p) => p.stats.judged },
    { id: 'good-angle', cat: 'Photographie', name: 'Le bon angle', desc: 'Obtenir 25/25 en cadrage.', tier: 'argent', goal: 1, value: (p) => p.stats.perfectFrames },
    { id: 'perfectionist', cat: 'Photographie', name: 'Perfectionniste', desc: 'Obtenir 10 photos notées 90/100 ou plus.', tier: 'or', goal: 10, value: (p) => p.stats.scores90 },
    { id: 'eye', cat: 'Photographie', name: 'L\'œil du photographe', desc: 'Obtenir 100/100.', tier: 'platine', goal: 100, value: (p) => p.stats.bestScore },
    // Collection
    { id: 'first-find', cat: 'Collection', name: 'Première découverte', desc: 'Débloquer ton premier modèle du CarDex.', tier: 'bronze', goal: 1, value: (p) => found(p) },
    { id: 'finds-10', cat: 'Collection', name: 'Jeune collectionneur', desc: 'Découvrir 10 modèles.', tier: 'bronze', goal: 10, value: (p) => found(p) },
    { id: 'finds-50', cat: 'Collection', name: 'Collectionneur', desc: 'Découvrir 50 modèles.', tier: 'argent', goal: 50, value: (p) => found(p) },
    { id: 'finds-150', cat: 'Collection', name: 'Musée automobile', desc: 'Découvrir 150 modèles.', tier: 'platine', goal: 150, value: (p) => found(p) },
    { id: 'legend', cat: 'Collection', name: 'Pièce de légende', desc: 'Découvrir une voiture légendaire.', tier: 'argent', goal: 1, value: (p) => found(p, (c) => c.rarity === 'L') },
    { id: 'graal', cat: 'Collection', name: 'Le Saint Graal', desc: 'Découvrir une voiture mythique.', tier: 'or', goal: 1, value: (p) => found(p, (c) => c.rarity === 'M') },
    { id: 'hyper-10', cat: 'Collection', name: 'Hypercar Hunter', desc: 'Découvrir 10 hypercars différentes.', tier: 'or', goal: 10, value: (p) => found(p, (c) => c.cat === 'hyper') },
    { id: 'ferrari-10', cat: 'Collection', name: 'Ferrari Addict', desc: 'Découvrir 10 Ferrari différentes.', tier: 'argent', goal: 10, value: (p) => found(p, (c) => c.brand === 'ferrari') },
    { id: 'jdm-5', cat: 'Collection', name: 'JDM Spirit', desc: 'Découvrir 5 japonaises différentes.', tier: 'bronze', goal: 5, value: (p) => found(p, (c) => c.country === 'jp') },
    { id: 'muscle-5', cat: 'Collection', name: 'American Muscle', desc: 'Découvrir 5 américaines différentes.', tier: 'bronze', goal: 5, value: (p) => found(p, (c) => c.country === 'us') },
    // Exploration
    { id: 'cities-5', cat: 'Exploration', name: 'Touriste', desc: 'Terminer une partie dans 5 destinations.', tier: 'bronze', goal: 5, value: (p) => Object.keys(p.cities).length },
    { id: 'cities-20', cat: 'Exploration', name: 'Explorateur', desc: 'Terminer une partie dans 20 destinations.', tier: 'argent', goal: 20, value: (p) => Object.keys(p.cities).length },
    { id: 'cities-50', cat: 'Exploration', name: 'Globe-trotter', desc: 'Terminer une partie dans 50 destinations.', tier: 'or', goal: 50, value: (p) => Object.keys(p.cities).length },
    { id: 'world-1', cat: 'Exploration', name: 'Aventurier', desc: 'Terminer une partie Open World.', tier: 'bronze', goal: 1, value: (p) => p.stats.worldGames },
    { id: 'monaco-10', cat: 'Exploration', name: 'Monaco Lover', desc: 'Découvrir 10 modèles différents à Monaco.', tier: 'or', goal: 10, value: (p) => inCity(p, 'Monaco') },
    // Multijoueur
    { id: 'duel-1', cat: 'Multijoueur', name: 'Premier duel', desc: 'Terminer un duel.', tier: 'bronze', goal: 1, value: (p) => p.stats.duels },
    { id: 'duel-win', cat: 'Multijoueur', name: 'Champion', desc: 'Remporter ton premier duel.', tier: 'bronze', goal: 1, value: (p) => p.stats.duelWins },
    { id: 'duel-wins-10', cat: 'Multijoueur', name: 'Duelliste', desc: 'Remporter 10 duels.', tier: 'argent', goal: 10, value: (p) => p.stats.duelWins },
    { id: 'invincible', cat: 'Multijoueur', name: 'Invincible', desc: 'Gagner 10 duels d\'affilée.', tier: 'platine', goal: 10, value: (p) => p.stats.bestStreak },
    { id: 'rival', cat: 'Multijoueur', name: 'Rivalité', desc: 'Jouer 10 duels contre le même adversaire.', tier: 'argent', goal: 10, value: (p) => Math.max(0, ...Object.values(p.opponents)) },
    // Modes de jeu
    { id: 'bingo-1', cat: 'Modes de jeu', name: 'Bingo !', desc: 'Gagner une partie de Car Bingo.', tier: 'bronze', goal: 1, value: (p) => p.stats.bingos },
    { id: 'bingo-10', cat: 'Modes de jeu', name: 'Habitué du Bingo', desc: 'Gagner 10 parties de Car Bingo.', tier: 'argent', goal: 10, value: (p) => p.stats.bingos },
    { id: 'collections-1', cat: 'Collection', name: 'Thématique', desc: 'Terminer une collection thématique.', tier: 'argent', goal: 1, value: (p) => Object.keys(p.collections || {}).length },
    { id: 'collections-5', cat: 'Collection', name: 'Conservateur', desc: 'Terminer 5 collections thématiques.', tier: 'or', goal: 5, value: (p) => Object.keys(p.collections || {}).length },
    { id: 'contracts-1', cat: 'Modes de jeu', name: 'Premier client', desc: 'Livrer un contrat.', tier: 'bronze', goal: 1, value: (p) => p.stats.contracts || 0 },
    { id: 'contracts-10', cat: 'Modes de jeu', name: 'Photographe recherché', desc: 'Livrer 10 contrats.', tier: 'or', goal: 10, value: (p) => p.stats.contracts || 0 },
    { id: 'daily-1', cat: 'Modes de jeu', name: 'Rendez-vous quotidien', desc: 'Terminer un défi du jour.', tier: 'bronze', goal: 1, value: (p) => Object.values((p.daily && p.daily.days) || {}).filter((d) => d && d.score != null).length },
    { id: 'daily-7', cat: 'Modes de jeu', name: 'Semaine parfaite', desc: 'Terminer le défi du jour 7 jours de suite.', tier: 'or', goal: 7, value: (p) => (p.daily && p.daily.bestStreak) || 0 },
    { id: 'missions-10', cat: 'Modes de jeu', name: 'Au rapport', desc: 'Accomplir 10 missions.', tier: 'bronze', goal: 10, value: (p) => p.stats.missions },
    { id: 'missions-100', cat: 'Modes de jeu', name: 'Agent spécial', desc: 'Accomplir 100 missions.', tier: 'or', goal: 100, value: (p) => p.stats.missions },
    { id: 'wanted-1', cat: 'Modes de jeu', name: 'Avis de recherche', desc: 'Retrouver une cible Wanted.', tier: 'bronze', goal: 1, value: (p) => p.stats.wantedFound },
    { id: 'wanted-10', cat: 'Modes de jeu', name: 'Chasseur de primes', desc: 'Retrouver 10 cibles Wanted.', tier: 'argent', goal: 10, value: (p) => p.stats.wantedFound },
    { id: 'wanted-expert', cat: 'Modes de jeu', name: 'Most Wanted', desc: 'Retrouver une cible Wanted en difficulté Expert.', tier: 'or', goal: 1, value: (p) => p.stats.wantedExpert },
    { id: 'bingo-full', cat: 'Modes de jeu', name: 'Carton plein', desc: 'Remplir une grille de Car Bingo en entier.', tier: 'or', goal: 1, value: (p) => p.stats.bingoFull },
    ...[
      [5, 'Explorateur IA', 'bronze'],
      [15, 'Aventurier IA', 'argent'],
      [30, 'Globe-trotter IA', 'or'],
      [50, 'Collectionneur atypique', 'or'],
      [100, 'Encyclopédie vivante', 'platine'],
    ].map(([goal, name, tier]) => ({
      id: 'ai-' + goal, cat: 'Découvertes IA', name, tier, goal,
      desc: `Découvrir ${goal} modèles uniques ajoutés par l’IA.`,
      value: p => found(p, c => c.ai),
    })),
    // Secrets (objectif caché tant qu'ils ne sont pas débloqués)
    { id: 'night', cat: 'Secret', name: 'Oiseau de nuit', desc: 'Terminer une partie entre minuit et 5 h.', tier: 'bronze', secret: true, goal: 1, value: (p) => p.stats.nightGames },
    { id: 'millionaire', cat: 'Secret', name: 'Le club des millionnaires', desc: 'Garder une voiture estimée à plus d\'un million d\'euros.', tier: 'argent', secret: true, goal: 1, value: (p) => (maxValue(p) >= 1e6 ? 1 : 0) },
  ];
  // Débloque les trophées atteints ; renvoie la liste des nouveaux (avec leur XP)
  function checkTrophies(p, t = Date.now()) {
    const out = [];
    for (const tr of TROPHIES) {
      if (p.trophies[tr.id]) continue;
      if (tr.value(p) >= tr.goal) {
        p.trophies[tr.id] = t;
        const xp = TIER[tr.tier].xp;
        out.push({ type: 'trophy', trophy: tr, xp, ...addXp(p, xp) });
      }
    }
    return out;
  }
  function trophyState(p) {
    return TROPHIES.map((tr) => ({ ...tr, unlocked: p.trophies[tr.id] || 0, current: Math.min(tr.goal, tr.value(p)) }));
  }

  // ---------- Export / import ----------
  function exportProfile(p) {
    return JSON.stringify({ app: 'superspot', kind: 'profile', exported: new Date().toISOString(), profile: p }, null, 1);
  }
  function importProfile(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('Fichier illisible (JSON invalide).'); }
    const p = data && data.app === 'superspot' && data.profile ? data.profile : null;
    if (!p || typeof p.xp !== 'number' || typeof p.discoveries !== 'object') throw new Error('Ce fichier n\'est pas une sauvegarde Superspot.');
    if (p.v > CONFIG.version) throw new Error('Sauvegarde créée par une version plus récente du jeu.');
    return migrate(p);
  }

  // Fusion de deux sauvegardes (PC + mobile) : rien n'est perdu, et refaire la même fusion ne change rien
  function mergeProfiles(a, b) {
    a = migrate(JSON.parse(JSON.stringify(a))); b = migrate(JSON.parse(JSON.stringify(b)));
    const out = a;
    const added = [];
    out.created = Math.min(a.created || Date.now(), b.created || Date.now());
    out.xp = Math.max(a.xp, b.xp);
    const skey = (s) => (s && (s.pano ? `p:${s.pano}` : `t:${s.t}`)) || '';
    const unionS = (x, y, cap) => {
      const m = new Map();
      for (const s of [...(x || []), ...(y || [])]) if (s && !m.has(skey(s))) m.set(skey(s), s);
      return [...m.values()].sort((u, v) => (u.t || 0) - (v.t || 0)).slice(-cap);
    };
    for (const [id, d] of Object.entries(b.discoveries)) {
      const e = out.discoveries[id];
      if (!e) { out.discoveries[id] = d; added.push(id); continue; }
      const allS = unionS(e.sightings, d.sightings, Infinity);
      if ((d.first && d.first.t || Infinity) < (e.first && e.first.t || Infinity)) e.first = d.first;
      e.count = Math.max(e.count || 0, d.count || 0, allS.length);
      e.bestValue = Math.max(e.bestValue || 0, d.bestValue || 0);
      e.last = Math.max(e.last || 0, d.last || 0);
      e.sightings = allS.slice(-CONFIG.caps.sightings);
      e.history = unionS(e.history, d.history, CONFIG.caps.history);
    }
    for (const [k, o] of Object.entries(b.others)) {
      const e = out.others[k];
      if (!e) { out.others[k] = o; continue; }
      e.panos = [...new Set([...(e.panos || []), ...(o.panos || [])])].slice(-20);
      e.count = Math.max(e.count || 0, o.count || 0, e.panos.length);
      if ((o.first && o.first.t || Infinity) < (e.first && e.first.t || Infinity)) e.first = o.first;
    }
    for (const [k, d] of Object.entries(b.custom)) if (!out.custom[k]) out.custom[k] = d;
    for (const [k, c] of Object.entries(b.cities)) {
      const e = out.cities[k];
      if (!e) out.cities[k] = c; else { e.first = Math.min(e.first || Infinity, c.first || Infinity); e.games = Math.max(e.games || 0, c.games || 0); }
    }
    for (const key of ['trophies', 'collections']) for (const [k, v] of Object.entries(b[key])) out[key][k] = out[key][k] ? Math.min(out[key][k], v) : v;
    for (const [k, v] of Object.entries(b.opponents)) out.opponents[k] = Math.max(out.opponents[k] || 0, +v || 0);
    for (const [k, v] of Object.entries(b.stats)) if (typeof v === 'number') out.stats[k] = Math.max(out.stats[k] || 0, v);
    mergeFavorites(out, b);
    out.rewarded = [...new Set([...a.rewarded, ...b.rewarded])].slice(-CONFIG.caps.rewarded);
    // défi du jour : jours joués des deux côtés
    const da = out.daily, db = b.daily;
    if (db && db.days) {
      da.days = { ...(db.days || {}), ...(da.days || {}) };
      for (const k of ['best', 'bestStreak']) if (db[k] != null) da[k] = Math.max(da[k] || 0, db[k]);
      if (db.last && (!da.last || db.last > da.last)) { da.last = db.last; da.streak = db.streak; }
    }
    return { profile: out, added };
  }

  const api = { CONFIG, toggleFavorite, mergeProfiles, levelFor, titleFor, levelInfo, matchCar, genOf, parseYears, adoptCustom, newProfile, migrate, registerShot, rewardGame, rewardBingo, rewardWanted, rewardDuel, addXp, recordScore, progress, TIER, TROPHIES, checkTrophies, trophyState, exportProfile, importProfile, meters };
  root.PROGRESS = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
