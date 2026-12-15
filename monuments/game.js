// =====================================================================
//  SUPERSPOT MONUMENTS — le jeu
//  On apparaît dans une ville, un monument est tiré au sort : histoire + indice,
//  puis il faut le photographier le plus vite possible (solo ou duel en direct).
//  Réutilise SuperSpot : clé Google Maps, pseudo, langue (i18n.js), principe du duel.
// =====================================================================
'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tr = (s) => (window.t ? window.t(s) : s);
const KEY_STORAGE = 'superspot.apiKey';   // même clé que SuperSpot
const NAME_STORAGE = 'superspot.name';    // même pseudo que SuperSpot
const SOLO_KEY = 'superspot.mon.solo';
const DUEL_KEY = 'superspot.mon.duel';
const BEST_KEY = 'superspot.mon.best';
const RECENT_KEY = 'superspot.mon.recent';
const DUEL_TTL = 30 * 60 * 1000;
const SOLO_TTL = 6 * 60 * 60 * 1000;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ZOOM_MIN = 0.6, ZOOM_MAX = 4;
const LNG = window.LANG === 'fr' ? 'fr' : 'en';
const byId = (id) => MONUMENTS.find((m) => m.id === id);
const mText = (m, k) => MON.txt(m[k], LNG);

const S = {
  key: '', name: '',
  mode: null,        // 'solo' | 'duel'
  m: null,           // monument de la manche
  spawn: null,       // { pano, lat, lng, h }
  startAt: 0,        // début de la manche (horloge locale)
  asked: 0,          // indices demandés (en plus de ceux du chrono)
  found: null,       // { ms, shot }
  over: false,
  pano: null, sv: null, map: null, marker: null, zone: null,
  lastShot: 0, tick: 0,
  solo: null,        // { diff }
  duel: null,
};

// ---------------------------------------------------------------------
//  Utilitaires d'affichage
// ---------------------------------------------------------------------
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  document.body.dataset.screen = id;
}
function toast(msg, ms = 2400) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), ms);
}
function loading(on, text) {
  $('#loading').hidden = !on;
  if (text) $('#loading-text').textContent = text;
}
function homeError(msg) { show('scr-home'); loading(false); $('#home-error').textContent = msg || ''; }
const fmtDist = (m) => (m >= 1000
  ? `${(m / 1000).toLocaleString(window.LOC || 'fr-FR', { maximumFractionDigits: 1 })} km`
  : `${Math.round(m / 10) * 10} m`);
const flagUrl = (cc) => `https://flagcdn.com/w40/${cc}.png`;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage plein ou bloqué */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* rien */ } },
};

// ---------------------------------------------------------------------
//  Accueil
// ---------------------------------------------------------------------
function readIdentity() {
  S.key = localStorage.getItem(KEY_STORAGE) || '';
  S.name = $('#m-name').value.trim().slice(0, 16);
  if (S.name) localStorage.setItem(NAME_STORAGE, S.name);
  $('#m-key-state').textContent = S.key ? tr('✓ enregistrée') : tr('⚠ à renseigner');
  $('#m-key-box').open = !S.key;
}
function checkIdentity() {
  readIdentity();
  if (!S.name) { $('#home-error').textContent = 'Choisis d\'abord un pseudo (en haut à droite).'; $('#m-name').focus(); return false; }
  if (!S.key) { $('#home-error').textContent = 'Il faut une clé API Google Maps (même clé que SuperSpot) pour ouvrir Street View.'; $('#m-key-box').open = true; $('#m-key').focus(); return false; }
  $('#home-error').textContent = '';
  return true;
}
function renderDex() {
  const best = store.get(BEST_KEY) || {};
  const grid = $('#dex-grid');
  grid.innerHTML = MONUMENTS.map((m) => {
    const b = best[m.id];
    return `<div class="dex-item${b ? ' got' : ''}" title="${esc(mText(m, 'city'))}"><img src="${flagUrl(m.cc)}" alt="" width="20" height="15" loading="lazy"><span>${esc(mText(m, 'name'))}</span>${b ? `<b>${MON.fmtClock(b)}</b>` : ''}</div>`;
  }).join('');
  $('#dex-count').textContent = `${MONUMENTS.filter((m) => best[m.id]).length}/${MONUMENTS.length}`;
}
function renderResume() {
  const d = loadDuel(), s = loadSolo();
  const box = $('#m-resume');
  box.hidden = !d && !s;
  if (d) $('#m-resume-info').textContent = `${tr('Duel en cours')} · ${tr('salle')} ${d.code}${d.oppName ? ` · ${d.oppName}` : ''}`;
  else if (s) $('#m-resume-info').textContent = `${tr('Partie solo en cours')} · ${mText(byId(s.m), 'name')}`;
}

function initHome() {
  $('#m-name').value = localStorage.getItem(NAME_STORAGE) || '';
  readIdentity();
  renderDex();
  renderResume();
  $('#m-name').addEventListener('change', readIdentity);
  $('#btn-key').addEventListener('click', () => {
    const v = $('#m-key').value.trim();
    if (!v) return;
    localStorage.setItem(KEY_STORAGE, v);
    $('#m-key').value = '';
    readIdentity();
    toast('Clé enregistrée.');
  });
  $('#btn-solo').addEventListener('click', () => { if (checkIdentity()) startSolo($('#solo-diff').value); });
  $('#btn-create').addEventListener('click', () => { if (checkIdentity()) createRoom(); });
  $('#btn-join').addEventListener('click', () => { if (checkIdentity()) joinRoom($('#room-code').value); });
  $('#room-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-join').click(); });
  $('#btn-resume').addEventListener('click', () => {
    readIdentity();
    const d = loadDuel(), s = loadSolo();
    if (d) rejoinDuel(d); else if (s) resumeSolo(s);
  });
  $('#btn-resume-drop').addEventListener('click', () => {
    const d = loadDuel();
    if (d) { const n = MonNet.open({ code: d.code, role: d.role, id: d.id }); n.send({ t: 'bye' }, true); setTimeout(() => n.close(), 1500); }
    store.del(DUEL_KEY); store.del(SOLO_KEY);
    renderResume();
  });
  // lobby
  $('#btn-copy').addEventListener('click', () => {
    const v = $('#lobby-link').value;
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('Lien copié !'), () => { $('#lobby-link').select(); });
  });
  $('#btn-go').addEventListener('click', hostStart);
  $('#btn-lobby-leave').addEventListener('click', () => leaveDuel(true));
  $('#duel-rounds').addEventListener('change', () => { if (S.duel) { S.duel.cfg.rounds = +$('#duel-rounds').value; sendState(true); } });
  $('#duel-diff').addEventListener('change', () => { if (S.duel) { S.duel.cfg.diff = $('#duel-diff').value; sendState(true); } });
  // jeu
  $('#btn-shoot').addEventListener('click', shoot);
  $('#btn-zoom-in').addEventListener('click', () => zoomBy(0.5));
  $('#btn-zoom-out').addEventListener('click', () => zoomBy(-0.5));
  $('#btn-hint').addEventListener('click', askHint);
  $('#btn-story').addEventListener('click', () => showIntro(false));
  $('#btn-intro').addEventListener('click', () => { $('#intro').hidden = true; });
  $('#btn-quit').addEventListener('click', quitGame);
  $('#hints h3').addEventListener('click', () => $('#hints').classList.toggle('collapsed'));
  if (matchMedia('(max-width: 720px)').matches) $('#hints').classList.add('collapsed');
  $('#minimap').addEventListener('click', () => { $('#minimap').classList.toggle('big'); if (S.map) setTimeout(() => google.maps.event.trigger(S.map, 'resize'), 220); });
  $('#btn-next').addEventListener('click', onNext);
  $('#btn-home').addEventListener('click', () => { if (S.duel) leaveDuel(true); else { store.del(SOLO_KEY); goHome(); } });
  document.addEventListener('keydown', (e) => {
    if (document.body.dataset.screen !== 'scr-game' || e.target.closest('input,select,textarea')) return;
    if (e.code === 'Space') { e.preventDefault(); shoot(); }
    else if (e.key === '+' || e.key === '=') zoomBy(0.5);
    else if (e.key === '-') zoomBy(-0.5);
    else if (e.key === 'Escape') $('#intro').hidden = true;
  });
  addEventListener('pagehide', saveAll);
  addEventListener('beforeunload', saveAll);
  setInterval(saveAll, 2000);
}
function goHome() {
  S.mode = null;
  clearInterval(S.tick);
  readIdentity();
  renderDex();
  renderResume();
  show('scr-home');
}

// ---------------------------------------------------------------------
//  Google Maps / Street View
// ---------------------------------------------------------------------
function loadMaps(key) {
  if (window.google && google.maps && google.maps.StreetViewPanorama) return Promise.resolve();
  return new Promise((resolve, reject) => {
    window.__monMapsReady = () => resolve();
    window.gm_authFailure = () => homeError('Google a refusé la clé API. Vérifie qu\'elle est correcte et que « Maps JavaScript API » est activée.');
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&language=${LNG}&callback=__monMapsReady`;
    s.async = true;
    s.onerror = () => reject(new Error(tr('Impossible de charger Google Maps (connexion internet ?).')));
    document.head.appendChild(s);
  });
}
function initPano() {
  if (S.pano) return;
  S.sv = new google.maps.StreetViewService();
  S.pano = new google.maps.StreetViewPanorama($('#pano'), {
    addressControl: false, showRoadLabels: false, fullscreenControl: false,
    motionTracking: false, motionTrackingControl: false, zoomControl: false,
    panControl: false, enableCloseButton: false, linksControl: true, clickToGo: true, visible: true,
  });
  S.pano.addListener('zoom_changed', () => {
    const z = S.pano.getZoom();
    if (z < ZOOM_MIN || z > ZOOM_MAX) S.pano.setZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z)));
  });
  S.pano.addListener('pov_changed', () => {
    if (S.povFrame) return;
    S.povFrame = requestAnimationFrame(() => { S.povFrame = 0; updateCompass(); });
  });
  S.pano.addListener('position_changed', () => { updateMarker(); renderHints(); });
  S.map = new google.maps.Map($('#minimap'), {
    zoom: 14, center: { lat: 0, lng: 0 }, disableDefaultUI: true, clickableIcons: false, gestureHandling: 'greedy',
    styles: [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }, { featureType: 'transit', stylers: [{ visibility: 'off' }] }],
  });
  S.marker = new google.maps.Marker({ map: S.map, position: { lat: 0, lng: 0 }, clickable: false });
}
function panoPos() {
  const p = S.pano && S.pano.getPosition();
  return p ? { lat: p.lat(), lng: p.lng() } : (S.spawn ? { lat: S.spawn.lat, lng: S.spawn.lng } : null);
}
function updateMarker() {
  const p = panoPos();
  if (!p || !S.marker) return;
  S.marker.setPosition(p);
  if (!S.zone) S.map.setCenter(p);
}
function zoomBy(d) { if (S.pano) S.pano.setZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, S.pano.getZoom() + d))); }

// Point de départ : une vue Google Street View avec au moins une rue, assez loin du monument
async function findSpawn(m, diff) {
  const src = google.maps.StreetViewSource;
  for (let i = 0; i < 12; i++) {
    const p = MON.spawnCandidate(m, diff);
    try {
      const { data } = await S.sv.getPanorama({ location: p, radius: i < 8 ? 400 : 1500, sources: [src.GOOGLE || src.OUTDOOR], preference: google.maps.StreetViewPreference.NEAREST });
      const loc = data && data.location;
      if (!loc || !loc.pano || !(data.links && data.links.length)) continue;
      const ll = { lat: loc.latLng.lat(), lng: loc.latLng.lng() };
      if (!MON.spawnOk(ll, m)) continue;
      return { pano: loc.pano, lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6), h: Math.round(Math.random() * 360) };
    } catch (e) {
      if (!String((e && (e.code || e.status)) || e).includes('ZERO_RESULTS')) throw e;
    }
  }
  throw new Error(tr('Pas de point de départ Street View trouvé autour de ce monument. Réessaie.'));
}

// ---------------------------------------------------------------------
//  Manche (commune au solo et au duel)
// ---------------------------------------------------------------------
async function openRound({ m, spawn, startAt, asked = 0, req = 0, found = null, view = null, tag = '' }) {
  S.m = m; S.spawn = spawn; S.startAt = startAt; S.asked = asked; S.req = req; S.found = found; S.over = false;
  show('scr-game');
  loading(true, tr('Arrivée sur place…'));
  await loadMaps(S.key);
  initPano();
  S.pano.setPano(view && view.p ? view.p : spawn.pano);
  S.pano.setPov({ heading: view ? view.h : spawn.h, pitch: view ? view.t || 0 : 0 });
  S.pano.setZoom(view && view.z ? view.z : 1);
  S.pano.setVisible(true);
  S.map.setZoom(14);
  S.map.setCenter({ lat: spawn.lat, lng: spawn.lng });
  if (S.zone) { S.zone.setMap(null); S.zone = null; }
  $('#minimap').classList.remove('big');
  $('#hud-name').textContent = mText(m, 'name');
  $('#hud-city').textContent = mText(m, 'city');
  $('#hud-flag').src = flagUrl(m.cc);
  $('#intro-tag').textContent = tag;
  loading(false);
  if (!view) showIntro(true);
  clearInterval(S.tick);
  S.tick = setInterval(tickRound, 500);
  tickRound();
  renderHints();
  updateCompass();
}
function showIntro(first) {
  const m = S.m;
  $('#intro-name').textContent = mText(m, 'name');
  $('#intro-city').textContent = mText(m, 'city');
  $('#intro-story').textContent = mText(m, 'story');
  $('#intro-hint').textContent = mText(m, 'hints')[0];
  $('#btn-intro').textContent = tr(first ? 'C\'est parti !' : 'Reprendre');
  $('#intro').hidden = false;
}
const elapsed = () => Math.max(0, Date.now() - S.startAt);
function tickRound() {
  if (document.body.dataset.screen !== 'scr-game' || S.over) return;
  const el = elapsed();
  $('#hud-clock').textContent = MON.fmtClock(el);
  const n = MON.hintsUnlocked(el, S.asked);
  if (n !== S.shownHints) { if (S.shownHints && n > S.shownHints) toast('Nouvel indice !'); renderHints(); }
  const next = MON.nextHintIn(el, S.asked);
  $('#hint-next').textContent = next == null ? tr('Tous les indices sont débloqués.') : `${tr('Prochain indice dans')} ${MON.fmtClock(next + 999)}`;
  $('#btn-hint').hidden = next == null;
  if (el >= MON.ROUND_MS) roundTimeout();
  if (S.duel) renderOpp();
}
function renderHints() {
  if (!S.m) return;
  const n = MON.hintsUnlocked(elapsed(), S.asked);
  S.shownHints = n;
  const pos = panoPos();
  const items = MON.HINTS.slice(0, n).map((h) => {
    if (h.type === 'text') return `<li>${esc(mText(S.m, 'hints')[h.i])}</li>`;
    if (h.type === 'distance') return `<li class="live">${esc(tr('Distance à vol d\'oiseau :'))} <b>${pos ? fmtDist(MON.distance(pos, S.m)) : '?'}</b></li>`;
    if (h.type === 'compass') return `<li class="live">${esc(tr('La flèche rouge de la boussole montre la direction du monument.'))}</li>`;
    return `<li class="live">${esc(tr('Le monument est dans le cercle rouge de la carte.'))}</li>`;
  });
  $('#hint-list').innerHTML = items.join('');
  const compass = n > MON.HINTS.findIndex((h) => h.type === 'compass');
  $('#compass-target').toggleAttribute('hidden', !compass); // élément SVG : pas de propriété .hidden
  const zoneOn = n > MON.HINTS.findIndex((h) => h.type === 'zone');
  if (zoneOn && !S.zone && S.map) {
    const z = MON.zoneCircle(S.m, seeded(S.m.id + S.startAt));
    S.zone = new google.maps.Circle({ map: S.map, center: z.center, radius: z.radius, strokeColor: '#ff3b3b', strokeWeight: 2, fillColor: '#ff3b3b', fillOpacity: 0.12, clickable: false });
    S.map.fitBounds(S.zone.getBounds().union(new google.maps.LatLngBounds(pos, pos)));
  }
  $('#btn-hint').textContent = tr(S.duel ? 'Indice maintenant (pour vous deux)' : 'Indice maintenant (−250 pts)');
  updateCompass();
}
// Même cercle chez les deux joueurs : hasard tiré du monument et de l'heure de départ
function seeded(str) {
  let h = 2166136261;
  for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
function updateCompass() {
  if (!S.pano || !S.m) return;
  const heading = S.pano.getPov().heading || 0;
  $('#compass-rose').setAttribute('transform', `rotate(${-heading})`);
  const pos = panoPos();
  if (pos) $('#compass-target').setAttribute('transform', `rotate(${MON.bearing(pos, S.m) - heading})`);
}
function askHint() {
  const el = elapsed();
  if (MON.nextHintIn(el, S.asked) == null) return;
  S.asked = MON.hintsUnlocked(el, S.asked); // le prochain indice tout de suite
  S.req = (S.req || 0) + 1;                   // en solo : 250 points de moins par indice demandé
  if (S.duel) { S.duel.asked[S.duel.round] = S.asked; S.duel.net.send({ t: 'hint', r: S.duel.round, n: S.asked }, true); }
  renderHints();
  saveAll();
}

// ---------------------------------------------------------------------
//  Photo
// ---------------------------------------------------------------------
function staticUrl(shot) {
  const p = new URLSearchParams({ size: '640x400', pano: shot.pano, heading: (+shot.h).toFixed(1), pitch: (+shot.p).toFixed(1), fov: (+shot.fov).toFixed(1), return_error_code: 'true', key: S.key });
  return `https://maps.googleapis.com/maps/api/streetview?${p}`;
}
function shoot() {
  if (!S.pano || S.over || document.body.dataset.screen !== 'scr-game') return;
  if (Date.now() - S.lastShot < 1500) return;
  S.lastShot = Date.now();
  const f = $('#flash');
  f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  const pos = panoPos(), pov = S.pano.getPov();
  const fov = MON.zoomToFov(S.pano.getZoom());
  const res = MON.checkPhoto({ ...pos, heading: pov.heading, pitch: pov.pitch, fov }, S.m);
  if (!res.ok) {
    toast(res.reason === 'far' ? 'Raté : trop loin pour une belle photo, rapproche-toi.'
      : res.reason === 'aim' ? 'Raté : le monument n\'est pas dans le cadre.'
        : 'Raté : vise le monument, pas le ciel ni le sol.', 2600);
    return;
  }
  const shot = { pano: S.pano.getPano(), h: Math.round(pov.heading * 10) / 10, p: Math.round(pov.pitch * 10) / 10, fov: Math.round(fov * 10) / 10 };
  const found = { ms: elapsed(), shot };
  if (S.duel) duelFound(found); else soloFound(found);
}
function roundTimeout() {
  if (S.over) return;
  if (S.duel) { S.duel.timeout[S.duel.round] = true; endDuelRound(); } else soloEnd(null);
}
function stopRound() { S.over = true; clearInterval(S.tick); $('#intro').hidden = true; }
function quitGame() {
  if (S.duel) { if (confirm(tr('Quitter le duel ? Ton adversaire gagnera les manches restantes.'))) leaveDuel(true); return; }
  stopRound();
  store.del(SOLO_KEY);
  goHome();
}
function photoHtml(found, label) {
  if (!found) return '';
  return `<figure><img src="${esc(staticUrl(found.shot))}" alt="" width="640" height="400"><figcaption>${esc(label)} · <b>${MON.fmtClock(found.ms)}</b></figcaption></figure>`;
}
function mapsLink(m) { return `https://www.google.com/maps/search/?api=1&query=${m.lat},${m.lng}`; }
function saveBest(m, ms) {
  const best = store.get(BEST_KEY) || {};
  const isBest = !best[m.id] || ms < best[m.id];
  if (isBest) { best[m.id] = ms; store.set(BEST_KEY, best); }
  return isBest;
}

// ---------------------------------------------------------------------
//  Solo
// ---------------------------------------------------------------------
async function startSolo(diff) {
  store.del(DUEL_KEY);
  S.duel = null; S.mode = 'solo'; S.solo = { diff };
  try {
    loading(true, tr('Tirage du monument…'));
    await loadMaps(S.key);
    initPano();
    const recent = store.get(RECENT_KEY) || [];
    const id = MON.drawMonuments(MONUMENTS, 1, recent)[0];
    store.set(RECENT_KEY, [id, ...recent].slice(0, Math.floor(MONUMENTS.length / 2)));
    const m = byId(id);
    const spawn = await findSpawn(m, diff);
    await openRound({ m, spawn, startAt: Date.now(), tag: tr('Solo') });
    saveAll();
  } catch (e) { homeError(e.message || String(e)); }
}
function soloFound(found) {
  stopRound();
  S.found = found;
  soloEnd(found);
}
function soloEnd(found) {
  stopRound();
  store.del(SOLO_KEY);
  const m = S.m;
  $('#res-tag').textContent = tr('Solo');
  $('#res-photos').innerHTML = found ? photoHtml(found, S.name) : '';
  if (found) {
    const pts = MON.soloPoints(found.ms, S.req);
    const best = saveBest(m, found.ms);
    $('#res-title').textContent = `${mText(m, 'name')} — ${tr('photographié !')}`;
    $('#res-sub').textContent = `${tr('Temps')} ${MON.fmtClock(found.ms)}${best ? ` · ${tr('nouveau record !')}` : ''}`;
    $('#res-score').innerHTML = `<b>${pts.toLocaleString(window.LOC || 'fr-FR')}</b> ${esc(tr('points'))}${S.req ? ` <small>(${esc(tr('indices demandés :'))} ${S.req})</small>` : ''}`;
  } else {
    $('#res-title').textContent = tr('Temps écoulé !');
    $('#res-sub').innerHTML = `${esc(tr('Le monument était ici :'))} <a href="${mapsLink(m)}" target="_blank" rel="noopener">${esc(mText(m, 'name'))}</a>`;
    $('#res-score').innerHTML = '';
  }
  $('#res-story').textContent = mText(m, 'story');
  $('#btn-next').textContent = tr('Monument suivant');
  $('#btn-next').hidden = false;
  $('#btn-next').disabled = false;
  $('#res-status').textContent = '';
  show('scr-result');
}
function onNext() {
  if (S.duel) { hostNextRound(); return; }
  startSolo(S.solo ? S.solo.diff : 'normal');
}
function loadSolo() {
  const s = store.get(SOLO_KEY);
  return s && s.m && byId(s.m) && Date.now() - s.t < SOLO_TTL ? s : null;
}
async function resumeSolo(s) {
  if (!checkIdentity()) return;
  S.duel = null; S.mode = 'solo'; S.solo = { diff: s.diff };
  try {
    await openRound({ m: byId(s.m), spawn: s.spawn, startAt: s.startAt, asked: s.asked, req: s.req, view: s.view, tag: tr('Solo') });
    toast('Partie reprise là où tu l\'avais laissée.');
  } catch (e) { homeError(e.message || String(e)); }
}
function viewNow() {
  if (!S.pano || !S.pano.getPano()) return null;
  const pov = S.pano.getPov();
  return { p: S.pano.getPano(), h: Math.round(pov.heading), t: Math.round(pov.pitch), z: Math.round(S.pano.getZoom() * 10) / 10 };
}
function saveAll() {
  if (S.mode === 'solo' && !S.over && S.m && document.body.dataset.screen === 'scr-game') {
    store.set(SOLO_KEY, { m: S.m.id, diff: S.solo.diff, spawn: S.spawn, startAt: S.startAt, asked: S.asked, req: S.req, view: viewNow(), t: Date.now() });
  } else if (S.duel) saveDuel();
}

// ---------------------------------------------------------------------
//  Duel en direct
//  Chaque joueur envoie régulièrement son état (« st ») ; l'hôte y ajoute la
//  config et les manches (monument + point de départ). Les messages « found »
//  et « hint » partent tout de suite. Un état complet suffit à se resynchroniser
//  après F5 ou une coupure.
// =====================================================================
const randomCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
const inviteLink = (code) => `${location.href.split('#')[0]}#salle=${code}`;

function newDuel(role, code, id) {
  return {
    role, code, id: id || MonNet.randomId(), net: null,
    cfg: { rounds: 3, diff: 'normal' },
    rounds: [],              // [{ m, spawn }] choisis par l'hôte
    round: 0,                // manche en cours (1…), 0 = salle d'attente
    startAt: {},             // r → début local de la manche
    synced: {},              // r → horloge calée sur celle de l'hôte
    found: {}, asked: {}, timeout: {},
    opp: { name: '', found: {}, asked: {}, seen: 0, left: false },
    hb: 0, launching: false,
  };
}
function connectDuel(d) {
  d.net = MonNet.open({ code: d.code, role: d.role, id: d.id, onMsg: onDuelMsg, onLink: () => renderOpp() });
  clearInterval(d.hb);
  d.hb = setInterval(() => sendState(), 3000);
  sendState(true);
}
function createRoom() {
  leaveDuel(false);
  S.duel = newDuel('host', randomCode());
  S.mode = 'duel';
  $('#duel-rounds').value = '3';
  $('#duel-diff').value = 'normal';
  connectDuel(S.duel);
  showLobby();
}
function joinRoom(code) {
  code = String(code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(code)) { $('#home-error').textContent = 'Le code de la salle fait 5 caractères.'; return; }
  const saved = loadDuel();
  if (saved && saved.code === code) { rejoinDuel(saved); return; }
  leaveDuel(false);
  S.duel = newDuel('guest', code);
  S.mode = 'duel';
  connectDuel(S.duel);
  showLobby();
  const d = S.duel;
  setTimeout(() => {
    if (S.duel === d && !d.opp.seen) {
      leaveDuel(false);
      homeError(`${tr('Personne ne répond dans la salle')} ${code}. ${tr('Vérifie le code et que ton adversaire a toujours la page ouverte.')}`);
    }
  }, 25000);
}
function showLobby() {
  const d = S.duel;
  show('scr-lobby');
  $('#lobby-code').textContent = d.code;
  $('#lobby-link').value = inviteLink(d.code);
  renderLobby();
}
function renderLobby() {
  const d = S.duel;
  if (!d || d.round) return;
  const host = d.role === 'host';
  const meRow = `<div class="m-player">${host ? '👑 ' : ''}${esc(S.name)} <small>(${esc(tr('toi'))})</small></div>`;
  const oppRow = d.opp.name
    ? `<div class="m-player">${host ? '' : '👑 '}${esc(d.opp.name)} <small>✓ ${esc(tr('connecté'))}</small></div>`
    : `<div class="m-player waiting">${esc(tr(host ? 'En attente d\'un adversaire…' : 'Connexion à la salle…'))}</div>`;
  $('#lobby-players').innerHTML = host ? meRow + oppRow : oppRow + meRow;
  $('#lobby-host').hidden = !host;
  $('#btn-go').disabled = !d.opp.name || d.launching;
  $('#lobby-status').textContent = host
    ? tr(d.opp.name ? 'Tout le monde est là : lance la partie !' : 'Envoie le lien (ou le code) à ton adversaire et garde cette page ouverte.')
    : `${tr('En attente que l\'hôte lance la partie…')} (${tr('manches')} : ${d.cfg.rounds})`;
}

function packState() {
  const d = S.duel, r = d.round;
  const o = { t: 'st', name: S.name, r, found: d.found, asked: d.asked };
  if (d.role === 'host') {
    o.cfg = d.cfg;
    o.rounds = d.rounds.map((x) => ({ m: x.m, s: [x.spawn.pano, x.spawn.lat, x.spawn.lng, x.spawn.h] }));
    if (r && d.startAt[r]) o.el = Date.now() - d.startAt[r];
  }
  return o;
}
function sendState(imp) {
  const d = S.duel;
  if (!d || !d.net) return;
  // Relais seul : un état toutes les 9 s suffit (limite de débit de ntfy.sh)
  if (!imp && !d.net.p2p && Date.now() - (d.lastRelay || 0) < 9000) return;
  if (!d.net.p2p) d.lastRelay = Date.now();
  d.net.send(packState(), imp);
}

function onDuelMsg(m) {
  const d = S.duel;
  if (!d) return;
  if (m.t === 'bye') { d.opp.left = true; renderOpp(); toast(`${d.opp.name || tr('Ton adversaire')} ${tr('a quitté le duel.')}`, 4000); if (!d.round) renderLobby(); return; }
  const first = !d.opp.seen;
  d.opp.seen = Date.now();
  d.opp.left = false;
  if (m.name) d.opp.name = String(m.name).slice(0, 16);
  if (m.t === 'found' && m.r && m.found) mergeFound(m.r, m.found);
  if (m.t === 'hint' && m.r) mergeAsked(m.r, m.n);
  if (m.t === 'st') {
    for (const [r, f] of Object.entries(m.found || {})) mergeFound(+r, f);
    for (const [r, n] of Object.entries(m.asked || {})) mergeAsked(+r, n);
    if (d.role === 'guest') guestSync(m);
  }
  if (first) sendState(true);
  if (!d.round) renderLobby();
  else renderOpp();
}
function cleanFound(f) {
  if (!f || !f.shot || !Number.isFinite(+f.ms)) return null;
  const s = f.shot;
  return { ms: Math.max(0, +f.ms), shot: { pano: String(s.pano || '').slice(0, 80), h: +s.h || 0, p: +s.p || 0, fov: +s.fov || 90 } };
}
function mergeFound(r, f) {
  const d = S.duel;
  f = cleanFound(f);
  if (!f || (d.opp.found[r] && d.opp.found[r].ms <= f.ms)) return;
  d.opp.found[r] = f;
  if (r === d.round) {
    if (!S.over) { toast(`${d.opp.name || tr('Ton adversaire')} ${tr('a photographié le monument !')}`, 3500); endDuelRound(); }
    else if (document.body.dataset.screen === 'scr-result') renderDuelResult();
  }
}
function mergeAsked(r, n) {
  const d = S.duel;
  n = Math.min(MON.HINTS.length, Math.max(0, n | 0));
  if (n <= (d.opp.asked[r] || 0)) return;
  d.opp.asked[r] = n;
  if (r === d.round && n > S.asked) {
    S.asked = n;
    d.asked[r] = Math.max(d.asked[r] || 0, n);
    toast(`${d.opp.name || tr('Ton adversaire')} ${tr('a demandé un indice : vous l\'avez tous les deux.')}`, 3200);
    renderHints();
  }
}
// Invité : l'hôte décide de la config, des manches et de l'horloge
function guestSync(m) {
  const d = S.duel;
  if (m.cfg) d.cfg = { rounds: [1, 3, 5].includes(+m.cfg.rounds) ? +m.cfg.rounds : 3, diff: m.cfg.diff in { easy: 1, normal: 1, hard: 1 } ? m.cfg.diff : 'normal' };
  if (Array.isArray(m.rounds)) {
    const rounds = m.rounds.map((x) => (x && byId(x.m) && Array.isArray(x.s) ? { m: x.m, spawn: { pano: String(x.s[0]), lat: +x.s[1], lng: +x.s[2], h: +x.s[3] || 0 } } : null));
    if (rounds.every(Boolean) && rounds.length >= d.rounds.length) d.rounds = rounds;
  }
  const r = m.r | 0;
  if (r && d.rounds[r - 1]) {
    if (Number.isFinite(m.el) && !d.synced[r]) { d.startAt[r] = Date.now() - m.el; d.synced[r] = true; }
    if (r > d.round) playDuelRound(r);
  }
}

// ---------- Hôte : lancer une manche ----------
async function hostStart() {
  const d = S.duel;
  if (!d || d.role !== 'host' || d.launching) return;
  d.cfg = { rounds: +$('#duel-rounds').value, diff: $('#duel-diff').value };
  await hostPrepareRound(1);
}
async function hostPrepareRound(r) {
  const d = S.duel;
  d.launching = true;
  renderLobby();
  $('#btn-next').disabled = true;
  try {
    loading(true, tr('Tirage du monument…'));
    await loadMaps(S.key);
    initPano();
    if (!d.rounds.length) {
      const recent = store.get(RECENT_KEY) || [];
      d.order = MON.drawMonuments(MONUMENTS, d.cfg.rounds, recent);
      store.set(RECENT_KEY, [...d.order, ...recent].slice(0, Math.floor(MONUMENTS.length / 2)));
    }
    const m = byId(d.order[r - 1]);
    const spawn = await findSpawn(m, d.cfg.diff);
    d.rounds[r - 1] = { m: m.id, spawn };
    d.startAt[r] = Date.now();
    d.launching = false;
    await playDuelRound(r);
    sendState(true);
  } catch (e) {
    d.launching = false;
    loading(false);
    $('#btn-next').disabled = false;
    toast(e.message || String(e), 4000);
    renderLobby();
  }
}
function hostNextRound() {
  const d = S.duel;
  if (!d) return;
  if (d.round >= d.cfg.rounds) { leaveDuel(true); return; } // fin de partie : retour à l'accueil
  if (d.role !== 'host') return;
  hostPrepareRound(d.round + 1);
}
async function playDuelRound(r) {
  const d = S.duel;
  const x = d.rounds[r - 1];
  if (!x) return;
  d.round = r;
  if (!d.startAt[r]) d.startAt[r] = Date.now();
  S.mode = 'duel';
  const done = d.found[r] || d.opp.found[r] || d.timeout[r] || Date.now() - d.startAt[r] >= MON.ROUND_MS;
  const view = d.view && d.view.r === r ? d.view : null;
  try {
    await openRound({ m: byId(x.m), spawn: x.spawn, startAt: d.startAt[r], asked: Math.max(d.asked[r] || 0, d.opp.asked[r] || 0), found: d.found[r] || null, view, tag: `${tr('Duel')} · ${tr('manche')} ${r}/${d.cfg.rounds}` });
  } catch (e) { toast(e.message || String(e), 4000); }
  $('#hud-round').textContent = `${tr('Manche')} ${r}/${d.cfg.rounds}`;
  $('#hud-opp').hidden = false;
  renderOpp();
  if (done) endDuelRound();
  saveDuel();
}
function duelFound(found) {
  const d = S.duel, r = d.round;
  if (d.found[r]) return;
  d.found[r] = found;
  d.net.send({ t: 'found', r, found }, true);
  sendState(true);
  endDuelRound();
}
function endDuelRound() {
  stopRound();
  saveDuel();
  renderDuelResult();
  show('scr-result');
}
function duelScores() {
  const d = S.duel;
  const me = { host: 0, guest: 0 };
  const list = [];
  for (let r = 1; r <= d.round; r++) {
    const mine = d.found[r] || null, theirs = d.opp.found[r] || null;
    const host = d.role === 'host' ? mine : theirs, guest = d.role === 'host' ? theirs : mine;
    list.push({ host, guest });
  }
  Object.assign(me, MON.scores(list));
  const my = d.role === 'host' ? me.host : me.guest, opp = d.role === 'host' ? me.guest : me.host;
  return { my, opp };
}
function renderDuelResult() {
  const d = S.duel, r = d.round, m = S.m;
  const mine = d.found[r] || null, theirs = d.opp.found[r] || null;
  const host = d.role === 'host' ? mine : theirs, guest = d.role === 'host' ? theirs : mine;
  const w = MON.roundWinner(host, guest);
  const iWon = w && w === d.role;
  const oppName = d.opp.name || tr('Ton adversaire');
  $('#res-tag').textContent = `${tr('Duel')} · ${tr('manche')} ${r}/${d.cfg.rounds}`;
  if (!w) {
    $('#res-title').textContent = tr('Personne ne l\'a trouvé !');
    $('#res-sub').innerHTML = `${esc(tr('Le monument était ici :'))} <a href="${mapsLink(m)}" target="_blank" rel="noopener">${esc(mText(m, 'name'))}</a>`;
  } else if (iWon) {
    $('#res-title').textContent = `${tr('Manche gagnée !')} ${mText(m, 'name')}`;
    $('#res-sub').textContent = theirs ? `${oppName} ${tr('l\'a trouvé')} ${MON.fmtClock(theirs.ms - mine.ms)} ${tr('après toi.')}` : `${tr('Tu l\'as photographié avant')} ${oppName}.`;
  } else {
    $('#res-title').textContent = `${oppName} ${tr('gagne la manche')}`;
    $('#res-sub').textContent = `${mText(m, 'name')} ${tr('photographié en')} ${MON.fmtClock((w === 'host' ? host : guest).ms)}.`;
  }
  if (mine) saveBest(m, mine.ms);
  $('#res-photos').innerHTML = photoHtml(mine, S.name) + photoHtml(theirs, oppName);
  const sc = duelScores();
  const last = r >= d.cfg.rounds;
  let final = '';
  if (last) final = `<p class="res-final">${esc(tr(sc.my > sc.opp ? 'Tu remportes le duel !' : sc.my < sc.opp ? 'Ton adversaire remporte le duel.' : 'Égalité parfaite !'))}</p>`;
  $('#res-score').innerHTML = `${final}<span>${esc(S.name)}</span> <b>${sc.my} – ${sc.opp}</b> <span>${esc(oppName)}</span>`;
  $('#res-story').textContent = mText(m, 'story');
  const host1 = d.role === 'host';
  $('#btn-next').hidden = !last && !host1;
  $('#btn-next').disabled = !!d.launching;
  $('#btn-next').textContent = tr(last ? 'Terminer' : 'Manche suivante');
  $('#res-status').textContent = last ? '' : host1 ? '' : `${tr('En attente que')} ${oppName} ${tr('lance la manche suivante…')}`;
  if (last) store.del(DUEL_KEY);
}
function renderOpp() {
  const d = S.duel;
  if (!d || !d.round) return;
  const r = d.round;
  const away = d.opp.left || Date.now() - d.opp.seen > 20000;
  const st = d.opp.found[r] ? tr('a trouvé !') : away ? tr('déconnecté…') : tr('cherche…');
  const sc = duelScores();
  $('#hud-opp').innerHTML = `<i class="dot${away ? ' off' : ''}"></i>${esc(d.opp.name || tr('Adversaire'))} <small>${esc(st)}</small> <b>${sc.my}–${sc.opp}</b>`;
}

// ---------- Sauvegarde / reprise après F5 ----------
function saveDuel() {
  const d = S.duel;
  if (!d || !d.round) return;
  const v = !S.over && document.body.dataset.screen === 'scr-game' ? viewNow() : null;
  if (v) d.view = { ...v, r: d.round };
  store.set(DUEL_KEY, {
    code: d.code, role: d.role, id: d.id, oppName: d.opp.name, cfg: d.cfg, rounds: d.rounds, order: d.order, round: d.round,
    startAt: d.startAt, synced: d.synced, found: d.found, asked: d.asked, timeout: d.timeout, oppFound: d.opp.found, oppAsked: d.opp.asked,
    view: d.view, t: Date.now(),
  });
}
function loadDuel() {
  const s = store.get(DUEL_KEY);
  return s && s.code && s.round && Date.now() - s.t < DUEL_TTL ? s : null;
}
async function rejoinDuel(s) {
  if (!checkIdentity()) return;
  leaveDuel(false);
  const d = newDuel(s.role, s.code, s.id);
  Object.assign(d, { cfg: s.cfg, rounds: s.rounds || [], order: s.order, startAt: s.startAt || {}, synced: s.synced || {}, found: s.found || {}, asked: s.asked || {}, timeout: s.timeout || {}, view: s.view });
  Object.assign(d.opp, { name: s.oppName || '', found: s.oppFound || {}, asked: s.oppAsked || {}, seen: Date.now() });
  S.duel = d;
  S.mode = 'duel';
  connectDuel(d);
  await playDuelRound(s.round);
  toast('Retour dans le duel.');
}
function leaveDuel(bye) {
  const d = S.duel;
  if (!d) { if (bye) goHome(); return; }
  if (d.net) { if (bye) d.net.send({ t: 'bye' }, true); const n = d.net; setTimeout(() => n.close(), bye ? 1200 : 0); }
  clearInterval(d.hb);
  S.duel = null;
  if (bye) { store.del(DUEL_KEY); stopRound(); goHome(); }
}

// ---------------------------------------------------------------------
//  Démarrage
// ---------------------------------------------------------------------
initHome();
(function autoStart() {
  const m = location.hash.match(/^#salle=([A-Za-z0-9]{5})$/);
  if (m) {
    history.replaceState(null, '', location.pathname + location.search);
    $('#room-code').value = m[1].toUpperCase();
    if (checkIdentity()) joinRoom(m[1]);
    else $('#home-error').textContent += ` ${tr('Puis clique sur « Rejoindre ».')}`;
    return;
  }
  // F5 en pleine partie : on reprend
  const d = loadDuel();
  if (d && localStorage.getItem(KEY_STORAGE) && localStorage.getItem(NAME_STORAGE)) { readIdentity(); rejoinDuel(d); return; }
  const s = loadSolo();
  if (s && localStorage.getItem(KEY_STORAGE) && localStorage.getItem(NAME_STORAGE)) { readIdentity(); resumeSolo(s); }
})();
