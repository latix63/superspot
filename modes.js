// =====================================================================
//  SUPERSPOT — Objectifs automobiles (Car Bingo, Wanted, missions)
//  Partie pure, testable avec Node : ce qu'on sait d'une voiture reconnue,
//  les critères (marque, couleur, catégorie…), les grilles de Bingo et les cibles Wanted.
//  L'interface est dans modes-ui.js.
// =====================================================================
(function (root) {
  const CARDEX = root.CARDEX || (typeof require !== 'undefined' ? require('./cars.js') : null);
  const P = root.PROGRESS || (typeof require !== 'undefined' ? require('./progress.js') : null);

  // Couleurs et carrosseries demandées à Gemini (mêmes valeurs que dans le prompt de game.js)
  const COLORS = {
    rouge: 'rouge', noir: 'noire', blanc: 'blanche', gris: 'grise ou argent', bleu: 'bleue', jaune: 'jaune',
    orange: 'orange', vert: 'verte', marron: 'marron ou beige', violet: 'violette', rose: 'rose',
  };
  const COLOR_ICONS = { rouge: '🟥', noir: '⬛', blanc: '⬜', gris: '🩶', bleu: '🟦', jaune: '🟨', orange: '🟧', vert: '🟩', marron: '🟫', violet: '🟪', rose: '🩷' };
  const BODIES = {
    cabriolet: 'Décapotable', coupe: 'Coupé', suv: 'SUV ou 4×4', pickup: 'Pick-up', break: 'Break',
    berline: 'Berline', citadine: 'Citadine', monospace: 'Monospace', utilitaire: 'Utilitaire',
  };
  const COUNTRY_ADJ = {
    it: 'italienne', de: 'allemande', jp: 'japonaise', us: 'américaine', gb: 'britannique', fr: 'française',
    kr: 'coréenne', se: 'suédoise', es: 'espagnole', cn: 'chinoise', cz: 'tchèque', ro: 'roumaine',
  };
  const COUNTRY_FLAG = { it: '🇮🇹', de: '🇩🇪', jp: '🇯🇵', us: '🇺🇸', gb: '🇬🇧', fr: '🇫🇷', kr: '🇰🇷', se: '🇸🇪', es: '🇪🇸', cn: '🇨🇳', cz: '🇨🇿', ro: '🇷🇴' };

  // ---------- Ce qu'on sait d'une voiture reconnue ----------
  // car = résultat Gemini (brand, model, years, value, rarity, cat, country, color, body, confidence)
  const FAMILY_ALSO = { 'mini-cooper': /cooper|clubman|hatch|cabrio|convertible|\bone\b/ };
  function facts(car) {
    if (!car || car.status && car.status !== 'ok') return null;
    if ((+car.confidence || 0) < 0.5 || !car.brand) return null;
    const m = P ? P.matchCar(car) : null;
    const known = m && m.car;
    const brand = known ? known.brand : m && m.brand ? m.brand : CARDEX ? CARDEX.key(car.brand) : '';
    const b = CARDEX && CARDEX.BRANDS[brand];
    const ai = (x, list) => (list[x] ? x : '');
    const SYN = { noire: 'noir', blanche: 'blanc', grise: 'gris', argent: 'gris', argente: 'gris', verte: 'vert', bleue: 'bleu', violette: 'violet', beige: 'marron', bordeaux: 'rouge', doree: 'jaune', roadster: 'cabriolet', spider: 'cabriolet', decapotable: 'cabriolet', '4x4': 'suv', crossover: 'suv', van: 'utilitaire', hatchback: 'citadine', sedan: 'berline', wagon: 'break' };
    const norm = (x) => { const k = String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, ''); return SYN[k] || k; };
    const y = P ? P.parseYears(car.years || (known && known.years)) : null;
    return {
      id: known ? known.id : '',
      name: known ? known.name : `${car.brand} ${car.model || ''}`.trim(),
      brand,
      country: (known && known.country) || (b && b[1]) || (/^[a-z]{2}$/.test(car.country || '') ? car.country : ''),
      cat: known ? known.cat : CARDEX && CARDEX.CATEGORIES[car.cat] ? car.cat : '',
      rarity: known ? known.rarity : P && P.CONFIG.rarity[car.rarity] ? car.rarity : '',
      value: +car.value || 0,
      color: ai(norm(car.color), COLORS),
      body: ai(norm(car.body), BODIES),
      year: y ? y[0] : 0,
      taxi: car.taxi === true,
    };
  }

  // ---------- Critères ----------
  // id : « type:valeur ». Chaque critère a un libellé, une icône et un test sur facts().
  const rarOrder = (r) => (P && P.CONFIG.rarity[r] ? P.CONFIG.rarity[r].order : -1);
  const fmtK = (n) => (n >= 1e6 ? `${n / 1e6} M€` : `${Math.round(n / 1000)} k€`);
  function criterion(id) {
    const [type, v] = String(id).split(':');
    switch (type) {
      case 'brand': {
        const b = CARDEX && CARDEX.BRANDS[v];
        return b && { id, type, label: b[0], icon: '🏷️', test: (f) => f.brand === v };
      }
      case 'country':
        return COUNTRY_ADJ[v] && { id, type, label: `Voiture ${COUNTRY_ADJ[v]}`, icon: COUNTRY_FLAG[v] || '🌍', test: (f) => f.country === v };
      case 'cat': {
        const c = CARDEX && CARDEX.CATEGORIES[v];
        return c && { id, type, label: c, icon: { hyper: '🚀', super: '🏎️', sport: '🏁', gt: '🛣️', luxe: '💎', daily: '🚗', young: '📼', classic: '🕰️', jdm: '🗾', muscle: '💪', track: '🏁', homolog: '🏆', ev: '⚡', suv: '🚙' }[v] || '🚗', test: (f) => f.cat === v };
      }
      case 'rarity': {
        const r = P && P.CONFIG.rarity[v];
        return r && { id, type, label: `${r.name} ou mieux`, icon: '✨', test: (f) => rarOrder(f.rarity) >= r.order };
      }
      case 'value': {
        const n = +v;
        return n > 0 && { id, type, label: `Plus de ${fmtK(n)}`, icon: '💰', test: (f) => f.value >= n };
      }
      case 'color':
        return COLORS[v] && { id, type, label: `Voiture ${COLORS[v]}`, icon: COLOR_ICONS[v] || '🎨', test: (f) => f.color === v };
      case 'body':
        return BODIES[v] && { id, type, label: BODIES[v], icon: { cabriolet: '☀️', coupe: '🏎️', suv: '🚙', pickup: '🛻', break: '🚗', berline: '🚘', citadine: '🚗', monospace: '🚐', utilitaire: '🚐' }[v], test: (f) => f.body === v };
      case 'era':
        if (v === 'old') return { id, type, label: 'Sortie avant 2000', icon: '🕰️', test: (f) => f.year > 0 && f.year < 2000 };
        if (v === 'new') return { id, type, label: 'Sortie après 2020', icon: '🆕', test: (f) => f.year >= 2020 };
        return null;
      case 'under': {
        const n = +v;
        return n > 0 && { id, type, label: `Moins de ${fmtK(n)}`, icon: '🪙', test: (f) => f.value > 0 && f.value < n };
      }
      case 'new':
        return { id, type, label: 'Nouveau modèle au CarDex', icon: '🆕', test: (f) => !!f.isNew };
      case 'taxi':
        return { id, type, label: 'Un taxi', icon: '🚕', test: (f) => !!f.taxi };
      case 'model': {
        const c = CARDEX && CARDEX.CARS.find((x) => x.id === v);
        return c && { id, type, label: c.name, icon: '🎯', test: (f) => f.id === v };
      }
      case 'family': { // un modèle et ses versions (porsche-911 accepte la 911 GT3 RS)
        const c = CARDEX && CARDEX.CARS.find((x) => x.id === v);
        const more = c && CARDEX.CARS.some((x) => x.id.startsWith(v + '-'));
        const also = FAMILY_ALSO[v]; // versions hors catalogue (Mini Clubman = une Mini Cooper)
        return c && { id, type, label: more ? `${c.brandName} ${c.model.replace(/ (Carrera|Italia|GTB)$/, '')} (toutes versions)` : c.name, icon: '🎯', car: c, test: (f) => f.id === v || f.id.startsWith(v + '-') || !!(also && !f.id && f.brand === c.brand && also.test(f.name.toLowerCase())) };
      }
      default: return null;
    }
  }
  const meets = (id, f) => { const c = criterion(id); return !!(c && f && c.test(f)); };

  // ---------- Hasard reproductible (même graine = même grille, pour le multijoueur plus tard) ----------
  function rng(seed) {
    let s = 0;
    for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffle(list, r) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- Car Bingo ----------
  const BINGO_VARIANTS = {
    classic: { hardMax: 1, name: 'Classique', desc: 'Un peu de tout : marques, couleurs, carrosseries, valeur.', pool: [
      'brand:ferrari', 'brand:porsche', 'brand:mercedes', 'brand:bmw', 'brand:audi', 'brand:landrover', 'brand:tesla', 'brand:volkswagen', 'brand:mini',
      'brand:renault', 'brand:peugeot', 'brand:toyota', 'brand:honda', 'brand:nissan', 'brand:hyundai', 'brand:kia', 'brand:chevrolet', 'brand:jeep',
      'color:rouge', 'color:noir', 'color:blanc', 'color:bleu', 'color:jaune', 'color:gris',
      'body:cabriolet', 'body:suv', 'body:coupe', 'body:break', 'body:citadine', 'body:monospace', 'body:utilitaire',
      'under:10000', 'under:20000', 'country:fr',
      'value:100000', 'value:200000', 'era:old', 'era:new',
      'country:it', 'country:jp', 'country:us', 'country:gb', 'country:de', 'new:1', 'rarity:R', 'cat:super', 'cat:luxe'] },
    supercars: { name: 'Supercars', desc: 'Pour les quartiers chics : Monaco, Dubaï, Londres…', pool: [
      'brand:ferrari', 'brand:lamborghini', 'brand:porsche', 'brand:mclaren', 'brand:rollsroyce', 'brand:bentley', 'brand:astonmartin', 'brand:mercedes', 'brand:maserati',
      'cat:super', 'cat:gt', 'cat:luxe', 'cat:sport', 'value:200000', 'value:300000', 'value:500000', 'rarity:R', 'rarity:E',
      'color:rouge', 'color:jaune', 'color:noir', 'color:blanc', 'color:orange', 'color:vert', 'body:cabriolet', 'body:coupe', 'country:it', 'country:gb'] },
    jdm: { name: 'JDM', desc: 'Japonaises : Tokyo, Osaka… ou partout ailleurs avec de la chance.', pool: [
      'brand:toyota', 'brand:nissan', 'brand:honda', 'brand:mazda', 'brand:subaru', 'brand:mitsubishi', 'brand:lexus', 'brand:suzuki', 'brand:daihatsu',
      'country:jp', 'cat:jdm', 'cat:daily', 'body:citadine', 'body:monospace', 'body:suv', 'body:coupe', 'era:old', 'era:new',
      'color:blanc', 'color:noir', 'color:gris', 'color:rouge', 'color:bleu', 'rarity:K', 'new:1'] },
    muscle: { name: 'Américaines', desc: 'Muscle cars, pick-up et gros SUV : Detroit, Los Angeles, Miami…', pool: [
      'brand:ford', 'brand:chevrolet', 'brand:dodge', 'brand:jeep', 'brand:ram', 'brand:gmc', 'brand:cadillac', 'brand:tesla',
      'country:us', 'cat:muscle', 'body:pickup', 'body:suv', 'body:coupe', 'body:cabriolet', 'era:old', 'era:new',
      'color:noir', 'color:blanc', 'color:rouge', 'color:gris', 'color:bleu', 'value:100000', 'rarity:K', 'new:1'] },
    colors: { name: 'Couleurs', desc: 'Que des couleurs : ouvre l\'œil, la marque ne compte pas.', pool: Object.keys(COLORS).map((c) => `color:${c}`).concat(['body:cabriolet', 'body:suv', 'body:break', 'body:citadine', 'body:coupe']) },
    brands: { hardMax: 1, name: 'Marques', desc: 'Que des marques, des plus courantes aux plus exclusives.', pool: [
      'brand:renault', 'brand:peugeot', 'brand:citroen', 'brand:volkswagen', 'brand:toyota', 'brand:bmw', 'brand:mercedes', 'brand:audi', 'brand:ford',
      'brand:porsche', 'brand:tesla', 'brand:fiat', 'brand:kia', 'brand:hyundai', 'brand:landrover', 'brand:mini', 'brand:volvo', 'brand:ferrari', 'brand:dacia', 'brand:nissan'] },
    countries: { name: 'Pays', desc: 'Une voiture de chaque pays.', pool: Object.keys(COUNTRY_ADJ).map((c) => `country:${c}`).concat(['era:old', 'era:new', 'value:100000', 'new:1']) },
  };
  // Règles de victoire
  const BINGO_GOALS = {
    line: { name: '1 ligne', desc: 'une ligne, une colonne ou une diagonale' },
    lines2: { name: '2 lignes', desc: 'deux lignes, colonnes ou diagonales' },
    full: { name: 'Grille complète', desc: 'toutes les cases' },
    max: { name: 'Maximum de cases', desc: 'le plus de cases avant la fin du chrono' },
  };
  // Cases faciles selon le pays de la destination (1 ou 2 au début de la grille), le reste vient de la variante
  const LOCAL_EASY = {
    us: ['taxi:1', 'country:us', 'body:pickup', 'brand:ford', 'brand:chevrolet', 'brand:tesla', 'brand:jeep', 'brand:dodge', 'brand:ram', 'brand:gmc', 'brand:toyota', 'brand:honda', 'brand:nissan'],
    ca: ['country:us', 'body:pickup', 'brand:ford', 'brand:chevrolet', 'brand:ram', 'brand:toyota', 'brand:honda', 'brand:hyundai'],
    jp: ['taxi:1', 'country:jp', 'brand:toyota', 'brand:honda', 'brand:nissan', 'brand:mazda', 'brand:suzuki', 'brand:daihatsu', 'brand:subaru', 'brand:lexus', 'body:citadine'],
    kr: ['taxi:1', 'country:kr', 'brand:hyundai', 'brand:kia', 'brand:genesis'],
    cn: ['taxi:1', 'brand:byd', 'brand:volkswagen', 'brand:toyota', 'brand:honda', 'body:suv'],
    hk: ['taxi:1', 'brand:toyota', 'brand:lexus', 'brand:honda', 'brand:tesla', 'brand:mercedes'],
    mo: ['taxi:1', 'brand:toyota', 'brand:lexus', 'brand:honda', 'brand:nissan', 'brand:mercedes'],
    sg: ['taxi:1', 'brand:toyota', 'brand:honda', 'brand:hyundai', 'brand:tesla', 'brand:mercedes'],
    my: ['brand:perodua', 'brand:proton', 'brand:toyota', 'brand:honda', 'country:jp'],
    ae: ['taxi:1', 'brand:toyota', 'brand:nissan', 'brand:lexus', 'brand:landrover', 'cat:luxe', 'body:suv'],
    sa: ['brand:toyota', 'brand:nissan', 'brand:lexus', 'brand:hyundai', 'body:suv', 'body:pickup'],
    qa: ['brand:toyota', 'brand:nissan', 'brand:lexus', 'brand:landrover', 'body:suv'],
    kw: ['brand:toyota', 'brand:nissan', 'brand:lexus', 'brand:chevrolet', 'body:suv'],
    gb: ['taxi:1', 'country:gb', 'brand:landrover', 'brand:mini', 'brand:jaguar', 'brand:ford'],
    fr: ['country:fr', 'brand:renault', 'brand:peugeot', 'brand:citroen', 'brand:dacia', 'body:citadine'],
    de: ['country:de', 'brand:volkswagen', 'brand:mercedes', 'brand:bmw', 'brand:audi', 'brand:opel'],
    it: ['country:it', 'brand:fiat', 'brand:alfaromeo', 'brand:lancia', 'body:citadine'],
    es: ['taxi:1', 'brand:seat', 'brand:cupra', 'brand:renault', 'brand:peugeot', 'body:citadine'],
    ch: ['brand:tesla', 'brand:audi', 'brand:skoda', 'brand:volkswagen', 'brand:mercedes'],
    be: ['brand:peugeot', 'brand:renault', 'brand:volkswagen', 'brand:bmw', 'brand:audi'],
    mc: ['cat:luxe', 'brand:ferrari', 'brand:rollsroyce', 'brand:bentley', 'value:100000'],
    za: ['brand:toyota', 'brand:volkswagen', 'brand:ford', 'body:pickup'],
    au: ['brand:toyota', 'brand:ford', 'brand:mazda', 'brand:hyundai', 'body:pickup'],
    az: ['brand:lada', 'brand:toyota', 'brand:mercedes', 'brand:hyundai'],
  };

  // 2 cases locales en 3×3, 3 en 4×4 (marques les plus vues sur place, taxi, origine…)
  function localEasy(country, r, n = 3) {
    const list = (LOCAL_EASY[String(country || '').toLowerCase()] || []).filter((id) => criterion(id));
    return shuffle(list, r).slice(0, n === 4 ? 3 : 2);
  }
  // cases « difficiles » (luxe, supercar, grosse cote…) limitées pour que la grille reste faisable dans une rue normale
  const HARD = /^(brand:(ferrari|lamborghini|mclaren|rollsroyce|bentley|astonmartin)|cat:(super|hyper|luxe)|value:([2-9]\d{5}|\d{7,})|rarity:[RELM])$/;
  // Joker : remplace une case non cochée par une autre case (facile) de la même variante, pas déjà dans la grille
  function bingoSwap(grid, index, salt) {
    const v = BINGO_VARIANTS[grid.variant] || BINGO_VARIANTS.classic;
    const c = grid.cells[index];
    if (!c || c.shot) return null;
    const used = grid.cells.map((x) => x.id);
    const list = shuffle(v.pool.filter((id) => criterion(id) && !used.includes(id) && (v.hardMax == null || !HARD.test(id))), rng(`swap|${grid.seed}|${index}|${salt}`));
    if (!list.length) return null;
    c.id = list[0];
    return c.id;
  }
  function bingoGrid(variant, size, seed, country) {
    const v = BINGO_VARIANTS[variant] || BINGO_VARIANTS.classic;
    const n = size === 4 ? 4 : 3;
    const easy = localEasy(country, rng(`local|${country}|${seed}`), n);
    let hard = 0;
    const rest = shuffle(v.pool.filter((id) => criterion(id) && !easy.includes(id)), rng(`${variant}|${n}|${seed}`))
      .filter((id) => v.hardMax == null || !HARD.test(id) || ++hard <= v.hardMax * (n === 4 ? 2 : 1));
    const pool = easy.concat(rest);
    // pas deux cases du même type côte à côte en trop grand nombre : on alterne un peu les types
    const out = [], byType = {};
    for (const id of pool) {
      const t = id.split(':')[0];
      if ((byType[t] || 0) >= Math.ceil((n * n) / 2) && pool.length - out.length > n * n - out.length) continue;
      out.push(id); byType[t] = (byType[t] || 0) + 1;
      if (out.length === n * n) break;
    }
    for (const id of pool) { if (out.length === n * n) break; if (!out.includes(id)) out.push(id); }
    // cases locales placées au hasard dans la grille (pas toujours en haut à gauche)
    const cells = shuffle(out, rng(`place|${seed}`));
    return { variant, size: n, seed: String(seed), country: country || '', cells: cells.map((id) => ({ id, shot: null })) };
  }
  // Lignes, colonnes et diagonales (indices des cases)
  function bingoLines(n) {
    const L = [];
    for (let i = 0; i < n; i++) { L.push([...Array(n)].map((_, j) => i * n + j)); L.push([...Array(n)].map((_, j) => j * n + i)); }
    L.push([...Array(n)].map((_, i) => i * n + i));
    L.push([...Array(n)].map((_, i) => i * n + (n - 1 - i)));
    return L;
  }
  function bingoState(grid) {
    const done = grid.cells.map((c) => !!c.shot);
    const lines = bingoLines(grid.size).filter((l) => l.every((i) => done[i]));
    return { filled: done.filter(Boolean).length, total: done.length, lines: lines.length, lineCells: [...new Set(lines.flat())], full: done.every(Boolean) };
  }
  function bingoWon(grid, goal) {
    const s = bingoState(grid);
    if (goal === 'line') return s.lines >= 1;
    if (goal === 'lines2') return s.lines >= 2;
    return s.full; // « full » et « max » : la grille complète termine la partie
  }
  // Une photo reconnue remplit toutes les cases libres qu'elle valide (ou une seule si multi = false).
  // Renvoie les indices des cases remplies.
  // known : ids du CarDex déjà découverts avant la partie (pour la case « Nouveau modèle au CarDex »)
  function bingoApply(grid, shotId, car, multi = true, known) {
    const f = facts(car);
    if (!f) return [];
    f.isNew = !!(f.id && Array.isArray(known) && !known.includes(f.id));
    if (grid.cells.some((c) => c.shot === shotId)) return []; // déjà comptée
    const hits = [];
    const fast=car.bingoFast?new Set(bingoFastHits(grid,shotId,car,known)):null;
    grid.cells.forEach((c, i) => { if (!c.shot && (!fast||fast.has(i)) && meets(c.id, f) && (multi || !hits.length)) { c.shot = shotId; hits.push(i); } });
    return hits;
  }

  // Evaluate criteria independently: a price/rarity cell elsewhere must not delay a visible brand or colour.
  function bingoFastEvidence(car, known) {
    const f=facts(car);
    if(!f || !car.model)return null;
    const catalog=P?.matchCar(car)?.car;
    const modelKnown=!!catalog&&!catalog.ai;
    const brandKnown=!!(CARDEX&&CARDEX.BRANDS[f.brand]);
    const yr=P?.parseYears(car.years);
    const generationKnown=modelKnown&&(!catalog.gens?.length||!!P.genOf(catalog,car));
    f.isNew=!!(f.id&&Array.isArray(known)&&!known.includes(f.id));
    const supported=id=>{
      switch(criterion(id)?.type){
        case 'brand':return brandKnown;
        case 'country':return brandKnown&&!!f.country;
        case 'color':return !!f.color;
        case 'body':return !!f.body;
        case 'taxi':return true;
        case 'cat':return modelKnown&&!!f.cat;
        case 'era':return !!f.year&&generationKnown&&(!!yr||!catalog.gens?.length);
        case 'model':case 'family':case 'new':return modelKnown;
        default:return false;
      }
    };
    return {f,modelKnown,supported};
  }
  function bingoFastHits(grid,shotId,car,known,minConfidence=.90) {
    if(!car||!(car.confidence>=minConfidence&&car.confidence<=1))return [];
    const e=bingoFastEvidence(car,known);
    if(!e)return [];
    return grid.cells.flatMap((c,i)=>(!c.shot||c.shot===shotId)&&e.supported(c.id)&&meets(c.id,e.f)?[i]:[]);
  }
  function bingoFastEnough(grid,goal,shotId,car,known) {
    const hits=bingoFastHits(grid,shotId,car,known);
    if(!hits.length)return false;
    const copy={...grid,cells:grid.cells.map((c,i)=>({...c,shot:hits.includes(i)?shotId:c.shot===shotId?null:c.shot}))};
    if(bingoWon(copy,goal))return true;
    const e=bingoFastEvidence(car,known);
    return e.modelKnown&&grid.cells.filter(c=>!c.shot||c.shot===shotId).every(c=>e.supported(c.id));
  }

  // ---------- Wanted : retrouver un véhicule précis ----------
  // Cibles choisies pour être réalisables, avec les destinations où on a le plus de chances de les croiser.
  const WANTED = {
    easy: { name: 'Facile', ms: 300000, xp: 30, desc: 'Une marque ou un type de voiture, la destination conseillée est choisie pour toi, tous les indices.', targets: [
      ['brand:ferrari', ['maranello', 'monaco', 'modena']], ['brand:lamborghini', ['santagata', 'dubai', 'monaco']], ['brand:porsche', ['stuttgart', 'zurich', 'geneve', 'munich']],
      ['brand:mclaren', ['woking', 'london']], ['brand:rollsroyce', ['london', 'dubai', 'monaco']], ['brand:bentley', ['london', 'geneve', 'monaco']],
      ['brand:mercedes', ['stuttgart', 'dusseldorf', 'munich']], ['brand:bmw', ['munich']], ['brand:tesla', ['losangeles', 'newyork', 'newport']],
      ['cat:jdm', ['tokyo', 'osaka']], ['body:pickup', ['detroit', 'scottsdale', 'aspen']], ['cat:muscle', ['detroit', 'losangeles', 'lasvegas']],
      ['body:cabriolet', ['miami', 'malibu', 'cannes', 'sttropez']], ['value:200000', ['monaco', 'dubai', 'london']], ['brand:landrover', ['london', 'courchevel']]] },
    normal: { name: 'Normal', ms: 300000, xp: 75, desc: 'Un modèle précis, à toi de choisir où chercher. Un seul indice.', targets: [
      ['family:porsche-911', ['stuttgart', 'geneve', 'monaco']], ['family:porsche-cayenne', ['munich', 'zurich']], ['family:mercedes-g63', ['dubai', 'monaco', 'london']],
      ['family:landrover-range-rover', ['london', 'courchevel']], ['family:mercedes-classe-s', ['dubai', 'munich']], ['family:tesla-model-3', ['losangeles', 'newyork']],
      ['family:bentley-continental-gt', ['london', 'monaco']], ['family:rolls-cullinan', ['dubai', 'london']], ['family:lamborghini-urus', ['dubai', 'monaco']],
      ['family:ford-mustang', ['losangeles', 'miami']], ['family:ford-f150', ['detroit', 'scottsdale']], ['family:jeep-wrangler', ['malibu', 'miami']],
      ['family:toyota-prius', ['tokyo', 'osaka']], ['family:mini-cooper', ['london']], ['family:fiat-500', ['milan', 'paris']], ['family:ferrari-roma', ['monaco', 'maranello']]] },
    expert: { name: 'Expert', ms: 180000, xp: 200, desc: 'Un modèle rare, 3 minutes, aucun indice.', targets: [
      ['family:lamborghini-huracan', ['monaco', 'dubai']], ['family:lamborghini-aventador', ['dubai', 'monaco']], ['family:ferrari-488', ['monaco', 'maranello']],
      ['family:ferrari-f8', ['monaco', 'dubai']], ['family:ferrari-sf90', ['monaco', 'dubai']], ['family:ferrari-812', ['monaco', 'london']],
      ['family:mclaren-720s', ['london', 'dubai']], ['family:nissan-gtr-r35', ['tokyo', 'dubai']], ['family:porsche-911-gt3', ['stuttgart', 'nurburg']],
      ['family:rolls-phantom', ['london', 'monaco']], ['family:mercedes-amg-gt', ['stuttgart', 'monaco']], ['family:bugatti-chiron', ['monaco', 'molsheim']]] },
  };
  function wantedPick(diff, seed) {
    const d = WANTED[diff] || WANTED.easy;
    const list = d.targets.filter(([id]) => criterion(id));
    const r = rng(`wanted|${diff}|${seed}`);
    const [target, spots] = list[Math.floor(r() * list.length)];
    return { diff: WANTED[diff] ? diff : 'easy', target, spots, spot: spots[Math.floor(r() * spots.length)], ms: d.ms, seed: String(seed), found: null };
  }
  // Indices selon la difficulté : tous en Facile, un seul en Normal, aucun en Expert
  function wantedHints(w) {
    const c = criterion(w.target);
    if (!c || w.diff === 'expert') return [];
    const car = c.car;
    const hints = [];
    if (car) {
      hints.push(`Catégorie : ${CARDEX.CATEGORIES[car.cat]}`);
      if (w.diff === 'easy') {
        hints.push(`Pays : ${COUNTRY_ADJ[car.country] ? `marque ${COUNTRY_ADJ[car.country]}` : car.country.toUpperCase()}`);
        if (car.years) hints.push(`Production : ${car.years.replace('-', ' – ').replace(/ – $/, ' – aujourd\'hui')}`);
        if (P) hints.push(`Rareté : ${P.CONFIG.rarity[car.rarity].name}`);
      }
    } else if (w.diff === 'easy') {
      const t = w.target.split(':')[0];
      hints.push(t === 'brand' ? 'Tous les modèles de la marque comptent.' : t === 'value' ? 'N\'importe quelle voiture dont la cote estimée par Gemini dépasse ce montant.' : 'Toutes les marques et tous les modèles de ce type comptent.');
    }
    return w.diff === 'normal' ? hints.slice(0, 1) : hints;
  }
  // La photo correspond-elle à la cible ?
  const wantedMatch = (w, car) => meets(w.target, facts(car));

  // ---------- Missions quotidiennes et hebdomadaires ----------
  // Les mêmes pour tous les joueurs un jour donné (tirées au sort à partir de la date).
  // Chaque mission réagit à des événements : photo gardée et reconnue, note du jury, partie, duel, Bingo, Wanted.
  const shotIf = (test) => (ev) => (ev.type === 'shot' && ev.f && test(ev.f, ev) ? 1 : 0);
  const MISSIONS = {
    // Quotidiennes
    'd-de3': { scope: 'day', title: 'Made in Germany', desc: 'Garder 3 photos de voitures allemandes.', goal: 3, xp: 40, on: shotIf((f) => f.country === 'de') },
    'd-it2': { scope: 'day', title: 'Dolce Vita', desc: 'Garder 2 photos de voitures italiennes.', goal: 2, xp: 40, on: shotIf((f) => f.country === 'it') },
    'd-jp1': { scope: 'day', title: 'Soleil levant', desc: 'Garder une photo de voiture japonaise.', goal: 1, xp: 30, on: shotIf((f) => f.country === 'jp') },
    'd-us1': { scope: 'day', title: 'American Dream', desc: 'Garder une photo de voiture américaine.', goal: 1, xp: 30, on: shotIf((f) => f.country === 'us') },
    'd-red': { scope: 'day', title: 'Rosso corsa', desc: 'Garder une photo de voiture rouge.', goal: 1, xp: 30, on: shotIf((f) => f.color === 'rouge') },
    'd-yellow': { scope: 'day', title: 'Giallo', desc: 'Garder une photo de voiture jaune.', goal: 1, xp: 50, on: shotIf((f) => f.color === 'jaune') },
    'd-cabrio': { scope: 'day', title: 'Cheveux au vent', desc: 'Garder une photo de décapotable.', goal: 1, xp: 40, on: shotIf((f) => f.body === 'cabriolet') },
    'd-new2': { scope: 'day', title: 'Nouvelles prises', desc: 'Découvrir 2 nouveaux modèles du CarDex.', goal: 2, xp: 50, on: shotIf((f, ev) => ev.isNew) },
    'd-brands3': { scope: 'day', title: 'Éclectique', desc: 'Garder des photos de 3 marques différentes.', goal: 3, xp: 40, distinct: (ev) => (ev.type === 'shot' && ev.f ? ev.f.brand : '') },
    'd-value': { scope: 'day', title: 'Gros calibre', desc: 'Garder une voiture estimée à plus de 200 000 €.', goal: 1, xp: 50, on: shotIf((f) => f.value >= 200000) },
    'd-jury80': { scope: 'day', title: 'Œil de pro', desc: 'Obtenir 80/100 ou plus au jury IA.', goal: 1, xp: 40, on: (ev) => (ev.type === 'jury' && ev.score >= 80 ? 1 : 0) },
    'd-cities2': { scope: 'day', title: 'Globe-trotter', desc: 'Terminer une partie dans 2 destinations différentes.', goal: 2, xp: 40, distinct: (ev) => (ev.type === 'game' ? ev.city : '') },
    'd-timed': { scope: 'day', title: 'Contre la montre', desc: 'Terminer une partie Contre la montre.', goal: 1, xp: 30, on: (ev) => (ev.type === 'game' && ev.kind === 'timed' ? 1 : 0) },
    'd-bingo': { scope: 'day', title: 'Coché !', desc: 'Gagner une partie de Car Bingo.', goal: 1, xp: 50, on: (ev) => (ev.type === 'bingo' && ev.won ? 1 : 0) },
    'd-wanted': { scope: 'day', title: 'Chasse à l\'homme', desc: 'Retrouver une cible Wanted.', goal: 1, xp: 50, on: (ev) => (ev.type === 'wanted' && ev.found ? 1 : 0) },
    'd-shots5': { scope: 'day', title: 'Pellicule pleine', desc: 'Garder 5 photos de voitures reconnues.', goal: 5, xp: 30, on: shotIf(() => true) },
    // Hebdomadaires
    'w-new15': { scope: 'week', title: 'Collectionneur', desc: 'Découvrir 15 nouveaux modèles du CarDex.', goal: 15, xp: 200, on: shotIf((f, ev) => ev.isNew) },
    'w-porsche5': { scope: 'week', title: 'Stuttgart Connection', desc: 'Garder 5 photos de Porsche.', goal: 5, xp: 150, on: shotIf((f) => f.brand === 'porsche') },
    'w-million': { scope: 'week', title: 'Club des millionnaires', desc: 'Garder une voiture estimée à plus d\'un million d\'euros.', goal: 1, xp: 200, on: shotIf((f) => f.value >= 1e6) },
    'w-duel3': { scope: 'week', title: 'Duelliste', desc: 'Remporter 3 duels.', goal: 3, xp: 200, on: (ev) => (ev.type === 'duel' && ev.won ? 1 : 0) },
    'w-cities7': { scope: 'week', title: 'Tour du monde', desc: 'Terminer une partie dans 7 destinations différentes.', goal: 7, xp: 150, distinct: (ev) => (ev.type === 'game' ? ev.city : '') },
    'w-jury85': { scope: 'week', title: 'Book photo', desc: 'Obtenir 5 photos notées 85/100 ou plus.', goal: 5, xp: 200, on: (ev) => (ev.type === 'jury' && ev.score >= 85 ? 1 : 0) },
    'w-bingo3': { scope: 'week', title: 'Roi du Bingo', desc: 'Gagner 3 parties de Car Bingo.', goal: 3, xp: 150, on: (ev) => (ev.type === 'bingo' && ev.won ? 1 : 0) },
    'w-wanted3': { scope: 'week', title: 'Chasseur de primes', desc: 'Retrouver 3 cibles Wanted.', goal: 3, xp: 150, on: (ev) => (ev.type === 'wanted' && ev.found ? 1 : 0) },
    'w-brands10': { scope: 'week', title: 'Salon de l\'auto', desc: 'Garder des photos de 10 marques différentes.', goal: 10, xp: 150, distinct: (ev) => (ev.type === 'shot' && ev.f ? ev.f.brand : '') },
  };
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const mondayOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
  const weekKey = (t) => dayKey(mondayOf(t));
  // Fin de la période (minuit local, ou lundi minuit pour la semaine)
  function periodEnd(scope, t) {
    if (scope === 'week') { const d = mondayOf(t); d.setDate(d.getDate() + 7); return d.getTime(); }
    const d = new Date(t); d.setHours(24, 0, 0, 0); return d.getTime();
  }
  function drawMissions(scope, key, n = 3) {
    const ids = Object.keys(MISSIONS).filter((id) => MISSIONS[id].scope === scope);
    return shuffle(ids, rng(`missions|${scope}|${key}`)).slice(0, n).map((id) => ({ id, n: 0, seen: [], done: 0 }));
  }
  // Met à jour (ou crée) les missions du jour et de la semaine dans le profil
  function ensureMissions(p, t = Date.now()) {
    const m = p.missions && typeof p.missions === 'object' ? p.missions : (p.missions = {});
    const d = dayKey(t), w = weekKey(t);
    if (m.day !== d || !Array.isArray(m.daily)) { m.day = d; m.daily = drawMissions('day', d); }
    if (m.week !== w || !Array.isArray(m.weekly)) { m.week = w; m.weekly = drawMissions('week', w); }
    return m;
  }
  // Un événement de jeu fait avancer les missions. Renvoie les missions accomplies à cet instant (avec leur XP).
  function missionEvent(p, ev, t = Date.now()) {
    const m = ensureMissions(p, t);
    if (ev.type === 'shot' && !ev.f) ev = { ...ev, f: facts(ev.car) };
    const done = [];
    for (const it of [...m.daily, ...m.weekly]) {
      const def = MISSIONS[it.id];
      if (!def || it.done) continue;
      if (def.distinct) {
        const k = def.distinct(ev);
        if (!k || it.seen.includes(k)) continue;
        it.seen.push(k);
        it.n = it.seen.length;
      } else {
        const inc = def.on(ev);
        if (!inc) continue;
        it.n += inc;
      }
      if (it.n >= def.goal) {
        it.n = def.goal;
        it.done = t;
        done.push({ id: it.id, title: def.title, xp: def.xp, scope: def.scope });
      }
    }
    return done;
  }
  function missionState(p, t = Date.now()) {
    const m = ensureMissions(p, t);
    const view = (it) => ({ ...MISSIONS[it.id], id: it.id, n: it.n, done: it.done });
    return { daily: m.daily.map(view), weekly: m.weekly.map(view), dayEnds: periodEnd('day', t), weekEnds: periodEnd('week', t) };
  }

  // ---------- Collections thématiques ----------
  // slots : chaque case accepte un ou plusieurs modèles (ex. Supra A80 ou A90).
  // rule : N modèles différents découverts qui respectent un test (pays, catégorie, décennie, valeur…).
  const DIFF = { easy: 'Facile', medium: 'Moyenne', hard: 'Difficile', legend: 'Légendaire' };
  // « supercar » d'une décennie : rareté Rare ou plus, sortie pendant cette décennie
  const decade = (from) => (c) => P.CONFIG.rarity[c.rarity].order >= P.CONFIG.rarity.R.order && (() => { const y = P.parseYears(c.years); return y && y[0] >= from && y[0] < from + 10; })();
  const COLLECTIONS = [
    { id: 'tour-de-france', icon: '🥖', name: 'Tour de France', desc: 'Les voitures qu\'on croise partout en France.', diff: 'easy', xp: 100, slots: [['renault-clio-2', 'renault-clio-3', 'renault-clio-4', 'renault-clio-5'], ['peugeot-206', 'peugeot-207', 'peugeot-208'], ['citroen-c3'], ['renault-twingo'], ['dacia-sandero'], ['peugeot-3008', 'peugeot-2008']] },
    { id: 'american-muscle', icon: '💪', name: 'Muscle cars américaines', desc: 'Les quatre muscle cars incontournables.', diff: 'medium', xp: 250, slots: [['ford-mustang', 'ford-mustang-shelby'], ['chevrolet-camaro'], ['dodge-challenger'], ['chevrolet-corvette', 'chevrolet-corvette-c8']] },
    { id: 'italian-icons', icon: '🇮🇹', name: 'Icônes italiennes', desc: '10 modèles italiens différents.', diff: 'medium', xp: 300, rule: { count: 10, test: (c) => c.country === 'it' } },
    { id: 'german-engineering', icon: '🇩🇪', name: 'Ingénierie allemande', desc: '15 modèles allemands différents.', diff: 'medium', xp: 300, rule: { count: 15, test: (c) => c.country === 'de' } },
    { id: 'british-luxury', icon: '🇬🇧', name: 'Luxe britannique', desc: '5 modèles Rolls-Royce, Bentley ou Aston Martin.', diff: 'medium', xp: 300, rule: { count: 5, test: (c) => ['rollsroyce', 'bentley', 'astonmartin'].includes(c.brand) } },
    { id: 'japanese-heroes', icon: '🗾', name: 'Héroïnes japonaises', desc: '6 sportives JDM différentes.', diff: 'hard', xp: 400, rule: { count: 6, test: (c) => c.cat === 'jdm' } },
    { id: 'jdm-legends', icon: '⛩️', name: 'Légendes JDM', desc: 'Supra, Skyline GT-R, RX-7 et NSX.', diff: 'hard', xp: 500, slots: [['toyota-supra-mk4', 'toyota-gr-supra'], ['nissan-skyline-gtr'], ['mazda-rx7'], ['honda-nsx-na1', 'honda-nsx-nc1', 'acura-nsx']] },
    { id: 'french-performance', icon: '🇫🇷', name: 'Sportives françaises', desc: 'Les sportives françaises de légende.', diff: 'hard', xp: 400, slots: [['alpine-a110', 'alpine-a110-berlinette'], ['renault-megane-rs'], ['peugeot-205-gti', 'peugeot-205-t16'], ['renault-5-turbo'], ['renault-clio-v6']] },
    { id: 'james-bond', icon: '🍸', name: 'James Bond', desc: 'Les Aston Martin de 007.', diff: 'hard', xp: 500, slots: [['aston-db5'], ['aston-dbs'], ['aston-vantage']] },
    { id: 'bmw-m-legends', icon: 'Ⓜ️', name: 'Légendes BMW M', desc: 'M1, M3 E30, M3 et M5.', diff: 'hard', xp: 500, slots: [['bmw-m1'], ['bmw-m3-e30'], ['bmw-m3'], ['bmw-m5']] },
    { id: 'porsche-evolution', icon: '🏁', name: 'L\'évolution de la 911', desc: 'Six visages de la 911.', diff: 'hard', xp: 600, slots: [['porsche-911-classic'], ['porsche-911'], ['porsche-911-turbo'], ['porsche-911-gt3'], ['porsche-911-gt3-rs'], ['porsche-911-gt2-rs']] },
    { id: 'lamborghini-v12', icon: '🐂', name: 'Lamborghini V12', desc: 'Countach, Diablo, Murciélago, Aventador et Revuelto.', diff: 'legend', xp: 800, slots: [['lamborghini-countach'], ['lamborghini-diablo'], ['lamborghini-murcielago'], ['lamborghini-aventador', 'lamborghini-aventador-svj'], ['lamborghini-revuelto']] },
    { id: 'ferrari-legends', icon: '🐎', name: 'Légendes Ferrari', desc: 'F40, F50, Enzo et LaFerrari.', diff: 'legend', xp: 1000, slots: [['ferrari-f40'], ['ferrari-f50'], ['ferrari-enzo'], ['ferrari-laferrari', 'ferrari-laferrari-aperta']] },
    { id: 'holy-trinity', icon: '👑', name: 'La Sainte Trinité', desc: 'LaFerrari, McLaren P1 et Porsche 918 Spyder.', diff: 'legend', xp: 1000, slots: [['ferrari-laferrari', 'ferrari-laferrari-aperta'], ['mclaren-p1'], ['porsche-918']] },
    { id: 'mclaren-ultimate', icon: '🧡', name: 'McLaren Ultimate Series', desc: 'F1, P1, Senna et Speedtail.', diff: 'legend', xp: 1000, slots: [['mclaren-f1'], ['mclaren-p1'], ['mclaren-senna'], ['mclaren-speedtail']] },
    { id: 'electric', icon: '⚡', name: 'Électriques sportives', desc: '4 électriques sportives différentes.', diff: 'hard', xp: 400, rule: { count: 4, test: (c) => c.cat === 'ev' } },
    { id: 'super-80s', icon: '📼', name: 'Supercars des années 1980', desc: '3 voitures rares (ou mieux) sorties dans les années 1980.', diff: 'legend', xp: 600, rule: { count: 3, test: decade(1980) } },
    { id: 'super-90s', icon: '💿', name: 'Supercars des années 1990', desc: '3 voitures rares (ou mieux) sorties dans les années 1990.', diff: 'legend', xp: 600, rule: { count: 3, test: decade(1990) } },
    { id: 'super-00s', icon: '📱', name: 'Supercars des années 2000', desc: '3 voitures rares (ou mieux) sorties dans les années 2000.', diff: 'hard', xp: 400, rule: { count: 3, test: decade(2000) } },
    { id: 'super-10s', icon: '🏎️', name: 'Supercars des années 2010', desc: '5 voitures rares (ou mieux) sorties dans les années 2010.', diff: 'hard', xp: 400, rule: { count: 5, test: decade(2010) } },
    { id: 'super-20s', icon: '🚀', name: 'Supercars des années 2020', desc: '5 voitures rares (ou mieux) sorties depuis 2020.', diff: 'hard', xp: 400, rule: { count: 5, test: decade(2020) } },
    { id: 'millionaires', icon: '💎', name: 'Le club des millionnaires', desc: '10 modèles différents estimés à plus d\'un million d\'euros.', diff: 'legend', xp: 1500, rule: { count: 10, test: (c, d) => (d.bestValue || 0) >= 1e6 } },
  ];
  // Avancement de chaque collection d'après les découvertes du profil
  function collectionState(p) {
    const byId = (id) => CARDEX.CARS.find((c) => c.id === id);
    return COLLECTIONS.map((col) => {
      let n, goal, items;
      if (col.slots) {
        items = col.slots.map((ids) => { const hit = ids.find((id) => p.discoveries[id]); const c = byId(hit || ids[0]); return { id: c ? c.id : ids[0], name: c ? c.name : ids[0], found: !!hit }; });
        n = items.filter((x) => x.found).length; goal = items.length;
      } else {
        const got = CARDEX.CARS.filter((c) => p.discoveries[c.id] && col.rule.test(c, p.discoveries[c.id]));
        n = Math.min(got.length, col.rule.count); goal = col.rule.count;
        items = got.slice(0, 12).map((c) => ({ id: c.id, name: c.name, found: true }));
      }
      return { ...col, n, goal, items, done: (p.collections || {})[col.id] || 0, complete: n >= goal };
    });
  }
  // Collections terminées depuis le dernier passage : une seule récompense chacune
  function checkCollections(p, t = Date.now()) {
    if (!p.collections || typeof p.collections !== 'object') p.collections = {};
    const out = [];
    for (const c of collectionState(p)) {
      if (!c.complete || p.collections[c.id]) continue;
      p.collections[c.id] = t;
      out.push({ type: 'collection', id: c.id, name: c.name, icon: c.icon, xp: c.xp, ...P.addXp(p, c.xp) });
    }
    return out;
  }

  // ---------- Défi du jour ----------
  // Même destination, même point de départ, même thème et même durée pour tous les joueurs ce jour-là
  // (tiré au sort à partir de la date). Une seule tentative officielle par jour, enregistrée sur l'appareil.
  const DAILY_THEMES = ['color:rouge', 'color:jaune', 'color:bleu', 'color:blanc', 'color:noir', 'color:gris', 'country:it', 'country:de', 'country:jp', 'country:us', 'country:gb', 'country:fr', 'body:cabriolet', 'body:suv', 'body:coupe', 'body:break', 'era:old', 'era:new', 'cat:sport', 'cat:luxe', 'rarity:R', 'value:100000'];
  const DAILY_MS = [180000, 240000, 300000];
  const DAILY_POINTS = { C: 10, K: 20, U: 35, R: 60, E: 100, L: 200, M: 400 };
  function dailyChallenge(day, spots) {
    const r = rng(`daily|${day}`);
    const list = (spots || []).filter((s) => s && !s.world && Array.isArray(s.points) && s.points.length);
    const spot = list.length ? list[Math.floor(r() * list.length)] : null;
    return {
      day,
      seed: `daily|${day}`,
      spot: spot ? spot.id : '',
      point: spot ? Math.floor(r() * spot.points.length) : 0,
      heading: Math.round(r() * 360),
      theme: DAILY_THEMES[Math.floor(r() * DAILY_THEMES.length)],
      ms: DAILY_MS[Math.floor(r() * DAILY_MS.length)],
    };
  }
  // Score des photos gardées : points selon la rareté, ×2 si la voiture colle au thème, un modèle ne compte qu'une fois
  function dailyScore(cars, theme) {
    const seen = new Set();
    const rows = (cars || []).map((car) => {
      const f = facts(car);
      if (!f) return { label: car && car.label || '', pts: 0, why: 'non reconnue' };
      const k = f.id || f.name.toLowerCase();
      if (seen.has(k)) return { label: f.name, pts: 0, why: 'déjà comptée' };
      seen.add(k);
      const base = DAILY_POINTS[f.rarity] || DAILY_POINTS.C;
      const bonus = meets(theme, f);
      return { label: f.name, rarity: f.rarity, base, bonus, pts: bonus ? base * 2 : base };
    });
    return { total: rows.reduce((t, x) => t + x.pts, 0), rows };
  }
  function dailyOf(p) {
    const d = p.daily && typeof p.daily === 'object' ? p.daily : (p.daily = {});
    if (!d.days || typeof d.days !== 'object') d.days = {};
    return d;
  }
  const dayBefore = (day) => { const [y, m, dd] = String(day).split('-').map(Number); return dayKey(new Date(y, m - 1, dd - 1)); };
  // Lancement : la première partie du jour est la tentative officielle (même si on l'abandonne)
  function dailyBegin(p, day, t = Date.now()) {
    const d = dailyOf(p);
    if (d.days[day]) return false;
    d.days[day] = { score: null, started: t };
    const keys = Object.keys(d.days).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - 60))) delete d.days[k];
    return true;
  }
  function dailyFinish(p, day, score, t = Date.now()) {
    const d = dailyOf(p);
    const e = d.days[day];
    if (!e || e.score != null) return null;
    e.score = Math.max(0, Math.round(+score || 0));
    e.at = t;
    const record = e.score > (d.best || 0);
    d.best = Math.max(d.best || 0, e.score);
    d.streak = d.last === dayBefore(day) ? (d.streak || 0) + 1 : 1;
    d.bestStreak = Math.max(d.bestStreak || 0, d.streak);
    d.last = day;
    const xp = Math.min(200, 20 + Math.round(e.score / 10));
    return { score: e.score, record, streak: d.streak, xp, ...(P ? P.addXp(p, xp) : {}) };
  }

  // ---------- Contrats ----------
  // Des commandes de clients (fictifs) : une photo précise à livrer, parfois dans une ville donnée ou avec une note
  // minimale du jury IA. 3 offres tous les 3 jours, les mêmes pour tous ; on en accepte 2 au plus à la fois.
  const CONTRACT_DAYS = 3;
  const CONTRACT_MAX = 2;
  const CLIENTS = [
    ['🏖️', 'Agence de location de luxe'], ['📰', 'Magazine automobile'], ['🧐', 'Collectionneur privé'], ['🏢', 'Concession premium'],
    ['🗾', 'Blog JDM'], ['🎬', 'Société de production'], ['📸', 'Banque d\'images'], ['🏁', 'Club de passionnés'], ['🛞', 'Marque de pneus'],
  ];
  const CONTRACT_COMBOS = [
    ['color:rouge', 'country:it'], ['color:jaune', 'cat:super'], ['color:noir', 'cat:suv'], ['color:blanc', 'country:de'], ['color:bleu', 'country:fr'],
    ['color:vert', 'country:gb'], ['body:cabriolet', 'country:de'], ['body:cabriolet', 'country:it'], ['body:coupe', 'country:jp'], ['body:pickup', 'country:us'],
    ['era:old', 'country:de'], ['era:old', 'country:it'], ['color:orange', 'cat:sport'], ['color:gris', 'country:gb'], ['cat:muscle', 'color:noir'],
  ];
  const CONTRACT_REPORTS = [
    ['rarity:R', 'monaco'], ['rarity:R', 'dubai'], ['rarity:R', 'london'], ['rarity:E', 'monaco'], ['rarity:E', 'dubai'], ['rarity:R', 'tokyo'],
    ['value:200000', 'geneve'], ['value:200000', 'cannes'], ['value:150000', 'miami'], ['value:150000', 'losangeles'], ['rarity:R', 'munich'],
  ];
  const CONTRACT_COVERS = ['brand:ferrari', 'brand:porsche', 'brand:lamborghini', 'brand:mercedes', 'brand:bmw', 'brand:audi', 'cat:jdm', 'cat:super', 'cat:gt', 'cat:luxe', 'cat:classic', 'body:cabriolet'];
  const DAY = 86400000;
  const localDays = (t) => { const d = new Date(t); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
  function contractPeriod(t = Date.now()) {
    const n = Math.floor(localDays(t) / CONTRACT_DAYS);
    const e = new Date((n + 1) * CONTRACT_DAYS * DAY); // minuit local du premier jour de la période suivante
    return { key: `c${n}`, end: new Date(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate()).getTime() };
  }
  function contractOffers(key) {
    const r = rng(`contracts|${key}`);
    const at = (list) => list[Math.floor(r() * list.length)];
    const clients = shuffle(CLIENTS, r);
    const out = [];
    // 1. commande précise : un modèle dans une ville
    const diff = r() < 0.65 ? 'normal' : 'expert';
    const [target, spots] = at(WANTED[diff].targets.filter(([id]) => criterion(id)));
    out.push({ kind: 'model', req: [target], spot: at(spots), xp: diff === 'expert' ? 400 : 250 });
    // 2. shooting thématique (deux critères, où tu veux) ou reportage (rareté dans une ville)
    if (r() < 0.5) out.push({ kind: 'combo', req: at(CONTRACT_COMBOS), xp: 150 });
    else { const [c, sp] = at(CONTRACT_REPORTS); out.push({ kind: 'report', req: [c], spot: sp, xp: 200 }); }
    // 3. couverture : une marque ou un type, avec une belle note du jury IA
    out.push({ kind: 'cover', req: [at(CONTRACT_COVERS)], jury: at([70, 75, 80]), xp: 250 });
    return out.map((o, i) => ({ ...o, id: `${key}-${i}`, client: clients[i][1], icon: clients[i][0], req: o.req.filter((x) => criterion(x)) }));
  }
  function contractsOf(p, t) {
    const per = contractPeriod(t);
    const c = p.contracts && typeof p.contracts === 'object' ? p.contracts : (p.contracts = {});
    if (c.key !== per.key) { c.key = per.key; c.active = []; c.done = {}; }
    if (!Array.isArray(c.active)) c.active = [];
    if (!c.done || typeof c.done !== 'object') c.done = {};
    return { c, per };
  }
  function contractState(p, t = Date.now()) {
    const { c, per } = contractsOf(p, t);
    const offers = contractOffers(per.key).map((o) => ({ ...o, status: c.done[o.id] ? 'done' : c.active.includes(o.id) ? 'active' : 'open' }));
    return { key: per.key, end: per.end, offers, active: c.active.length, max: CONTRACT_MAX };
  }
  function contractAccept(p, id, t = Date.now()) {
    const { c, per } = contractsOf(p, t);
    if (!contractOffers(per.key).some((o) => o.id === id) || c.done[id] || c.active.includes(id) || c.active.length >= CONTRACT_MAX) return false;
    c.active.push(id);
    return true;
  }
  function contractDrop(p, id, t = Date.now()) {
    const { c } = contractsOf(p, t);
    const n = c.active.length;
    c.active = c.active.filter((x) => x !== id);
    return c.active.length < n;
  }
  // Une photo gardée et reconnue (ev.type 'shot') ou notée par le jury (ev.type 'jury', avec ev.score) peut livrer un contrat accepté
  function contractEvent(p, ev, t = Date.now()) {
    if (!ev || (ev.type !== 'shot' && ev.type !== 'jury')) return [];
    const { c, per } = contractsOf(p, t);
    const f = ev.f || facts(ev.car);
    if (!f) return [];
    const done = [];
    for (const o of contractOffers(per.key)) {
      if (!c.active.includes(o.id) || c.done[o.id]) continue;
      if (o.spot && ev.city !== o.spot) continue;
      if (!o.req.every((x) => meets(x, f))) continue;
      if (o.jury ? !(ev.type === 'jury' && +ev.score >= o.jury) : ev.type !== 'shot') continue;
      c.done[o.id] = t;
      c.active = c.active.filter((x) => x !== o.id);
      done.push({ ...o, label: f.name });
    }
    return done;
  }

  // ---------- Bingo et Wanted en duel ----------
  // Même grille / même cible pour les deux joueurs (graine = code du salon + manche)
  const DUEL_BROAD = ['country:de', 'country:jp', 'country:it', 'body:suv', 'body:cabriolet', 'color:rouge', 'color:bleu', 'cat:sport', 'value:100000', 'rarity:U'];
  function duelWantedPick(spotId, seed) {
    const near = [...WANTED.easy.targets, ...WANTED.normal.targets].filter(([id, spots]) => spots.includes(spotId) && criterion(id)).map(([id]) => id);
    const list = near.length >= 2 ? near : [...near, ...DUEL_BROAD];
    const r = rng(`duel-wanted|${seed}`);
    return list[Math.floor(r() * list.length)];
  }
  const duelBingoScore = (grid) => { const st = bingoState(grid); return st.filled * 10 + st.lines * 30; };
  const duelWantedScore = (foundLeftMs) => (foundLeftMs == null ? 0 : 100 + Math.max(0, Math.floor(foundLeftMs / 1000)));

  const api = { COLORS, BODIES, COUNTRY_ADJ, LOCAL_EASY, facts, criterion, meets, rng, shuffle, BINGO_VARIANTS, BINGO_GOALS, bingoGrid, bingoSwap, bingoLines, bingoState, bingoWon, bingoApply, bingoFastEnough, bingoFastHits, WANTED, wantedPick, wantedHints, wantedMatch, MISSIONS, dayKey, weekKey, periodEnd, ensureMissions, missionEvent, missionState, DIFF, COLLECTIONS, collectionState, checkCollections, DAILY_THEMES, DAILY_POINTS, dailyChallenge, dailyScore, dailyBegin, dailyFinish, dayBefore, CONTRACT_MAX, contractPeriod, contractOffers, contractState, contractAccept, contractDrop, contractEvent, duelWantedPick, duelBingoScore, duelWantedScore };
  root.MODES = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
