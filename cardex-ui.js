// =====================================================================
//  SUPERSPOT — Interface du CarDex, du profil et des découvertes
//  S'appuie sur cars.js (catalogue), progress.js (règles) et les outils de game.js ($, el, esc, show…).
// =====================================================================
const PROFILE_STORAGE = 'superspot.profile';
const P = window.PROGRESS;
const CX = window.CARDEX;
let profile = loadProfile();

function loadProfile() {
  try { const p = P.migrate(JSON.parse(localStorage.getItem(PROFILE_STORAGE) || 'null')); P.adoptCustom(p); return p; } catch (e) {
    console.warn('Profil illisible, on repart d\'un profil neuf (l\'ancien est gardé de côté)', e);
    try { localStorage.setItem(PROFILE_STORAGE + '.corrupt', localStorage.getItem(PROFILE_STORAGE) || ''); } catch (e2) { /* rien */ }
    return P.newProfile();
  }
}
// Après chaque progrès : trophées éventuellement débloqués, puis sauvegarde
function afterProgress() {
  if (!state.demo && window.MODES) for (const ev of window.MODES.checkCollections(profile)) queueReveal(ev);
  for (const ev of P.checkTrophies(profile)) queueReveal(ev);
  saveProfile();
}
function saveProfile() {
  try { localStorage.setItem(PROFILE_STORAGE, JSON.stringify(profile)); } catch (e) { console.warn('Sauvegarde du profil impossible', e); }
  renderProfileStrip();
  if (window.CLOUD) window.CLOUD.schedulePush();
}
const rarityOf = (r) => P.CONFIG.rarity[r];
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const countryName = (cc) => { try { return new Intl.DisplayNames([LANG], { type: 'region' }).of(cc.toUpperCase()); } catch (e) { return cc.toUpperCase(); } };
const fmtDate = (t) => new Date(t).toLocaleDateString(LOC, { day: 'numeric', month: 'short', year: 'numeric' });
const panoLink = (s) => (s.pano ? `https://www.google.com/maps/@?api=1&map_action=pano&pano=${encodeURIComponent(s.pano)}` : s.ll ? `https://www.google.com/maps/search/?api=1&query=${s.ll[0]},${s.ll[1]}` : '');

// Silhouette maison (pas d'image sous droits) : coupé vu de profil
const CAR_SVG = '<svg viewBox="0 0 120 44" aria-hidden="true"><path d="M6 32c0-5 3-8 9-9l16-3 14-9c3-2 7-3 11-3h18c5 0 9 2 13 5l9 7 12 2c5 1 7 4 7 8v4c0 2-1 3-3 3h-7a11 11 0 0 0-21 0H39a11 11 0 0 0-21 0H9c-2 0-3-1-3-3z"/><circle cx="28.5" cy="35" r="8"/><circle cx="91.5" cy="35" r="8"/></svg>';

const CUP_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 6h28v6h10v6c0 8-6 14-13 15a14 14 0 0 1-8 7v7h9v7H20v-7h9v-7a14 14 0 0 1-8-7C14 32 8 26 8 18v-6h10zm-4 12c0 4 3 8 6 9V18zm36 0h-6v9c3-1 6-5 6-9z"/></svg>';

// ---------------------------------------------------------------------
//  Photos des modèles : Wikipédia (images sous licence libre uniquement), chargées à l'affichage et gardées en cache
// ---------------------------------------------------------------------
const CARIMG_STORAGE = 'superspot.carimg';
const carImgCache = (() => { try { return JSON.parse(localStorage.getItem(CARIMG_STORAGE) || '{}'); } catch (e) { return {}; } })();
const carImgPending = new Map();
let carImgActive = 0;
const carImgQueue = [];
function saveCarImgCache() { try { localStorage.setItem(CARIMG_STORAGE, JSON.stringify(carImgCache)); } catch (e) { /* plein : tant pis */ } }
// Recherche de l'article Wikipédia du modèle ; pageimages ne renvoie que des images libres (pilicense=free par défaut)
// Photo choisie et vérifiée à la main (fichier Wikimedia, car.img) : pas de recherche
const fileThumb = (f) => `https://en.wikipedia.org/wiki/Special:FilePath/${encodeURIComponent(f)}?width=480`;
// Voitures ajoutées par l'IA dont le nom seul mène à un autre modèle (même nom, autre époque)
const AI_IMG = [
  { key: 'citroenami', from: 2020, img: '2021_Citroen_Ami.jpg', wiki: 'Citroën Ami (electric vehicle)' },
  // sinon : Oldsmobile Eighty-Eight berline des années 1990 (photo de l'article « Oldsmobile 88 »)
  { key: 'oldsmobilesuper88convertible', from: 1951, to: 1956, img: '1956 Oldsmobile Super 88 Convertible Coupe (42215164655) (cropped).jpg', wiki: 'Oldsmobile 88' },
];
function carImage(car) {
  if (car.ai && !car.img) {
    const k = CX.key(`${car.brandName} ${car.model}`), y = parseInt(String(car.years || '').match(/\d{4}/), 10);
    const hit = AI_IMG.find((a) => a.key === k && y >= a.from && !(y > a.to));
    if (hit) return Promise.resolve({ u: fileThumb(hit.img), f: hit.img, p: hit.wiki });
  }
  if (car.img) return Promise.resolve({ u: fileThumb(car.img), f: car.img, p: car.wiki || '' });
  const c = carImgCache[car.id];
  if (c && (c.u || Date.now() - c.t < 7 * 864e5)) return Promise.resolve(c.u ? c : null); // échec : on réessaie après 7 jours
  if (carImgPending.has(car.id)) return carImgPending.get(car.id);
  const p = new Promise((resolve) => carImgQueue.push({ car, resolve }));
  carImgPending.set(car.id, p);
  pumpCarImg();
  return p;
}
function pumpCarImg() {
  while (carImgActive < 4 && carImgQueue.length) {
    const { car, resolve } = carImgQueue.shift();
    carImgActive++;
    const q = car.wiki || `${car.brandName} ${car.model.replace(/\(.*?\)/g, '')}`.trim();
    const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=1&gsrnamespace=0&prop=pageimages&piprop=thumbnail%7Cname&pithumbsize=480`;
    fetch(url).then((r) => r.json()).then((d) => {
      const page = Object.values((d.query && d.query.pages) || {})[0];
      const res = page && page.thumbnail ? { u: page.thumbnail.source, p: page.title, f: page.pageimage, t: Date.now() } : { t: Date.now() };
      carImgCache[car.id] = res;
      saveCarImgCache();
      resolve(res.u ? res : null);
    }).catch(() => resolve(null)).finally(() => { carImgActive--; carImgPending.delete(car.id); pumpCarImg(); });
  }
}
// Précharge les miniatures connues par petits lots, sans bloquer le jeu.
const carThumbReady = new Set(), carThumbPending = new Map(), carWarmAttempted = new Set();
let carWarmRunning = false, carWarmTimer = 0;
function warmThumb(url) {
  if(carThumbReady.has(url)) return Promise.resolve(true);
  if(carThumbPending.has(url)) return carThumbPending.get(url);
  const p = new Promise(resolve => {
    const img = new Image(); let done=false;
    const finish=ok=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;if(ok)carThumbReady.add(url);resolve(ok);};
    const timer=setTimeout(()=>{finish(false);img.removeAttribute('src');},12000);
    img.onload=()=>finish(true);img.onerror=()=>finish(false);
    img.referrerPolicy='no-referrer';img.fetchPriority='low';img.src=url;
  }).finally(()=>carThumbPending.delete(url));
  carThumbPending.set(url,p);return p;
}
function scheduleCarWarm(delay=1500) {
  if(carWarmRunning||carWarmTimer)return;
  carWarmTimer=setTimeout(()=>{carWarmTimer=0;warmCarBatch();},delay);
}
async function warmCarBatch(){
  if(carWarmRunning)return;
  if(document.hidden||navigator.connection?.saveData||/^(slow-2g|2g)$/.test(navigator.connection?.effectiveType||''))return;
  // Priorité aux découvertes, puis aux images dont le fichier ou l'URL est déjà connu.
  // Les références manquantes sont recherchées à l'ouverture du CarDex, pas en masse.
  const list=CX.CARS.filter(c=>!carWarmAttempted.has(c.id)&&(c.img||carImgCache[c.id]?.u||profile.discoveries[c.id]))
    .sort((a,b)=>Number(!!profile.discoveries[b.id])-Number(!!profile.discoveries[a.id]));
  if(!list.length)return;
  if(!$('#screen-cardex').classList.contains('active')&&$('#screen-game').classList.contains('active')){scheduleCarWarm(4000);return;}
  carWarmRunning=true;
  try{await Promise.all(list.slice(0,4).map(async car=>{carWarmAttempted.add(car.id);try{const ref=await carImage(car);if(ref?.u)await warmThumb(ref.u);}catch{}}));}
  finally{carWarmRunning=false;scheduleCarWarm(700);}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleCarWarm();});
// Remplace la silhouette d'une carte par la photo quand la carte devient visible
const carImgObserver = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    carImgObserver.unobserve(e.target);
    fillCarImg(e.target);
  }
}, { rootMargin: '200px' }) : null;
function fillCarImg(slot) {
  const car = CX.CARS.find((c) => c.id === slot.dataset.car);
  if (!car) return;
  carImage(car).then((r) => {
    if (!r || !slot.isConnected) return;
    const img = new Image();
    img.alt = car.name;
    img.loading = 'eager';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => { carThumbReady.add(r.u); slot.classList.add('has-photo'); };
    img.src = r.u;
    slot.prepend(img);
  });
}
function watchCarImg(slot) { const car=CX.CARS.find(c=>c.id===slot.dataset.car);const url=car?.img?fileThumb(car.img):carImgCache[car?.id]?.u;if(url&&carThumbReady.has(url))fillCarImg(slot);else if(carImgObserver)carImgObserver.observe(slot);else fillCarImg(slot); }
// Crédit de la photo (auteur et licence lus sur Wikimedia Commons)
async function carImgCredit(car, box) {
  const r = await carImage(car);
  if (!r || !r.f) return;
  const file = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(r.f)}`;
  box.innerHTML = `Photo : <a href="${file}" target="_blank" rel="noopener">Wikimedia Commons</a>${r.p ? ` · article <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(r.p)}" target="_blank" rel="noopener">${esc(r.p)}</a>` : ''}`;
  try {
    const d = await (await fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&titles=File:${encodeURIComponent(r.f)}&prop=imageinfo&iiprop=extmetadata`)).json();
    const meta = ((Object.values(d.query.pages)[0].imageinfo || [])[0] || {}).extmetadata || {};
    const strip = (h) => { const t = document.createElement('div'); t.innerHTML = h || ''; return t.textContent.trim().slice(0, 80); };
    const who = strip(meta.Artist && meta.Artist.value), lic = strip(meta.LicenseShortName && meta.LicenseShortName.value);
    if (who || lic) box.innerHTML = `Photo : ${esc(who || 'auteur inconnu')}${lic ? `, <a href="${file}" target="_blank" rel="noopener">${esc(lic)}</a>` : ''} (Wikimedia Commons)`;
  } catch (e) { /* le lien vers Commons suffit */ }
}

// ---------------------------------------------------------------------
//  Récompenses de fin de partie
// ---------------------------------------------------------------------
function cityKeyOf(shot) {
  const spot = spotById(shot.spotId);
  return spot.world ? `w:${normTxt(spot.place + ' ' + spot.name)}` : spot.id;
}
function progressAfterGame(shots, gameKey) {
  if (state.demo || !shots || !shots.length) return;
  trackIdentifications(shots);
  const g = P.rewardGame(profile, gameKey || shots.map((s) => s.id).join('+'), { cityKey: cityKeyOf(shots[0]), cityName: shots[0].city, cityPlace: shots[0].place, world: !!spotById(shots[0].spotId).world });
  if (g) {
    queueReveal({ type: 'game', xp: g.xp, newCity: g.newCity, city: shots[0].city, levelUp: g.levelUp });
    missionsOn({ type: 'game', city: cityKeyOf(shots[0]), kind: state.live ? 'duel' : state.bingo ? 'bingo' : state.wanted ? 'wanted' : state.daily ? 'daily' : state.gameTimed ? 'timed' : 'solo' });
  }
  for (const s of shots) { s.kept = true; registerKept(s); }
  afterProgress();
}
// Une photo gardée entre dans le CarDex dès que Gemini a fini (identification rapide ignorée : on attend la précise)
function registerKept(shot) {
  if (state.demo || !shot.kept || !shot.car || shot.car.status === 'pending') return;
  const c = shot.car;
  if (c.status !== 'ok' || c.src !== 'gemini' || c.quick) return;
  const ev = P.registerShot(profile, { id: shot.id, car: c, pano: shot.pano, ll: shot.ll, addr: shot.addr, city: shot.city, place: shot.place, t: Date.now() });
  if (ev.type === 'new' || ev.type === 'repeat' || ev.type === 'other') { if (ev.car) carImage(ev.car); queueReveal(ev); }
  if (ev.type === 'new' || ev.type === 'repeat' || ev.type === 'other' || ev.type === 'other-repeat') missionsOn({ type: 'shot', car: c, isNew: ev.type === 'new', city: cityKeyOf(shot) });
  else if (ev.type === 'dup') toast(`${ev.car.name} : déjà photographiée ici, pas de nouvelle découverte.`, 3000);
  if (ev.type !== 'skip') afterProgress();
}
// Note du jury IA sur une photo gardée : records, XP, trophées. Renvoie de quoi afficher le record.
function progressOnJury(shot, jury) {
  if (state.demo || !shot.kept) return null;
  const c = shot.car && shot.car.status === 'ok' && shot.car.src === 'gemini' ? P.matchCar(shot.car) : null;
  const r = P.recordScore(profile, shot.id, jury, c && c.car && profile.discoveries[c.car.id] ? c.car.id : null);
  if (!r) return null;
  if (r.xp) queueReveal({ type: 'photo', xp: r.xp, score: jury.total, levelUp: r.levelUp });
  missionsOn({ type: 'jury', score: jury.total, car: shot.car && shot.car.status === 'ok' && shot.car.src === 'gemini' ? shot.car : null, city: cityKeyOf(shot) });
  afterProgress();
  return r;
}
// Chaque cliché compte pour les trophées de photographie (pas en démo)
function progressOnShot() {
  if (state.demo) return;
  profile.stats.shots++;
  afterProgress();
}
function progressAfterDuel(code, won, opponent) {
  if (state.demo) return;
  const r = P.rewardDuel(profile, code, won, opponent);
  if (!r) return;
  queueReveal({ type: 'duel', xp: r.xp, won, levelUp: r.levelUp });
  missionsOn({ type: 'duel', won });
  afterProgress();
}

// Missions : un événement de jeu les fait avancer ; une mission accomplie rapporte son XP tout de suite
function missionsOn(ev) {
  if (state.demo || !window.MODES) return;
  for (const m of window.MODES.missionEvent(profile, ev)) {
    const r = P.addXp(profile, m.xp);
    profile.stats.missions++;
    queueReveal({ type: 'mission', title: m.title, scope: m.scope, xp: m.xp, levelUp: r.levelUp });
  }
  // contrats acceptés : une photo gardée (ou notée par le jury) peut livrer la commande
  for (const o of window.MODES.contractEvent(profile, ev)) {
    const r = P.addXp(profile, o.xp);
    profile.stats.contracts = (profile.stats.contracts || 0) + 1;
    queueReveal({ type: 'contract', client: o.client, icon: o.icon, label: o.label, xp: o.xp, levelUp: r.levelUp });
  }
  if (typeof renderContractStrip === 'function') renderContractStrip();
}

// ---------------------------------------------------------------------
//  Animation de découverte (file d'attente, touche ou clic pour passer)
// ---------------------------------------------------------------------
const revealQueue = [];
let waitingForCar = false;
let pendingCars = null;

// Suivre uniquement les analyses déjà lancées pour les photos gardées.
function trackIdentifications(shots) {
  const tasks = shots.filter(s => s.car?.status === 'pending').map(s => identificationTasks.get(s)).filter(Boolean);
  const batch = pendingCars = tasks.length ? Promise.allSettled(tasks) : null;
  pendingCars?.then(() => {
    if (pendingCars !== batch) return;
    pendingCars = null;
    if (waitingForCar) nextReveal();
  });
}

function queueReveal(ev) {
  revealQueue.push(ev);
  if ($('#reveal').hidden || waitingForCar) nextReveal();
}
function nextReveal() {
  const box = $('#reveal');
  const ev = revealQueue.shift();
  // Un second clic permet de quitter l'attente sans annuler les analyses.
  waitingForCar = !ev && !!pendingCars && !waitingForCar;
  if (!ev && !waitingForCar) {
    box.hidden = true;
    box.className = 'reveal';
    box.replaceChildren();
    return;
  }
  let html, cls = 'reveal';
  if (waitingForCar) {
    html = '<div class="reveal-card small"><p class="reveal-kicker">Identification des voitures…</p></div>';
  } else if (ev.type === 'new') {
    const r = rarityOf(ev.car.rarity);
    cls += ` rar-${ev.car.rarity}`;
    html = `<div class="reveal-card" style="--rar:${r.color}">
      <div class="reveal-flash"></div>${ev.car.rarity === 'L' || ev.car.rarity === 'M' ? '<div class="reveal-rays"></div><div class="reveal-sparks">' + '<i></i>'.repeat(14) + '</div>' : ''}
      <p class="reveal-kicker">${ev.ai ? 'Nouveau modèle ajouté au CarDex' : 'Nouvelle découverte'}</p>
      <div class="reveal-car">${carImgCache[ev.car.id] && carImgCache[ev.car.id].u ? `<img src="${esc(carImgCache[ev.car.id].u)}" alt="" referrerpolicy="no-referrer">` : CAR_SVG}</div>
      <h2>${esc(ev.car.name)}</h2>
      <p class="reveal-rar">${esc(r.name)}${ev.ai ? ' <small>· classée par l\'IA</small>' : ''}</p>
      <p class="reveal-xp">+${ev.xp} XP</p>
      <p class="reveal-dex">${ev.ai ? '✦ Découvertes IA · ' + P.progress(profile, c => c.ai).found : 'Catalogue officiel · ' + P.progress(profile).found + '/' + P.progress(profile).total}</p>
    </div>`;
  } else if (ev.type === 'repeat') {
    html = `<div class="reveal-card small" style="--rar:${rarityOf(ev.car.rarity).color}"><p class="reveal-kicker">Nouvel exemplaire</p><h2>${esc(ev.car.name)}</h2><p class="reveal-xp">+${ev.xp} XP</p></div>`;
  } else if (ev.type === 'other') {
    html = `<div class="reveal-card small"><p class="reveal-kicker">Hors catalogue</p><h2>${esc(ev.label)}</h2><p class="muted small">Ajoutée à « Autres voitures repérées »</p><p class="reveal-xp">+${ev.xp} XP</p></div>`;
  } else if (ev.type === 'game') {
    html = `<div class="reveal-card small"><p class="reveal-kicker">Partie terminée</p>${ev.newCity ? `<h2>Nouvelle destination : ${esc(ev.city)}</h2>` : ''}<p class="reveal-xp">+${ev.xp} XP</p></div>`;
  } else if (ev.type === 'trophy') {
    const tier = P.TIER[ev.trophy.tier];
    cls += ' trophy';
    html = `<div class="reveal-card" style="--rar:${tier.color}"><div class="reveal-flash"></div>
      <p class="reveal-kicker">Trophée ${esc(tier.name)}${ev.trophy.secret ? ' secret' : ''}</p>
      <div class="trophy-cup">${CUP_SVG}</div>
      <h2>${esc(ev.trophy.name)}</h2><p class="muted small">${esc(ev.trophy.desc)}</p><p class="reveal-xp">+${ev.xp} XP</p></div>`;
  } else if (ev.type === 'photo') {
    html = `<div class="reveal-card small"><p class="reveal-kicker">Jury IA</p><h2>${ev.score}/100</h2><p class="muted small">${ev.score >= 90 ? 'Photo exceptionnelle' : 'Très belle photo'}</p><p class="reveal-xp">+${ev.xp} XP</p></div>`;
  } else if (ev.type === 'bingo') {
    html = `<div class="reveal-card small"><p class="reveal-kicker">Car Bingo</p><h2>${ev.won ? (ev.full ? 'Carton plein !' : 'BINGO !') : `${ev.filled}/${ev.total} cases`}</h2><p class="reveal-xp">+${ev.xp} XP</p></div>`;
  } else if (ev.type === 'collection') {
    cls += ' trophy';
    html = `<div class="reveal-card" style="--rar:#ffc21a"><div class="reveal-flash"></div><p class="reveal-kicker">Collection terminée</p><div class="col-big">${esc(ev.icon)}</div><h2>${esc(ev.name)}</h2><p class="reveal-xp">+${ev.xp} XP</p></div>`;
  } else if (ev.type === 'mission') {
    html = `<div class="reveal-card small"><p class="reveal-kicker">Mission ${ev.scope === 'week' ? 'de la semaine' : 'du jour'} accomplie</p><h2>${esc(ev.title)}</h2><p class="reveal-xp">+${ev.xp} XP</p></div>`;
  } else if (ev.type === 'wanted') {
    html = `<div class="reveal-card small"><p class="reveal-kicker">Wanted</p><h2>${ev.found ? 'Cible trouvée' : 'Cible manquée'}</h2><p class="muted small">${esc(ev.label)}</p>${ev.xp ? `<p class="reveal-xp">+${ev.xp} XP</p>` : ''}</div>`;
  } else if (ev.type === 'contract') {
    html = `<div class="reveal-card small"><p class="reveal-kicker">Contrat livré</p><h2>${esc(ev.icon)} ${esc(ev.client)}</h2><p class="muted small">${esc(ev.label || '')}</p><p class="reveal-xp">+${ev.xp} XP</p></div>`;
  } else if (ev.type === 'daily') {
    html = `<div class="reveal-card small"><p class="reveal-kicker">Défi du jour</p><h2>${ev.score} pts</h2><p class="muted small">${ev.record ? 'Nouveau record ! · ' : ''}Série : ${ev.streak} jour${ev.streak > 1 ? 's' : ''}</p><p class="reveal-xp">+${ev.xp} XP</p></div>`;
  } else if (ev.type === 'duel') {
    html = `<div class="reveal-card small"><p class="reveal-kicker">${ev.won ? 'Duel gagné' : 'Duel terminé'}</p><p class="reveal-xp">+${ev.xp} XP</p></div>`;
  }
  if (ev?.levelUp) html += `<div class="reveal-level">Niveau ${ev.levelUp} · ${esc(P.titleFor(ev.levelUp))}</div>`;
  if (reducedMotion()) cls += ' still';
  box.className = cls;
  box.innerHTML = html + '<p class="reveal-skip">Touche pour continuer</p>';
  box.hidden = false;
  box.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------
//  Bandeau profil de l'accueil
// ---------------------------------------------------------------------
function renderProfileStrip() {
  const box = $('#profile-strip');
  if (!box) return;
  const li = P.levelInfo(profile.xp);
  const pr = P.progress(profile);
  const max = li.level >= P.CONFIG.maxLevel;
  const left = Math.max(0, li.to - li.xp);
  box.innerHTML = `
    <div class="ps-level"><small>NIV</small><b>${li.level}</b></div>
    <div class="ps-main">
      <div class="ps-title">${esc(li.title)}</div>
      <div class="xpbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(li.pct * 100)}"><i style="width:${Math.round(li.pct * 100)}%"></i></div>
      <div class="ps-xp">${max ? 'Niveau maximum atteint' : `Encore <b>${left.toLocaleString(LOC)} XP</b> avant le niveau ${li.level + 1}`}<span class="ps-total">${li.xp.toLocaleString(LOC)} XP au total</span></div>
    </div>`;
  const cnt = $('#top-dex-count');
  if (cnt) cnt.textContent = `${pr.found}/${pr.total}`;
  renderMissionStrip();
  renderGarageStats();
  renderShowcase();
}

// Chiffres du garage : voiture la plus rare, meilleure note du jury, destinations, duels
function renderGarageStats() {
  const box = $('#garage-stats');
  if (!box) return;
  const st = profile.stats;
  let top = null;
  for (const c of CX.CARS) {
    const d = profile.discoveries[c.id];
    if (!d) continue;
    const o = rarityOf(c.rarity).order;
    if (!top || o > top.o || (o === top.o && (d.bestValue || 0) > (top.v || 0))) top = { c, o, v: d.bestValue || 0 };
  }
  const cities = Object.keys(profile.cities).length;
  const r = top && rarityOf(top.c.rarity);
  box.innerHTML = `
    <button class="gs-tile gs-rare" type="button" ${top ? `data-car="${esc(top.c.id)}" style="--rar:${r.color}"` : 'disabled'}>
      <small>Ta plus rare</small>
      ${top ? `<b>${esc(top.c.name)}</b><em>${esc(r.name)}</em>` : '<b class="gs-none">Aucune voiture pour l\'instant</b>'}
    </button>
    <div class="gs-tile"><small>Note max</small><b>${st.bestScore ? `${st.bestScore}<i>/100</i>` : '–'}</b></div>
    <div class="gs-tile"><small>Villes</small><b>${cities}</b></div>
    <div class="gs-tile"><small>Victoires</small><b>${st.duelWins}<i>/${st.duels}</i></b></div>`;
  const b = box.querySelector('.gs-rare[data-car]');
  if (b) b.addEventListener('click', () => { openCardex(); openCarSheet(b.dataset.car); });
  // statut des cartes de mode (seulement des chiffres réels)
  const chip = (id, txt) => { const e = $('#' + id); if (e) e.innerHTML = txt ? `<span class="daily-badge stat">${txt}</span>` : ''; };
  chip('duel-state', st.duels ? `Victoires : ${st.duelWins}/${st.duels}` : '');
  chip('timed-state', st.timedBest ? `Record : ${fmtClock(st.timedBest)}` : st.timedGames ? `Parties : ${st.timedGames}` : '');
  chip('world-state', st.worldGames ? `Parties : ${st.worldGames}` : '');
  chip('bingo-state', st.bingoGames ? `Bingos : ${st.bingos}/${st.bingoGames}` : '');
  chip('wanted-state', st.wantedGames ? `Trouvés : ${st.wantedFound}/${st.wantedGames}` : '');
  // CarDex de l'en-tête : barre de progression
  const pr = P.progress(profile);
  const dex = $('#btn-cardex');
  if (dex) dex.style.setProperty('--dex-pct', Math.round(pr.pct * 100) + '%');
  // dernières découvertes du CarDex
  const rec = $('#garage-recent');
  if (!rec) return;
  const last = CX.CARS.filter((c) => profile.discoveries[c.id]).sort((a, b) => (profile.discoveries[b.id].last || 0) - (profile.discoveries[a.id].last || 0)).slice(0, 4);
  rec.innerHTML = `<h3 class="gr-h">Dernières découvertes</h3>` + (last.length
    ? last.map((c) => { const rr = rarityOf(c.rarity); return `<button class="gr-item" type="button" data-car="${esc(c.id)}" style="--rar:${rr.color}"><i></i><span><b>${esc(c.name)}</b><em>${esc(rr.name)}</em></span></button>`; }).join('')
    : '<p class="gr-empty">Garde une photo où une voiture est reconnue : elle rejoint ton CarDex et apparaît ici.</p>');
  rec.querySelectorAll('.gr-item').forEach((x) => x.addEventListener('click', () => { openCardex(); openCarSheet(x.dataset.car); }));
}

// Les anciennes observations conservent le lieu, même sans miniature.
function renderSpotHistory() {
  const box = $('#show-spots'), places = $('#show-places');
  if (!box) return;
  const groups = new Map();
  const names = new Map(CX.CARS.map(c => [c.id, c.name]));
  for (const entries of [profile.discoveries, profile.others]) {
    for (const [id, d] of Object.entries(entries || {})) {
      const seen = new Set();
      for (const h of [d.first, ...(d.sightings || []), ...(d.history || [])]) {
        if (!h || (!h.pano && !(Array.isArray(h.ll) && h.ll.length === 2 && h.ll.every(Number.isFinite)))) continue;
        const url = panoLink(h);
        if (seen.has(url)) continue;
        seen.add(url);
        const city = h.city || h.place || 'Google Maps';
        if (!groups.has(city)) groups.set(city, []);
        groups.get(city).push({ url, t: h.t, name: names.get(id) || d.label || d.first?.label || id });
      }
    }
  }
  box.hidden = !groups.size;
  const opened = new Set([...places.querySelectorAll('details[open]')].map(e => e.dataset.city));
  places.replaceChildren();
  for (const city of [...groups.keys()].sort((a,b) => a.localeCompare(b, LOC))) {
    const group = document.createElement('details');
    group.dataset.city = city;
    group.open = opened.has(city);
    const rows = groups.get(city).sort((a,b) => b.t - a.t);
    group.appendChild(el('summary', '', esc(city) + ' (' + rows.length + ')'));
    const list = el('ol', 'sheet-history');
    for (const row of rows) {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = row.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = row.name + (row.t ? ' · ' + fmtDate(row.t) : '') + ' ↗';
      li.appendChild(link);
      list.appendChild(li);
    }
    group.appendChild(list);
    places.appendChild(group);
  }
}

// Vitrine : dernières photos gardées (miniatures enregistrées par game.js en fin de partie)
function renderShowcase() {
  const grid = $('#show-grid');
  if (!grid) return;
  const list = Showcase.read(window.CLOUD?.user?.uid);
  renderSpotHistory();
  $('#show-count').textContent = '';
  if (!list.length) {
    grid.innerHTML = `<div class="show-empty"><svg class="ico"><use href="#i-camera"/></svg><p>Tes photos gardées s'afficheront ici après ta première partie.</p></div>`
      + '<div class="show-slot"></div>'.repeat(3);
    return;
  }
  grid.innerHTML = '';
  for (const it of list.slice(0, 8)) {
    const f = el('figure', 'show-item');
    const img = new Image();
    img.src = it.img; img.alt = it.car || it.city; img.loading = 'lazy'; img.decoding = 'async';
    f.appendChild(img);
    f.appendChild(el('figcaption', '', `${it.car ? `<b>${esc(String(it.car).replace(/\s*\?$/, ''))}</b>` : ''}<span>${it.addr ? `${esc(it.addr)}, ` : ''}${esc(it.city)}${it.at ? ` · ${new Date(it.at).toLocaleDateString(LOC, { day: 'numeric', month: 'short' })}` : ''}</span>`));
    grid.appendChild(f);
  }
}

// ---------------------------------------------------------------------
//  Écran CarDex
// ---------------------------------------------------------------------
const dexUi = { source: 'official', q: '', filter: 'all', rarity: '', cat: '', country: '', brand: '', sort: 'rarity' };
function inDexSource(c) {
  if (!c.ai) return dexUi.source !== 'ai';
  return dexUi.source !== 'official' && !!profile.discoveries[c.id];
}
function openCardex() {
  fillDexSelects();
  renderMissions();
  renderCollections();
  show('screen-cardex');
  renderCardex();
}
function dexCars() {
  const q = normTxt(dexUi.q);
  let list = CX.CARS.filter((c) => {
    if (!inDexSource(c)) return false;
    const d = profile.discoveries[c.id];
    if (dexUi.filter === 'found' && !d) return false;
    if (dexUi.filter === 'missing' && d) return false;
    if (dexUi.filter === 'fav' && !profile.favorites.includes(c.id)) return false;
    if (dexUi.rarity && c.rarity !== dexUi.rarity) return false;
    if (dexUi.cat && c.cat !== dexUi.cat) return false;
    if (dexUi.country && c.country !== dexUi.country) return false;
    if (dexUi.brand && c.brand !== dexUi.brand) return false;
    if (q && !normTxt(`${c.name} ${c.alias.join(' ')} ${CX.CATEGORIES[c.cat]}`).includes(q)) return false;
    return true;
  });
  const ord = (c) => rarityOf(c.rarity).order;
  const last = (c) => (profile.discoveries[c.id] ? profile.discoveries[c.id].last || 0 : 0);
  const firstSeen = c => profile.discoveries[c.id]?.first?.t || last(c);
  const sorters = {
    rarity: (a, b) => (!!profile.discoveries[b.id] - !!profile.discoveries[a.id]) || ord(b) - ord(a) || a.name.localeCompare(b.name), // découverts d'abord
    brand: (a, b) => a.name.localeCompare(b.name),
    recent: (a, b) => (dexUi.source === 'ai' ? firstSeen(b) - firstSeen(a) : last(b) - last(a)) || ord(b) - ord(a),
    year: (a, b) => (parseInt(a.years, 10) || 3000) - (parseInt(b.years, 10) || 3000),
  };
  return list.sort(sorters[dexUi.sort] || sorters.rarity);
}
function renderCardex() {
  const li = P.levelInfo(profile.xp);
  const pr = P.progress(profile);
  const ai = P.progress(profile, c => c.ai).found;
  const cars = CX.CARS.filter(inDexSource);
  const aiOnly = dexUi.source === 'ai';
  $('#dex-profile').innerHTML = `
    <div class="ps-level"><small>NIV</small><b>${li.level}</b></div>
    <div class="ps-main"><div class="ps-title">${esc(li.title)}</div>
      <div class="xpbar"><i style="width:${Math.round(li.pct * 100)}%"></i></div>
      <div class="ps-xp">${li.xp.toLocaleString(LOC)} XP · ${profile.stats.games} partie${profile.stats.games > 1 ? 's' : ''} · ${Object.keys(profile.cities).length} destination${Object.keys(profile.cities).length > 1 ? 's' : ''} · ${profile.stats.duelWins}/${profile.stats.duels} duels gagnés</div></div>
    <div class="dex-stats">
      <div class="dex-total"><span>Catalogue officiel</span><b>${pr.found}</b><small>/${pr.total} · ${Math.round(pr.pct * 100)} %</small></div>
      <div class="dex-total ai-total"><span>Découvertes IA</span><b>${ai}</b></div>
      <div class="dex-total"><span>Total photographié</span><b>${pr.found + ai}</b></div>
    </div>`;
  $('#dex-demo').hidden = !state.demo;
  // progression par rareté
  $('#dex-rarities').innerHTML = Object.entries(P.CONFIG.rarity).map(([k, r]) => {
    const x = P.progress(profile, (c) => inDexSource(c) && c.rarity === k);
    return `<button class="rar-chip${dexUi.rarity === k ? ' on' : ''}" data-rar="${k}" style="--rar:${r.color}" type="button">${esc(r.name)} <b>${aiOnly ? x.found : x.found + '/' + x.total}</b></button>`;
  }).join('');
  $('#dex-rarities').querySelectorAll('.rar-chip').forEach((b) => b.addEventListener('click', () => { dexUi.rarity = dexUi.rarity === b.dataset.rar ? '' : b.dataset.rar; $('#dex-rarity').value = dexUi.rarity; renderCardex(); }));
  // progression par marque et par pays
  const group = (keyOf, labelOf) => {
    const m = new Map();
    for (const c of cars) { const k = keyOf(c); const g = m.get(k) || { k, label: labelOf(c), found: 0, total: 0 }; g.total++; if (profile.discoveries[c.id]) g.found++; m.set(k, g); }
    return [...m.values()].sort((a, b) => b.found / b.total - a.found / a.total || a.label.localeCompare(b.label));
  };
  const rows = (arr, attr) => arr.map((g) => `<button class="prog-row${dexUi[attr] === g.k ? ' on' : ''}" data-${attr}="${g.k}" type="button"><span>${esc(g.label)}</span><i ${aiOnly ? 'hidden' : ''}><u style="width:${Math.round(g.found / g.total * 100)}%"></u></i><b>${aiOnly ? g.found : g.found + '/' + g.total}</b></button>`).join('');
  $('#dex-brands').innerHTML = rows(group((c) => c.brand, (c) => c.brandName), 'brand');
  $('#dex-countries').innerHTML = rows(group((c) => c.country, (c) => countryName(c.country)), 'country');
  $('#dex-cats').innerHTML = rows(group((c) => c.cat, (c) => CX.CATEGORIES[c.cat]), 'cat');
  for (const [sel, attr] of [['#dex-brands', 'brand'], ['#dex-countries', 'country'], ['#dex-cats', 'cat']]) {
    $(sel).querySelectorAll('.prog-row').forEach((b) => b.addEventListener('click', () => {
      dexUi[attr] = dexUi[attr] === b.dataset[attr] ? '' : b.dataset[attr];
      syncDexControls();
      renderCardex();
      $('#dex-grid').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }));
  }
  renderDexGrid();
  renderOthers();
  renderTrophies();
}
function renderDexGrid() {
  const grid = $('#dex-grid');
  const list = dexCars();
  const total = CX.CARS.filter(inDexSource).length;
  grid.innerHTML = '';
  $('#dex-count').textContent = `${list.length} modèle${list.length > 1 ? 's' : ''}${list.length < total ? ` sur ${total}` : ''}`;
  const active = ['rarity', 'cat', 'country', 'brand'].filter((k) => dexUi[k]).length + (dexUi.filter !== 'all' ? 1 : 0);
  $('#dex-filter-n').hidden = !active;
  $('#dex-filter-n').textContent = active;
  $('#dex-reset').hidden = !(active || dexUi.q);
  if (!list.length) { grid.appendChild(el('p', 'muted small dex-empty', !total && dexUi.source === 'ai' ? 'Garde une photo d’un modèle hors catalogue identifié par l’IA pour commencer tes découvertes.' : 'Aucun modèle ne correspond à ces filtres.')); return; }
  const frag = document.createDocumentFragment();
  for (const c of list) {
    const d = profile.discoveries[c.id];
    const r = rarityOf(c.rarity);
    const fav = profile.favorites.includes(c.id);
    const b = el('button', `dex-card${d ? ' found' : ' missing'} rar-${c.rarity}`, `
      <span class="dex-meta"><span class="dex-rar">${esc(r.name)}</span>${fav ? '<span class="dex-fav">★</span>' : ''}${c.ai ? '<span class="dex-ai" title="Modèle ajouté et classé par l\'IA">✦ IA</span>' : ''}</span>
      <span class="dex-sil" data-car="${c.id}">${CAR_SVG}</span>
      <span class="dex-brand">${flagHtml(c.country)}${esc(c.brandName)}</span>
      <b class="dex-model">${esc(c.model)}</b>
      <small>${d ? `×${d.count} · ${esc(d.first.city || '')}` : esc(CX.CATEGORIES[c.cat])}</small>${c.gens ? `<span class="dex-gens" title="Générations photographiées">${d ? `${gensSeen(c, d).size}/` : ''}${c.gens.length} gén.</span>` : ''}`);
    b.style.setProperty('--rar', r.color);
    b.type = 'button';
    b.addEventListener('click', () => openCarSheet(c.id));
    watchCarImg(b.querySelector('.dex-sil'));
    frag.appendChild(b);
  }
  grid.appendChild(frag);
  scheduleCarWarm(100);
}
function renderOthers() {
  const o = Object.values(profile.others).sort((a, b) => (b.first.t || 0) - (a.first.t || 0));
  $('#dex-others-wrap').hidden = dexUi.source !== 'all' || !o.length;
  $('#dex-others-n').textContent = o.length;
  $('#dex-others').innerHTML = o.map((x) => `<li><b>${esc(x.label)}</b><small>${x.count > 1 ? `×${x.count} · ` : ''}${esc(x.first.city || '')} · ${fmtDate(x.first.t)}${x.value ? ` · ≈ ${fmtEuro(x.value)}` : ''}</small></li>`).join('');
}
function syncDexControls() {
  $('#dex-filter').value = dexUi.filter;
  $('#dex-rarity').value = dexUi.rarity;
  $('#dex-cat').value = dexUi.cat;
  $('#dex-country').value = dexUi.country;
  $('#dex-brand').value = dexUi.brand;
  $('#dex-sort').value = dexUi.sort;
}

// Onglet Trophées
function renderTrophies() {
  const list = P.trophyState(profile);
  const done = list.filter((t) => t.unlocked).length;
  $('#dex-tab-trophies b').textContent = `${done}/${list.length}`;
  const cats = [...new Set(list.map((t) => t.cat))];
  $('#dex-trophies').innerHTML = cats.map((cat) => `<h3 class="tro-cat">${esc(cat)}</h3><div class="tro-grid">${list.filter((t) => t.cat === cat).sort((a, b) => !!b.unlocked - !!a.unlocked).map((t) => {
    const tier = P.TIER[t.tier];
    const hidden = t.secret && !t.unlocked;
    return `<div class="tro${t.unlocked ? ' on' : ''}" style="--tier:${tier.color}">
      <span class="tro-cup">${CUP_SVG}</span>
      <div><b>${hidden ? 'Trophée secret' : esc(t.name)}</b><small class="tro-tier">${esc(tier.name)} · +${tier.xp} XP</small>
      <p>${hidden ? 'Continue à jouer pour le découvrir…' : esc(t.desc)}</p>
      ${t.unlocked ? `<small class="tro-date">Débloqué le ${fmtDate(t.unlocked)}</small>` : hidden ? '' : `<i class="tro-bar"><u style="width:${Math.round(t.current / t.goal * 100)}%"></u></i><small>${t.current.toLocaleString(LOC)} / ${t.goal.toLocaleString(LOC)}</small>`}</div>
    </div>`;
  }).join('')}</div>`).join('');
}
function setDexTab(tab) {
  for (const k of ['cars', 'trophies', 'missions', 'collections']) {
    $(`#dex-pane-${k}`).hidden = tab !== k;
    $(`#dex-tab-${k}`).classList.toggle('on', tab === k);
  }
  if (tab === 'missions') renderMissions();
  if (tab === 'collections') renderCollections();
}

// Onglet Collections
function renderCollections() {
  if (!window.MODES) return;
  const list = window.MODES.collectionState(profile);
  const done = list.filter((c) => c.done).length;
  $('#dex-tab-collections b').textContent = `${done}/${list.length}`;
  const D = window.MODES.DIFF;
  $('#dex-collections').innerHTML = `<p class="muted small">Des séries de modèles à réunir. Une même découverte compte pour toutes les collections où elle a sa place.</p>
    <div class="col-grid">${list.slice().sort((a, b) => (!!b.done - !!a.done) || (b.n / b.goal - a.n / a.goal)).map((c) => `
    <div class="col${c.done ? ' on' : ''}">
      <div class="col-head"><span class="col-icon">${esc(c.icon)}</span><div><b>${esc(c.name)}</b><small>${esc(D[c.diff])} · +${c.xp} XP</small></div><span class="col-n">${c.n}/${c.goal}</span></div>
      <p>${esc(c.desc)}</p>
      <i class="tro-bar"><u style="width:${Math.round(c.n / c.goal * 100)}%"></u></i>
      ${c.slots ? `<div class="col-items">${c.items.map((x) => `<span class="${x.found ? 'got' : ''}" data-car="${x.id}">${x.found ? '✓ ' : ''}${esc(x.found ? x.name : '???')}</span>`).join('')}</div>`
        : c.items.length ? `<div class="col-items">${c.items.map((x) => `<span class="got" data-car="${x.id}">✓ ${esc(x.name)}</span>`).join('')}</div>` : ''}
      ${c.done ? `<small class="tro-date">Terminée le ${fmtDate(c.done)}</small>` : ''}
    </div>`).join('')}</div>`;
}

// Onglet Missions
const fmtLeft = (ms) => { const h = Math.floor(ms / 3600000), mn = Math.floor((ms % 3600000) / 60000); return h >= 24 ? `${Math.floor(h / 24)} j ${h % 24} h` : h ? `${h} h ${pad2(mn)}` : `${mn} min`; };
const pad2 = (n) => String(n).padStart(2, '0');
function missionCards(list) {
  return list.map((m) => `<div class="mis${m.done ? ' on' : ''}">
    <div class="mis-main"><b>${esc(m.title)}</b><p>${esc(m.desc)}</p>
    <i class="tro-bar"><u style="width:${Math.round(m.n / m.goal * 100)}%"></u></i><small>${m.n} / ${m.goal}</small></div>
    <span class="mis-xp">${m.done ? '✓' : `+${m.xp} XP`}</span></div>`).join('');
}
function renderMissions() {
  if (!window.MODES) return;
  const st = window.MODES.missionState(profile);
  saveProfile();
  const now = Date.now();
  const nd = st.daily.filter((m) => m.done).length, nw = st.weekly.filter((m) => m.done).length;
  $('#dex-tab-missions b').textContent = `${nd + nw}/${st.daily.length + st.weekly.length}`;
  $('#dex-missions').innerHTML = `
    <h3 class="tro-cat">Missions du jour <small class="muted">· nouvelles dans ${fmtLeft(st.dayEnds - now)}</small></h3>${missionCards(st.daily)}
    <h3 class="tro-cat">Missions de la semaine <small class="muted">· nouvelles dans ${fmtLeft(st.weekEnds - now)}</small></h3>${missionCards(st.weekly)}
    <p class="muted small">Les missions sont les mêmes pour tous les joueurs. Seules les photos que tu gardes, reconnues par Gemini, comptent. Rien en mode démo.</p>`;
}
function renderMissionStrip() {
  const box = $('#missions-strip');
  if (!box || !window.MODES) return;
  const st = window.MODES.missionState(profile);
  const nd = st.daily.filter((m) => m.done).length, nw = st.weekly.filter((m) => m.done).length;
  box.innerHTML = `<span><svg class="ico"><use href="#i-missions"/></svg>Missions</span><b>Jour ${nd}/${st.daily.length}</b><b>Semaine ${nw}/${st.weekly.length}</b><span class="ms-go">›</span>`;
}

// Fiche détaillée d'un modèle
// Générations déjà photographiées d'un modèle (anciennes sauvegardes : déduite du libellé de la 1re découverte)
function gensSeen(c, d) {
  const seen = new Set();
  if (!c.gens || !d) return seen;
  for (const h of d.history || []) if (h.gen) seen.add(h.gen);
  const g0 = P.genOf(c, { label: d.first && d.first.label });
  if (g0 && !(d.history || []).some((h) => h.gen)) seen.add(g0);
  return seen;
}
// Photo d'une génération (article Wikipédia de la génération) ; si c'est la même photo que le modèle, on garde la silhouette
function fillGenImg(slot, c, g) {
  Promise.all([carImage(c), carImage({ id: `${c.id}~${g.code}`, wiki: g.wiki, img: g.img, brandName: c.brandName, model: g.name })]).then(([main, r]) => {
    if (!r || !slot.isConnected || (main && (main.u === r.u || (main.f && main.f === r.f)))) return;
    const img = new Image();
    img.alt = `${c.brandName} ${g.name}`;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => slot.classList.add('has-photo');
    img.src = r.u;
    slot.prepend(img);
  });
}
const fmtYears = (y) => (y ? y.replace('-', ' – ').replace(/ – $/, ' – aujourd\'hui') : '');
// Adresse complète du lieu de la première découverte (pour la montrer à quelqu'un) + lien Google Maps
function firstAddrHtml(s, pending) {
  const link = panoLink(s);
  const where = s.addr ? esc(s.addr) : pending && (s.pano || s.ll) ? '<span class="muted">adresse en cours de recherche…</span>' : esc(s.city || '');
  return `${where}${link ? ` · <a href="${link}" target="_blank" rel="noopener">voir sur Google Maps</a>` : ''}`;
}
// Les découvertes faites avant l'enregistrement de l'adresse : on la retrouve via Street View (Maps JS), puis le Geocoding si la clé l'autorise
let addrGeocodeOff = false;
async function fillFirstAddr(d, box) {
  const s = d.first;
  const copyToHistory = () => { for (const h of d.history || []) if (!h.addr && h.t === s.t && h.pano === s.pano) h.addr = s.addr; };
  if (s.addr) { copyToHistory(); return; }
  if (!(s.pano || s.ll)) return;
  try {
    if (!(window.google && google.maps && google.maps.StreetViewService)) {
      const key = localStorage.getItem(KEY_STORAGE);
      if (!key || typeof loadMaps !== 'function') throw new Error('pas de clé');
      await loadMaps(key);
    }
    let addr = '';
    if (s.ll && !addrGeocodeOff) {
      try {
        const { results } = await new google.maps.Geocoder().geocode({ location: { lat: s.ll[0], lng: s.ll[1] } });
        const r = (results || []).find((x) => x.types.includes('street_address') || x.types.includes('premise')) || (results || [])[0];
        if (r && r.formatted_address) addr = r.formatted_address;
      } catch (e) { if (/DENIED|not authorized|not activated/i.test(String(e && (e.code || e.message)))) addrGeocodeOff = true; }
    }
    if (!addr && s.pano) {
      const { data } = await new google.maps.StreetViewService().getPanorama({ pano: s.pano });
      const loc = data && data.location;
      if (loc && (loc.description || loc.shortDescription)) addr = String(loc.description || loc.shortDescription);
      if (addr && s.city && !/\d/.test(s.city) && !addr.toLowerCase().includes(String(s.city).toLowerCase())) addr += `, ${s.city}`;
    }
    if (addr) {
      s.addr = addr.slice(0, 120);
      copyToHistory();
      saveProfile();
    }
  } catch (e) { /* pas de clé ou pas de réseau : on garde le lien Maps */ }
  if (box && box.isConnected) box.innerHTML = firstAddrHtml(s, false);
}
// ---------- Fiches techniques ----------
// Fiches extraites des encadrés Wikipédia (data/specs.json, clé id ou id~génération), chargées à la première fiche ouverte
let specDb = null;
function loadSpecs() {
  if (!specDb) specDb = fetch('data/specs.json?v=167').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return specDb;
}
function specHtml(spec) {
  const val = (v) => (v.includes('\n') ? v.split('\n').map((l) => `<span class="spec-line">${esc(l)}</span>`).join('') : esc(v));
  // prix neuf : équivalents en euros et en dollars sous le prix d'origine
  const price = (v) => {
    const c = window.PRICE_CONV && window.PRICE_CONV.convertPrice(v);
    return val(v) + (c ? `<span class="spec-conv">${c.lines.map((l) => `<b>${esc(l)}</b>`).join('')}<small>${esc(c.note)}</small></span>` : '');
  };
  const attr = (k) => (spec.key ? ` data-spec-key="${esc(spec.key)}" data-spec-row="${esc(k)}"${spec.pre && spec.pre[k] ? ` data-spec-pre="${esc(spec.pre[k])}"` : ''}` : '');
  return `<h3>Fiche technique</h3><table class="sheet-table sheet-spec">${spec.rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td${attr(k)}>${k === 'Prix neuf' ? price(v) : val(v)}</td></tr>`).join('')}</table>
    <p class="sheet-src"><span>Sources</span> : ${spec.src.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`).join(' · ')}</p>`;
}
const noSpecHtml = () => '<h3>Fiche technique</h3><p class="muted sheet-nospec">pas encore renseignée (seules des données vérifiées seront ajoutées)</p>';
// Fiche Wikipédia d'un modèle ou d'une génération (sans génération choisie : la plus récente qui en a une)
// corrections des fiches faites dans le mode administrateur (site/texts, clé _specs : fiche → champ → texte)
const specFixes = () => { try { return (JSON.parse(localStorage.getItem('superspot.texts') || '{}') || {})._specs || {}; } catch (e) { return {}; } };
window.SPEC_ORIG = {};
async function fillSpec(c, gen, box) {
  box._spec = [c, gen];
  const db = await loadSpecs();
  let e = null, latest = false, key = null;
  if (gen) e = db[(key = `${c.id}~${gen.code}`)];
  else if (c.gens) { for (const g of c.gens.slice().reverse()) if ((e = db[(key = `${c.id}~${g.code}`)])) { latest = true; break; } }
  else e = db[(key = c.id)];
  if (!box.isConnected) return;
  // modèle ajouté par l'IA : fiche lue dans l'infobox de son article Wikipédia (celui de sa photo)
  if (!e && c.ai && window.WIKISPEC) {
    box.innerHTML = '<h3>Fiche technique</h3><p class="muted sheet-nospec">lecture de la fiche sur Wikipédia…</p>';
    const img = carImgCache[c.id];
    const w = await window.WIKISPEC.aiSpec(c, img && img.p);
    if (!box.isConnected) return;
    if (w) { e = { r: w.r, s: w.s }; key = c.id; }
  }
  if (!e) { box.innerHTML = noSpecHtml(); return; }
  const fix = specFixes()[key] || {};
  window.SPEC_ORIG[key] = Object.fromEntries(e.r);
  const rows = e.r.map(([k, v]) => [k, fix[k] != null ? fix[k] : v]);
  const pre = {};
  if (latest && rows[0] && rows[0][0] === 'Production' && !/^dernière/.test(rows[0][1])) { pre.Production = 'dernière génération : '; rows[0] = ['Production', pre.Production + rows[0][1]]; }
  const src = [[`Wikipédia (en) : ${e.s}`, `https://en.wikipedia.org/wiki/${encodeURIComponent(e.s.replace(/ /g, '_'))}`]];
  if (e.p) src.push([`Prix neuf : ${/largus\.fr/.test(e.p) ? "L'argus" : new URL(e.p).hostname.replace(/^www\./, '')}`, e.p]);
  box.innerHTML = specHtml({ rows, src, key, pre });
}
// après une correction dans le mode administrateur : fiches ouvertes redessinées
// fiche écrite à la main dans cars.js (Audi Q7) : mêmes corrections
function staticSpec(spec, c) {
  const key = `${c.id}~${spec.gen || spec.from}`;
  const fix = specFixes()[key] || {};
  window.SPEC_ORIG[key] = Object.fromEntries(spec.rows);
  return { ...spec, key, rows: spec.rows.map(([k, v]) => [k, fix[k] != null ? fix[k] : v]) };
}
window.refreshSpecs = () => document.querySelectorAll('.sheet-spec-box').forEach((b) => {
  if (b._spec) fillSpec(b._spec[0], b._spec[1], b);
  else if (b._static) b.innerHTML = specHtml(staticSpec(b._static[0], b._static[1]));
});
// Ne pas déplacer les cartes derrière la fiche lors d'un retrait des favoris.
let refreshFavoritesOnClose = false;
function closeCarSheet() {
  closeModal('#modal-car');
  if (refreshFavoritesOnClose) {
    refreshFavoritesOnClose = false;
    renderDexGrid();
  }
}

function openCarSheet(id, genCode) {
  const c = CX.CARS.find((x) => x.id === id);
  if (!c) return;
  const d = profile.discoveries[id];
  const r = rarityOf(c.rarity);
  const fav = profile.favorites.includes(id);
  const favLabel = fav ? 'Retirer des favoris' : 'Ajouter aux favoris';
  const seen = gensSeen(c, d);
  const gen = c.gens && genCode ? c.gens.find((g) => g.code === genCode) : null;
  const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  const spec = CX.specOf ? CX.specOf(c, gen) : null;
  const genName = (code) => { const g = c.gens && c.gens.find((x) => x.code === code); return g ? g.name : ''; };
  $('#car-sheet').style.setProperty('--rar', r.color);
  $('#car-sheet').innerHTML = `
    <div class="sheet-scroll">
    <div class="sheet-head rar-${c.rarity}">
      <span class="dex-sil big${d ? '' : ' missing'}" data-car="${c.id}">${CAR_SVG}
        <button class="sheet-star" type="button" aria-pressed="${fav}" aria-label="${favLabel}" title="${favLabel}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 15 8.5 22 9.3 16.8 14.2 18.2 21.5 12 18 5.8 21.5 7.2 14.2 2 9.3 9 8.5Z"/></svg>
        </button>
      </span>
      <div><p class="dex-brand">${flagHtml(c.country)}${esc(c.brandName)}</p><h2>${esc(gen ? gen.name : c.model)}</h2><p class="sheet-rar">${esc(r.name)} · ${r.xp} XP à la découverte</p></div>
    </div>
    ${c.gens ? `<h3 class="sheet-gens-title">Générations <small>${d ? `${seen.size}/${c.gens.length} photographiée${seen.size > 1 ? 's' : ''}` : `${c.gens.length} au total`}</small></h3>
    <div class="gen-row" role="list">${c.gens.map((g) => `<button class="gen-card${seen.has(g.code) ? ' seen' : ''}${gen === g ? ' on' : ''}" type="button" role="listitem" data-gen="${esc(g.code)}">
      <span class="gen-img">${CAR_SVG}</span><b>${esc(g.name)}</b><small>${esc(fmtYears(g.years))}</small>${seen.has(g.code) ? '<i>✓ photographiée</i>' : ''}</button>`).join('')}</div>` : ''}
    <table class="sheet-table">
      ${row('Constructeur', esc(c.brandName))}
      ${row('Pays', c.country ? esc(countryName(c.country)) : '<span class="muted">non renseigné</span>')}
      ${row('Catégorie', esc(CX.CATEGORIES[c.cat]))}
      ${row(gen ? 'Production de cette génération' : 'Production', (gen ? gen.years : c.years) ? esc(fmtYears(gen ? gen.years : c.years)) : '<span class="muted">non renseignée</span>')}
      ${c.ai ? row('Origine', 'ajouté à ton CarDex par l\'IA (Gemini) à ta première photo, rareté et catégorie estimées par l\'IA') : ''}
    </table>
    <div class="sheet-spec-box">${spec ? specHtml(staticSpec(spec, c)) : ''}</div>
    ${d ? `<h3>Tes découvertes</h3><table class="sheet-table">
      ${row('Première découverte', `${fmtDate(d.first.t)} · <span class="sheet-addr">${firstAddrHtml(d.first, true)}</span>`)}
      ${row('Exemplaires distincts', d.count)}
      ${row('Meilleure cote estimée', d.bestValue ? `${fmtEuro(d.bestValue)} <small class="muted">(Gemini)</small>` : '—')}
      ${row('Identifiée comme', esc(d.first.label || ''))}
    </table>
    <ol class="sheet-history">${d.history.slice().reverse().map((h) => `<li>${fmtDate(h.t)} · ${esc(h.addr || (h.t === d.first.t && h.pano === d.first.pano && d.first.addr) || h.city || '')}${h.gen ? ` · ${esc(genName(h.gen))}` : ''}${panoLink(h) ? ` · <a href="${panoLink(h)}" target="_blank" rel="noopener">voir le lieu</a>` : ''}</li>`).join('')}</ol>`
      : '<p class="muted sheet-locked">Pas encore découverte. Photographie-la et garde la photo dans ta sélection pour la débloquer.</p>'}
    <p class="sheet-credit muted small" id="sheet-credit"></p>
    </div>
    <div class="sheet-actions">
      <button class="btn" id="btn-sheet-fav" type="button" aria-pressed="${fav}" title="${favLabel}">${fav ? '★ Favori' : '☆ Favori'}</button>
      <button class="btn primary" id="btn-sheet-close" type="button" aria-label="Fermer"><span>Fermer</span></button>
    </div>`;
  function toggleSheetFavorite() {
    const active = P.toggleFavorite(profile, id);
    saveProfile();
    // Garder les images, le défilement et le focus intacts.
    const label = window.t(active ? 'Retirer des favoris' : 'Ajouter aux favoris');
    const star = $('#car-sheet .sheet-star');
    const button = $('#btn-sheet-fav');
    for (const control of [star, button]) {
      control.setAttribute('aria-pressed', String(active));
      control.title = label;
    }
    star.setAttribute('aria-label', label);
    button.textContent = window.t(active ? '★ Favori' : '☆ Favori');
    if (dexUi.filter === 'fav') {
      refreshFavoritesOnClose = true;
    } else {
      const meta = $('#dex-grid [data-car="' + CSS.escape(id) + '"]')?.closest('.dex-card')?.querySelector('.dex-meta');
      if (meta) {
        const badge = meta.querySelector('.dex-fav');
        if (active && !badge) meta.appendChild(el('span', 'dex-fav', '★'));
        if (!active) badge?.remove();
      }
    }
  }
  $('#btn-sheet-fav').addEventListener('click', toggleSheetFavorite);
  $('#car-sheet .sheet-star').addEventListener('click', toggleSheetFavorite);
  $('#btn-sheet-close').addEventListener('click', closeCarSheet);
  $('#car-sheet').querySelectorAll('.gen-card').forEach((b) => {
    const g = c.gens.find((x) => x.code === b.dataset.gen);
    fillGenImg(b.querySelector('.gen-img'), c, g);
    // un clic sur une génération l'affiche en tête de fiche ; un second clic revient au modèle
    b.addEventListener('click', () => { const keep = $('#car-sheet .sheet-scroll').scrollTop; openCarSheet(id, gen === g ? '' : g.code); $('#car-sheet .sheet-scroll').scrollTop = keep; });
  });
  const focus = $('#car-sheet .gen-card.on') || $('#car-sheet .gen-card.seen');
  if (focus) focus.parentElement.scrollLeft = focus.offsetLeft - focus.parentElement.offsetLeft - 4;
  const head = $('#car-sheet .dex-sil');
  if (d) fillFirstAddr(d, $('#car-sheet .sheet-addr'));
  if (!spec) fillSpec(c, gen, $('#car-sheet .sheet-spec-box'));
  else $('#car-sheet .sheet-spec-box')._static = [spec, c];
  if (!gen) { fillCarImg(head); carImgCredit(c, $('#sheet-credit')); }
  else {
    // photo de la génération si elle en a une à elle, sinon celle du modèle
    const gc = { id: `${c.id}~${gen.code}`, wiki: gen.wiki, img: gen.img, brandName: c.brandName, model: gen.name };
    Promise.all([carImage(c), carImage(gc)]).then(([m, g]) => {
      if (!head.isConnected) return;
      const own = g && !(m && (m.u === g.u || (m.f && m.f === g.f)));
      if (own) fillGenImg(head, c, gen); else fillCarImg(head);
      carImgCredit(own ? gc : c, $('#sheet-credit'));
    });
  }
  openModal('#modal-car');
}

// Export / import de la sauvegarde
function exportSave() {
  const blob = new Blob([P.exportProfile(profile)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `superspot-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
async function importSave(file) {
  if (!file) return;
  try { applyMerge(P.importProfile(await file.text())); } catch (e) { toast(e.message || 'Import impossible.', 4000); }
}
// Fusion d'une sauvegarde venue d'un autre appareil : on garde tout (voitures, trophées, villes), l'XP la plus haute
function applyMerge(other) {
  try { localStorage.setItem(PROFILE_STORAGE + '.backup', JSON.stringify(profile)); } catch (e) { /* rien */ }
  const { profile: merged, added } = P.mergeProfiles(profile, other);
  profile = merged;
  P.adoptCustom(profile);
  if (!state.demo) P.checkTrophies(profile);
  saveProfile();
  fillDexSelects();
  if ($('#screen-cardex').classList.contains('active')) renderCardex();
  const n = added.length;
  toast(n ? `CarDex fusionné : ${n} modèle${n > 1 ? 's' : ''} en plus.` : 'CarDex fusionné : rien de nouveau.', 4000);
  return n;
}
// Code de transfert : la sauvegarde compressée en texte, à coller sur l'autre appareil
const b64u = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function transferCode() {
  const raw = new TextEncoder().encode(P.exportProfile(profile));
  if (typeof CompressionStream === 'undefined') return 'SSP0.' + b64u(raw);
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  return 'SSP1.' + b64u(z);
}
async function readTransferCode(code) {
  const m = String(code || '').replace(/\s+/g, '').match(/^SSP([01])\.([A-Za-z0-9_-]+)$/);
  if (!m) throw new Error('Code de transfert invalide : copie-le en entier, de « SSP » jusqu\'à la fin.');
  let bytes = unb64u(m[2]);
  if (m[1] === '1') {
    if (typeof DecompressionStream === 'undefined') throw new Error('Ce navigateur est trop ancien pour lire ce code.');
    bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  }
  return P.importProfile(new TextDecoder().decode(bytes));
}
async function copyTransferCode() {
  const code = await transferCode();
  $('#sync-code').value = code;
  try { await navigator.clipboard.writeText(code); $('#sync-status').textContent = 'Code copié. Colle-le sur ton autre appareil (par message, e-mail…), dans Réglages › Synchroniser.'; }
  catch (e) { $('#sync-code').select(); $('#sync-status').textContent = 'Copie automatique impossible : sélectionne le code ci-dessus et copie-le.'; }
}
async function mergeTransferCode() {
  const box = $('#sync-code');
  try {
    const other = await readTransferCode(box.value);
    const n = applyMerge(other);
    box.value = '';
    $('#sync-status').textContent = n ? `Fusion faite : ${n} modèle${n > 1 ? 's' : ''} en plus dans ton CarDex.` : 'Fusion faite : ce CarDex avait déjà tout.';
  } catch (e) { $('#sync-status').textContent = e.message || 'Fusion impossible.'; }
}

// Pays et marques : refaits quand l'IA ajoute un modèle d'une nouvelle marque
function fillDexSelects() {
  const cars = CX.CARS.filter(inDexSource);
  const brands = new Set(cars.map(c => c.brand));
  const countries = new Set(cars.map(c => c.country).filter(Boolean));
  if (!brands.has(dexUi.brand)) dexUi.brand = '';
  if (!countries.has(dexUi.country)) dexUi.country = '';
  const fill = (id, first, entries, cur) => { const s = $(id); s.innerHTML = ''; s.appendChild(new Option(first, '')); for (const [v, t] of entries) s.appendChild(new Option(t, v)); s.value = cur || ''; };
  fill('#dex-country', 'Tous les pays', [...countries].map((cc) => [cc, countryName(cc)]).sort((a, b) => a[1].localeCompare(b[1])), dexUi.country);
  fill('#dex-brand', 'Toutes les marques', Object.entries(CX.BRANDS).filter(([k]) => brands.has(k)).map(([k, b]) => [k, b[0]]).sort((a, b) => a[1].localeCompare(b[1])), dexUi.brand);
}

function initProgress() {
  const opt = (v, t) => new Option(t, v);
  const sel = (id, first, entries) => { const s = $(id); s.appendChild(opt('', first)); for (const [v, t] of entries) s.appendChild(opt(v, t)); };
  sel('#dex-rarity', 'Toutes les raretés', Object.entries(P.CONFIG.rarity).map(([k, r]) => [k, r.name]));
  sel('#dex-cat', 'Toutes les catégories', Object.entries(CX.CATEGORIES));
  fillDexSelects();
  for (const [id, key] of [['#dex-filter', 'filter'], ['#dex-rarity', 'rarity'], ['#dex-cat', 'cat'], ['#dex-country', 'country'], ['#dex-brand', 'brand'], ['#dex-sort', 'sort']]) {
    $(id).addEventListener('change', () => { dexUi[key] = $(id).value; renderCardex(); });
  }
  const sources = document.querySelectorAll('.dex-sources button');
  sources.forEach(button => button.addEventListener('click', () => {
    if (dexUi.source === button.dataset.source) return;
    dexUi.source = button.dataset.source;
    const ai = dexUi.source === 'ai';
    dexUi.sort = ai ? 'recent' : 'rarity';
    $('#dex-filter option[value="missing"]').disabled = ai;
    if (ai && dexUi.filter === 'missing') dexUi.filter = 'all';
    sources.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    fillDexSelects();
    syncDexControls();
    renderCardex();
  }));
  $('#dex-filter-toggle').addEventListener('click', () => {
    const open = !$('#dex-tools').classList.contains('open');
    $('#dex-tools').classList.toggle('open', open);
    $('#dex-filter-toggle').setAttribute('aria-expanded', open);
  });
  $('#dex-reset').addEventListener('click', () => {
    Object.assign(dexUi, { q: '', filter: 'all', rarity: '', cat: '', country: '', brand: '' });
    $('#dex-search').value = '';
    syncDexControls();
    renderCardex();
  });
  let t = 0;
  $('#dex-search').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { dexUi.q = $('#dex-search').value; renderDexGrid(); }, 120); });
  $('#btn-dex-back').addEventListener('click', goHome);
  $('#dex-tab-cars').addEventListener('click', () => setDexTab('cars'));
  $('#dex-tab-trophies').addEventListener('click', () => setDexTab('trophies'));
  $('#dex-tab-missions').addEventListener('click', () => setDexTab('missions'));
  $('#dex-tab-collections').addEventListener('click', () => setDexTab('collections'));
  $('#dex-collections').addEventListener('click', (e) => { const x = e.target.closest('.col-items .got[data-car]'); if (x) openCarSheet(x.dataset.car); });
  $('#missions-strip').addEventListener('click', () => { openCardex(); setDexTab('missions'); });
  $('#btn-cardex').addEventListener('click', openCardex);
  $('#btn-dex-export').addEventListener('click', exportSave);
  $('#btn-dex-import').addEventListener('click', () => $('#dex-import-file').click());
  $('#dex-import-file').addEventListener('change', (e) => { importSave(e.target.files[0]); e.target.value = ''; });
  $('#btn-sync-copy').addEventListener('click', copyTransferCode);
  $('#btn-sync-merge').addEventListener('click', mergeTransferCode);
  $('#modal-car').addEventListener('click', (e) => { if (e.target.id === 'modal-car') closeCarSheet(); });
  $('#reveal').addEventListener('click', nextReveal);
  $('#reveal').addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) nextReveal();
    }
  });
  // le profil peut changer dans un autre onglet
  addEventListener('storage', (e) => {
    if (e.key !== PROFILE_STORAGE) return;
    profile = loadProfile();
    renderProfileStrip();
    if ($('#screen-cardex').classList.contains('active')) { fillDexSelects(); renderCardex(); }
  });
  // trophées déjà mérités avant leur ajout au jeu : débloqués sans animation
  if (!state.demo && P.checkTrophies(profile).length) saveProfile();
  renderProfileStrip();
}
initProgress();
scheduleCarWarm();
