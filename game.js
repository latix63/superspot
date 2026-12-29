'use strict';
// Version du jeu = numéro de cache ?v=N du fichier chargé (affiché en bas à droite de l'accueil)
const GAME_VERSION = ((document.currentScript && document.currentScript.src.match(/[?&]v=(\d+)/)) || [])[1] || '';
document.addEventListener('DOMContentLoaded', () => {
  const v = document.getElementById('app-version');
  // Version affichée = plus grand ?v=N parmi les fichiers chargés (CSS ou JS)
  const all = [...document.querySelectorAll('script[src],link[href]')].map(e => +(((e.src || e.href).match(/[?&]v=(\d+)/) || [])[1] || 0));
  const max = Math.max(+GAME_VERSION || 0, ...all);
  if (v && max) v.textContent = `v${max}`;
});
// =====================================================================
//  SUPERSPOT — logique du jeu
//  Écrans : accueil → jeu (Street View) → planche contact → retouche
//           → résultats (solo) ou duel (notation → verdict)
//  Astuce : ajoute ?demo à l'adresse pour tester sans clé API.
// =====================================================================

const MAX_SHOTS = 10;
const KEEP = 3;
const PHOTO_W = 640;   // taille max de la Street View Static API (gratuite)
const PHOTO_H = 400;
const ZOOM_MIN = 0.6;  // ≈ 105° de champ
const ZOOM_MAX = 4;    // ≈ 14° de champ (≈ 144 mm)
const KEY_STORAGE = 'superspot.apiKey';
const GEMINI_KEY_STORAGE = 'superspot.geminiKey';
const NAME_STORAGE = 'superspot.name';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const r1 = (n) => Math.round(n * 10) / 10;

const state = {
  demo: new URLSearchParams(location.search).has('demo'),
  key: '',
  name: '',
  spot: null,
  start: null,       // point de départ de la séance (partagé dans un défi)
  pano: null,
  sv: null,
  shots: [],
  selected: [],
  edits: {},
  editIndex: 0,
  imgCache: new Map(),
  aiming: false,
  demoView: { heading: 0, zoom: 1, seed: 1 },
  challenge: null,   // défi en cours (voir « Duel » plus bas)
  rating: null,      // notation en cours
};

// ---------------------------------------------------------------------
//  Navigation entre écrans
// ---------------------------------------------------------------------
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  document.body.dataset.screen = id;
  setTimeout(saveSolo);
  if (state.timed) renderTimedBar();
  if (id === 'screen-game') layoutViewfinder();
  else if (typeof bingoPanel === 'function') bingoPanel(false);
  window.scrollTo(0, 0);
}

// Espaces insécables du français avant ! ? : ; et après « (évite un « ! » seul en début de ligne)
const frSpaces = (x) => (window.LANG && LANG !== 'fr') ? String(x) : String(x).replace(/ ([!?:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = frSpaces(msg);
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

function setLoading(on, text) {
  $('#loading').classList.toggle('show', on);
  if (text) $('#loading-text').textContent = text;
}

// ---------------------------------------------------------------------
//  Accueil
// ---------------------------------------------------------------------
// Villes du jeu regroupées par pays : pays par ordre alphabétique, puis villes par ordre alphabétique
const spotCountry = (cc) => { try { return new Intl.DisplayNames([LANG], { type: 'region' }).of(String(cc).toUpperCase()); } catch (e) { return String(cc).toUpperCase(); } };
function spotsByCountry() {
  const m = new Map();
  for (const s of SPOTS) { const cc = String(s.country || '').toLowerCase(); if (!m.has(cc)) m.set(cc, []); m.get(cc).push(s); }
  return [...m].map(([cc, spots]) => ({ cc, name: cc ? spotCountry(cc) : 'Autres', spots: spots.sort((a, b) => a.name.localeCompare(b.name, LANG)) }))
    .sort((a, b) => a.name.localeCompare(b.name, LANG));
}
function appendSpotGroups(sel, cls = 'og-cities') {
  for (const g of spotsByCountry()) {
    const og = document.createElement('optgroup');
    og.label = g.name;
    og.className = cls;
    for (const s of g.spots) og.appendChild(new Option(`${s.name}${s.st ? ', ' + s.st : ''}`, s.id));
    sel.appendChild(og);
  }
}
// Liste déroulante maison (le <select> natif ne sait pas afficher d'images) : drapeaux et pays en intertitres.
// Le <select> reste la source de vérité (valeur, événement change), il est seulement masqué.
function cityPicker(sel) {
  const existing = sel.parentElement.id === 'home-city-picker' ? sel.parentElement : null;
  const wrap = existing || el('div', 'cp');
  if (!existing) { sel.parentNode.insertBefore(wrap, sel); wrap.appendChild(sel); }
  sel.classList.add('cp-native');
  sel.tabIndex = -1;
  sel.setAttribute('aria-hidden', 'true');
  const btn = existing ? wrap.querySelector('.cp-btn') : el('button', 'cp-btn');
  btn.type = 'button';
  btn.disabled = false;
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  const panel = existing ? wrap.querySelector('.cp-panel') : el('div', 'cp-panel');
  panel.setAttribute('role', 'listbox');
  panel.hidden = true;
  if (!existing) wrap.append(btn, panel);
  const spotFlag = (id) => { const sp = SPOTS.find((s) => s.id === id); return sp ? flagHtml(String(sp.country || '').toLowerCase()) : '<span class="flag flag-none">🎲</span>'; };
  const label = () => {
    const o = sel.options[sel.selectedIndex];
    btn.innerHTML = `${spotFlag(sel.value)}<span class="cp-txt">${esc(o ? o.text.replace(/^🎲\s*/, '') : '')}</span><i class="cp-caret" aria-hidden="true"></i>`;
  };
  const render = () => {
    panel.innerHTML = '';
    for (const node of sel.children) {
      if (node.tagName === 'OPTION') { panel.appendChild(row(node, '<span class="flag flag-none">🎲</span>')); continue; }
      const sp = SPOTS.find((s) => s.id === (node.querySelector('option') || {}).value);
      const cc = sp ? String(sp.country || '').toLowerCase() : '';
      panel.appendChild(el('div', 'cp-group', `${flagHtml(cc)}<span>${esc(node.label)}</span>`));
      for (const o of node.querySelectorAll('option')) panel.appendChild(row(o, ''));
    }
  };
  const row = (o, ico) => {
    const sp = SPOTS.find((s) => s.id === o.value);
    const b = el('button', 'cp-opt' + (o.value === sel.value ? ' on' : ''), `${ico}<b>${esc(sp ? (sp.st ? `${sp.name}, ${sp.st}` : sp.name) : o.text.replace(/^🎲\s*/, ''))}</b>`);
    b.type = 'button';
    b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', o.value === sel.value);
    b.addEventListener('click', () => { sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); close(); btn.focus(); });
    return b;
  };
  const open = () => {
    render();
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    // toujours vers le bas (demande de l'utilisateur) : hauteur limitée à la place restante, la page défile si besoin
    const room = innerHeight - btn.getBoundingClientRect().bottom - 16;
    panel.style.maxHeight = `${Math.max(180, Math.min(440, room))}px`;
    const on = panel.querySelector('.cp-opt.on');
    if (on) { panel.scrollTop = on.offsetTop - panel.clientHeight / 2; on.focus({ preventScroll: true }); }
    if (panel.getBoundingClientRect().bottom > innerHeight) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', () => (panel.hidden ? open() : close()));
  document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !wrap.contains(e.target)) close(); });
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) { e.stopPropagation(); close(); btn.focus(); }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !panel.hidden) {
      e.preventDefault();
      const opts = [...panel.querySelectorAll('.cp-opt')];
      const i = opts.indexOf(document.activeElement);
      const n = opts[Math.max(0, Math.min(opts.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (n) n.focus();
    }
  });
  sel.addEventListener('change', label);
  label();
  return { refresh: label };
}

function initHome() {
  const sel = $('#dest');
  if (!sel.options.length) sel.appendChild(new Option('🎲 Aléatoire', 'random'));
  appendSpotGroups(sel);
  cityPicker(sel);

  refreshKeys();
  $('#player-name').value = localStorage.getItem(NAME_STORAGE) || '';
  if (state.demo) {
    $('#field-key').hidden = true;
    $('#field-gemini').hidden = true;
    document.querySelector('details.help').hidden = true;
    $('.tagline').insertAdjacentHTML('beforeend', '<br><b style="color:var(--gold)">Mode démo : rues simulées, sans Street View.</b>');
  }
  initSettings();
  $('#btn-start').addEventListener('click', () => startGame());
  $('#btn-start-duel').addEventListener('click', () => openDuelModal());
  $('#btn-start-world').addEventListener('click', openWorldModal);
  $('#btn-world-go').addEventListener('click', runWorldSearch);
  $('#btn-world-here').addEventListener('click', () => { if (worldPick) startWorldAt(worldSpot(worldPick.lat, worldPick.lng, worldPick.name, worldPick.place)); });
  $('#btn-world-close').addEventListener('click', () => closeModal('#modal-world'));
  homeWorld = worldSearchBox($('#world-search'), $('#world-list'), startWorldAt);
  $('#world-search').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { const r = $('#world-list .travel-row'); if (r) { e.preventDefault(); r.focus(); } }
    if (e.key === 'Enter') runWorldSearch();
    if (e.key === 'Escape') closeModal('#modal-world');
    e.stopPropagation();
  });
}

// ---------- Réglages (clés, son) ----------
// Le dernier bouton cliqué : si une clé manque au lancement, on le reclique après l'enregistrement.
let lastClick = { el: null, t: 0 }, pendingLaunch = null;
function initSettings() {
  for (const { field } of keyFields) {
    $(field).addEventListener('input', () => editedKeys.add(field));
  }
  window.addEventListener('storage', (event) => {
    if (event.storageArea === localStorage && (event.key === null || keyFields.some(k => k.storage === event.key))) refreshKeys();
  });
  window.addEventListener('pageshow', () => refreshKeys());
  $('#remove-gemini').addEventListener('click', removeGeminiKey);
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (b && !b.closest('#modal-settings')) lastClick = { el: b, t: Date.now() };
  }, true);
  $('#btn-settings').addEventListener('click', () => openSettings());
  $('#btn-settings-cancel').addEventListener('click', closeSettings);
  $('#btn-settings-save').addEventListener('click', saveSettings);
  $('#modal-settings').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') saveSettings();
    if (e.key === 'Escape') { e.stopPropagation(); closeSettings(); }
  });
  applyPlate($('.top-plate .plate'), myPlate());
  $('#plate-pick').addEventListener('click', (e) => { const b = e.target.closest('.pp-opt'); if (b) choosePlate(b.dataset.cc); });
  // pseudo toujours centré et entier sur la plaque : la police rétrécit si le pseudo est long
  const fitName = () => { const i = $('#player-name'); i.style.fontSize = ''; const w = i.clientWidth; if (!w) return; const full = parseFloat(getComputedStyle(i).fontSize); let f = full; while (i.scrollWidth > w + 1 && f > full * .45) { f -= .5; i.style.fontSize = f + 'px'; } };
  window.fitPlateName = fitName;
  $('#player-name').addEventListener('input', fitName);
  addEventListener('resize', fitName);
  requestAnimationFrame(fitName); document.fonts && document.fonts.ready.then(fitName);
  $('#player-name').addEventListener('change', () => {
    const n = $('#player-name').value.trim().slice(0, 16);
    if (n) localStorage.setItem(NAME_STORAGE, n);
  });
}
function openSettings(need) {
  editedKeys.clear();
  refreshKeys();
  $('#settings-error').textContent = '';
  $('#settings-need').hidden = !need;
  $('#settings-need').textContent = need || '';
  $('#modal-settings').classList.toggle('needs-key', !!need);
  renderPlatePicker();
  $('#keys-box').open = !state.key || !!need; // clés déjà enregistrées : repliées
  $('#keys-sum').hidden = !state.key; // pas de clé : champs affichés directement
  openModal('#modal-settings');
  setTimeout(() => (need ? $('#api-key') : $('#btn-settings-save')).focus(), 30);
}
function closeSettings() { pendingLaunch = null; closeModal('#modal-settings'); }
function saveSettings() {
  try {
    for (const { field, storage, prop } of keyFields) {
      const value = $(field).value.trim();
      // Un champ vide ou inchangé ne doit jamais écraser une clé plus récente.
      if (editedKeys.has(field) && value && value !== state[prop] && (localStorage.getItem(storage) || '') === state[prop]) {
        localStorage.setItem(storage, value);
      }
    }
  } catch {
    $('#settings-error').textContent = 'Impossible d’enregistrer la clé dans ce navigateur.';
    return;
  }
  editedKeys.clear();
  readIdentity();
  if (pendingLaunch && !state.demo && !state.key) {
    $('#settings-error').textContent = 'Colle ta clé Google Maps pour lancer la partie.';
    $('#api-key').focus();
    return;
  }
  const go = pendingLaunch;
  pendingLaunch = null;
  closeModal('#modal-settings');
  if (go && document.contains(go)) go.click();
  else toast('Réglages enregistrés.');
}

// Vérifie pseudo + clé avant de jouer. Renvoie false (avec un message) si quelque chose manque.
// Une clé Google manquante ouvre les Réglages, puis le mode choisi repart tout seul.
function checkIdentity(showErr = homeError) {
  readIdentity();
  if (!state.name) {
    showErr('Choisis un pseudo sur la plaque en haut (il apparaît dans les duels).');
    const pl = $('#player-name');
    if (pl && $('#screen-home').classList.contains('active')) { pl.focus(); pl.closest('.plate').classList.remove('nudge'); void pl.offsetWidth; pl.closest('.plate').classList.add('nudge'); }
    return false;
  }
  if (!state.demo && !state.key) {
    pendingLaunch = lastClick.el && Date.now() - lastClick.t < 3000 ? lastClick.el : null;
    if (!$('#screen-home').classList.contains('active')) show('screen-home');
    setLoading(false);
    openSettings('Il faut ta clé Google Maps pour explorer Street View. Colle-la ci-dessous, la partie démarrera juste après.');
    return false;
  }
  return true;
}

function homeError(msg) {
  show('screen-home');
  setLoading(false);
  $('#home-error').textContent = msg;
}

// Seule une modification explicite dans les réglages écrit les clés.
const keyFields = [
  { field: '#api-key', storage: KEY_STORAGE, prop: 'key' },
  { field: '#gemini-key', storage: GEMINI_KEY_STORAGE, prop: 'geminiKey' },
];
const editedKeys = new Set();

function removeGeminiKey() {
  const saved = state.geminiKey;
  if (!saved || !confirm('Supprimer la clé Gemini de ce profil de navigateur ?')) return;
  if (localStorage.getItem(GEMINI_KEY_STORAGE) === saved) localStorage.removeItem(GEMINI_KEY_STORAGE);
  editedKeys.delete('#gemini-key');
  refreshKeys();
}

function refreshKeys() {
  const previousKey = state.geminiKey || state.key;
  for (const { field, storage, prop } of keyFields) {
    const saved = localStorage.getItem(storage) || '';
    if (state[prop] !== saved) editedKeys.delete(field);
    state[prop] = saved;
    if (!editedKeys.has(field)) $(field).value = saved;
  }
  $('#gemini-saved').hidden = !state.geminiKey || state.demo;
  if (previousKey && previousKey !== (state.geminiKey || state.key)) {
    geminiState = 'unknown';
    geminiWarned = false;
    if (typeof juryOff !== 'undefined') juryOff = false;
    lastIdentification = null;
    recognitionCache.clear();
  }
}

function readIdentity() {
  refreshKeys();
  state.name = $('#player-name').value.trim().slice(0, 16);
  if (state.name) localStorage.setItem(NAME_STORAGE, state.name);
}

function goHome() {
  window.PuzzleSpot?.reset();
  leaveDuel();
  stopTimed();
  state.bingo = null;
  state.wanted = null;
  state.daily = null;
  state.gameTimed = false;
  if (typeof bingoPanel === 'function') bingoPanel(false);
  clearSolo();
  state.noMove = false;
  $('#home-error').textContent = '';
  show('screen-home');
}

// Partie solo
// Partie avec objectifs (Car Bingo, Wanted, défi du jour) : gérée par modes-ui.js
const huntMode = () => !!(state.bingo || state.wanted || state.daily);

async function startGame(timedMs, mode) {
  window.PuzzleSpot?.reset();
  $('#home-error').textContent = '';
  closeModal('#modal-timed');
  if (!checkIdentity()) return false;
  state.bingo = (mode && mode.bingo) || null;
  state.wanted = (mode && mode.wanted) || null;
  state.daily = (mode && mode.daily) || null;
  state.gameTimed = !mode && Number.isFinite(timedMs) && timedMs > 0;
  const choice = $('#dest').value;
  const spot = mode ? mode.spot : choice === 'random' ? null : spotById(choice);
  state.noMove = false;
  try {
    await beginSession({ spot });
    if (Number.isFinite(timedMs) && timedMs > 0) startTimed(timedMs);
    if (huntMode()) modeStarted();
    return true;
  } catch (e) {
    console.error(e);
    state.bingo = null;
    state.wanted = null;
    state.daily = null;
    homeError(e.message || 'Impossible de démarrer.');
    return false;
  }
}

// ---------- Contre la montre (solo chronométré) ----------
// Le chrono ne compte que pour les prises de vue ; il se met en pause pendant l'aperçu d'un cliché et le menu pause.
function startTimed(ms, left) {
  stopTimed();
  const t = state.timed = { ms, endsAt: Date.now() + (left != null ? left : ms), pausedAt: 0, over: false };
  t.tick = setInterval(() => {
    if (state.timed !== t) return;
    if (t.pausedAt && Date.now() - t.pausedAt > CLOCK_PAUSE_MAX && !$('#modal-pause').classList.contains('open')) resumeTimed();
    renderTimedBar();
    if (!t.over && timedNow(t) >= t.endsAt) timedOver();
  }, 250);
  renderTimedBar();
  if (left == null && !huntMode()) toast(`⏱ Contre la montre : ${fmtClock(ms)} pour tes 10 clichés. C'est parti !`, 3000);
}
const timedNow = (t) => t.pausedAt || Date.now();
const fmtClock = (ms) => { const s = Math.ceil(Math.max(0, ms) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function timedLeft() { const t = state.timed; return t ? Math.max(0, t.endsAt - timedNow(t)) : 0; }
function pauseTimed() {
  const t = state.timed;
  if (!t || t.over || t.pausedAt) return;
  t.pausedAt = Date.now();
  renderTimedBar();
}
function resumeTimed() {
  const t = state.timed;
  if (!t || !t.pausedAt) return;
  t.endsAt += Date.now() - t.pausedAt;
  t.pausedAt = 0;
  renderTimedBar();
}
function stopTimed() {
  if (state.timed) clearInterval(state.timed.tick);
  state.timed = null;
  if (!state.live) $('#duel-bar').hidden = true;
}
function timedOver() {
  if(window.PuzzleSpot?.active()){window.PuzzleSpot.finish(false);return;}
  const t = state.timed;
  t.over = true;
  renderTimedBar();
  if (!$('#screen-game').classList.contains('active')) return;
  if (state.shots.length) {
    toast(`⏱ Temps écoulé ! ${state.shots.length} cliché${state.shots.length > 1 ? 's' : ''} en ${fmtClock(t.ms)}. Choisis tes meilleurs.`, 4500);
    goToSelection();
  } else {
    toast('⏱ Temps écoulé, et aucun cliché… Retente ta chance !', 4500);
    stopTimed();
    goHome();
  }
}
function renderTimedBar() {
  const t = state.timed;
  if (state.live) return;
  const bar = $('#duel-bar');
  const hunt = huntMode() && typeof modeChipHtml === 'function';
  const visible = (!!t || hunt) && $('#screen-game').classList.contains('active');
  bar.hidden = !visible;
  if (!visible) return;
  if(window.PuzzleSpot?.active()){bar.innerHTML=window.PuzzleSpot.clockHtml(t);return;}
  if (!t) { bar.innerHTML = modeChipHtml(); return; } // sans chrono (Car Bingo illimité) : seulement le bouton de la grille
  const left = timedLeft();
  const low = !t.over && left <= 15000;
  bar.innerHTML = `<span class="clock${low ? ' low' : ''}">${t.pausedAt ? '⏸ ' : ''}${t.over ? '0:00' : fmtClock(left)}</span>
    ${huntMode() && typeof modeChipHtml === 'function' ? modeChipHtml() : `<span class="opp">Contre la montre · <b>${fmtClock(t.ms)}</b> · 📷 ${state.shots.length}/${MAX_SHOTS}</span>`}`;
}

// Démarre une séance photo : soit vers une ville (spot), soit au départ imposé d'un duel (start)
async function beginSession({ spot, start, oppName }) {
  clearYearChoice();
  clearSolo();
  stopTimed();
  state.shots = [];
  state.selected = [];
  state.edits = {};
  state.start = null;
  state.origin = null;
  state.spot = null;
  state.imgCache.clear();
  recognitionCache.clear();
  show('screen-game');
  setAiming(false);
  renderFilm();
  renderStrip();
  if (state.demo) initDemo();
  else {
    setLoading(true, 'Chargement de Google Street View…');
    await loadMaps(state.key);
    initPano();
  }
  applyMoveMode();
  if (start) return travelToStart(start, oppName);
  if (!spot) {
    // Tirage sans remise, limité à quatre villes comme en duel.
    const pool = [...SPOTS];
    for (let i = 0; i < 4 && pool.length; i++) {
      const candidate = pick(pool);
      pool.splice(pool.indexOf(candidate), 1);
      if (await travelTo(candidate, true)) return;
    }
    throw new Error('Impossible de trouver une rue de départ. Réessaie.');
  }
  const found = await travelTo(spot, true);
  // En duel, l’hôte gère les nouvelles tentatives entre les manches.
  if (!found && !state.live) throw new Error(`Pas de Street View trouvée à ${spot.name}, essaie une autre ville.`);
}

// Mode « sans bouger » : on photographie uniquement depuis le point de départ
function applyMoveMode() {
  const fixed = !!state.noMove;
  // en duel, pas de changement de ville pendant une manche (l'hôte change de lieu entre les manches)
  $('#hud-loc').classList.toggle('locked', fixed || !!state.live || !!state.daily || !!window.PuzzleSpot?.active());
  closeTravelMenu();
  $('#btn-back-start').hidden = fixed;
  $('#hud-mode').hidden = !fixed;
  yearsOnPano();
  if (state.pano) state.pano.setOptions({ linksControl: !fixed, clickToGo: !fixed });
}

// ---------- Mini-carte ----------
function bindMinimap() {
  const box = $('#minimap'), button = $('#btn-minimap-size');
  let pinned = false, hoverTimer, waitForExit = false;
  // La carte réapparaît sous le pointeur après « Garder ». Ce n'est pas
  // une entrée volontaire : attendre une sortie avant le prochain survol.
  let mouseX = -1, mouseY = -1;
  function rememberMouse(e) {
    if (e.pointerType !== 'mouse') return;
    mouseX = e.clientX;
    mouseY = e.clientY;
  }
  document.addEventListener('pointermove', rememberMouse, true);
  document.addEventListener('pointerdown', rememberMouse, true);
  box.addEventListener('previewclosed', () => {
    pinned = false;
    size(false);
    const r = box.getBoundingClientRect();
    waitForExit = mouseX >= r.left && mouseX < r.right && mouseY >= r.top && mouseY < r.bottom;
  });
  function size(big) {
    clearTimeout(hoverTimer);
    box.classList.toggle('big', big);
    button.setAttribute('aria-pressed', String(pinned));
    button.title = pinned ? 'Réduire la mini-carte' : big ? 'Épingler la carte' : 'Agrandir la mini-carte';
    button.setAttribute('aria-label', button.title);
    button.querySelector('span').textContent = pinned ? '⤡' : big ? '⚑' : '⤢';
  }
  box.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse' && !pinned && !waitForExit) hoverTimer = setTimeout(() => size(true), 120);
  });
  box.addEventListener('pointerleave', () => {
    waitForExit = false;
    if (!pinned) size(false);
  });
  button.addEventListener('click', () => { pinned = !pinned; size(pinned); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && box.classList.contains('big') && !anyModalOpen()) {
      e.stopPropagation();
      pinned = false;
      size(false);
    }
  }, true);
  box.addEventListener('transitionend', e => {
    if (e.target === box && e.propertyName === 'width' && state.minimap && state.pano?.getPosition()) {
      state.minimap.setCenter(state.pano.getPosition());
    }
  });
  return () => { pinned = false; size(false); };
}

function initMinimap() {
  const box = $('#minimap');
  if (state.demo || !window.google || !google.maps) { box.hidden = true; return; }
  box.hidden = false;
  if (state.minimap) return;
  // boutons + / − : zoomer et dézoomer sans limite pratique (monde entier ↔ rue)
  for (const [id, d] of [['#btn-minimap-in', 1], ['#btn-minimap-out', -1]]) {
    $(id).addEventListener('click', (e) => { e.stopPropagation(); state.minimap.setZoom(clamp(Math.round(state.minimap.getZoom()) + d, 1, 21)); });
  }
  state.minimap = new google.maps.Map($('#minimap-map'), {
    // molette et pincement sans Ctrl (comme sur GeoGuessr), du monde entier (zoom 1) jusqu'à la rue (zoom 21)
    zoom: 16, minZoom: 1, maxZoom: 21, disableDefaultUI: true, clickableIcons: false, keyboardShortcuts: false,
    gestureHandling: 'greedy', backgroundColor: '#f2f3f5',
    styles: [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }],
  });
  state.minimapMarker = new google.maps.Marker({
    map: state.minimap, clickable: false,
    icon: { path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW, scale: 5, fillColor: '#e10600', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2, rotation: 0 },
  });
  const update = () => {
    const pos = state.pano && state.pano.getPosition();
    if (!pos) return;
    state.minimapMarker.setPosition(pos);
    state.minimap.panTo(pos);
  };
  state.pano.addListener('position_changed', update);
  // la flèche de la mini-carte est redessinée au plus ~10 fois par seconde (pov_changed arrive à chaque image)
  let lastRot = 0, rotTimer = null;
  const rotate = () => {
    rotTimer = null;
    lastRot = performance.now();
    const icon = state.minimapMarker.getIcon();
    state.minimapMarker.setIcon({ ...icon, rotation: Math.round(state.pano.getPov().heading) });
  };
  state.pano.addListener('pov_changed', () => {
    if (rotTimer) return;
    rotTimer = setTimeout(rotate, Math.max(0, 100 - (performance.now() - lastRot)));
  });
  update();
}

const spotById = (id) => (typeof id === 'string' && id.startsWith('w|') ? parseWorldId(id) : null) || SPOTS.find((s) => s.id === (id === 'roppongi' ? 'tokyo' : id)) || SPOTS[0];

// ---------- Open World : n'importe quel endroit sur Terre ----------
// L'identifiant contient tout (coordonnées + nom) : il passe tel quel dans les sauvegardes et les duels.
function worldSpot(lat, lng, name, place) {
  const clean = (t) => String(t || '').replace(/\|/g, ' ').slice(0, 60);
  const n = clean(name) || 'Open World', pl = clean(place) || 'Open World';
  return { id: `w|${(+lat).toFixed(5)}|${(+lng).toFixed(5)}|${n}|${pl}`, name: n, place: pl, points: [[+lat, +lng]], world: true };
}
function parseWorldId(id) {
  const [, lat, lng, name, place] = id.split('|');
  if (!Number.isFinite(+lat) || !Number.isFinite(+lng)) return null;
  return { id, name: name || 'Open World', place: place || 'Open World', points: [[+lat, +lng]], world: true };
}

// Recherche d'un lieu : coordonnées ou lien Google Maps collé, sinon géocodage Google
async function searchWorld(q) {
  q = q.trim();
  const m = q.match(/@?(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) {
    return [{ name: `${(+m[1]).toFixed(4)}, ${(+m[2]).toFixed(4)}`, place: 'Coordonnées GPS', lat: +m[1], lng: +m[2] }];
  }
  if (state.demo) throw new Error('L\'Open World a besoin de Google Street View : il ne marche pas en mode démo.');
  await loadMaps(state.key);
  let res;
  try {
    res = await new google.maps.Geocoder().geocode({ address: q, language: LANG });
  } catch (e) {
    const code = (e && (e.code || e.message)) || '';
    if (/ZERO_RESULTS/.test(code)) return [];
    if (/REQUEST_DENIED|not authorized|not activated/i.test(code)) {
      throw new Error('Recherche refusée : active « Geocoding API » sur ta clé Google (console.cloud.google.com).');
    }
    throw new Error('Recherche impossible pour le moment.');
  }
  return (res.results || []).slice(0, 6).map((r) => {
    const parts = r.formatted_address.split(',').map((t) => t.trim());
    const loc = r.geometry.location;
    return { name: parts[0], place: parts.slice(1).join(', ') || parts[0], lat: loc.lat(), lng: loc.lng() };
  });
}

// Suggestions pendant la frappe : Photon (données OpenStreetMap), gratuit et sans clé
const suggestCache = new Map();
let suggestCtl = null;
async function photonSuggest(q) {
  q = q.trim();
  if (q.length < 2) return [];
  // priorité aux lieux proches : position actuelle en jeu, sinon dernier lieu Open World, sinon la France
  const b = suggestBias();
  const numbered = /^\d/.test(q);
  const ck = `${q}|${b.lat.toFixed(1)},${b.lng.toFixed(1)}`;
  if (suggestCache.has(ck)) return suggestCache.get(ck);
  if (suggestCtl) suggestCtl.abort();
  suggestCtl = new AbortController();
  const params = new URLSearchParams({ q, limit: numbered ? '12' : '8', lang: ['en', 'de', 'fr'].includes(LANG) ? LANG : 'en', lat: b.lat.toFixed(4), lon: b.lng.toFixed(4), zoom: String(b.zoom), location_bias_scale: '0.3' });
  // une adresse qui commence par un numéro : on cherche des adresses précises et des rues
  if (numbered) { params.append('layer', 'house'); params.append('layer', 'street'); }
  const r = await fetch(`https://photon.komoot.io/api/?${params}`, { signal: suggestCtl.signal });
  if (!r.ok) throw new Error('suggestions indisponibles');
  const j = await r.json();
  const seen = new Set();
  const out = [];
  for (const f of j.features || []) {
    const p = f.properties || {};
    const [lng, lat] = (f.geometry && f.geometry.coordinates) || [];
    const street = p.street ? `${p.housenumber ? p.housenumber + ' ' : ''}${p.street}` : '';
    const name = (p.housenumber && street) || p.name || street || p.city || p.country;
    const town = p.city && p.city !== name ? (p.postcode ? `${p.postcode} ${p.city}` : p.city) : '';
    const place = [p.name && p.name !== name ? p.name : (street && street !== name ? street : ''), town, p.state !== name ? p.state : '', p.country !== name ? p.country : ''].filter(Boolean).join(', ');
    const key = `${name}|${place}`;
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || seen.has(key)) continue;
    seen.add(key);
    out.push({ name, place: place || 'Open World', lat, lng, cc: (p.countrycode || '').toLowerCase() });
  }
  // ce qui commence exactement par le texte tapé passe en premier (ex. « 1560 avenue » → 1560 Avenue de l'Europe)
  const nq = normTxt(q);
  const score = (f) => (normTxt(f.name).startsWith(nq) ? 0 : normTxt(`${f.name} ${f.place}`).includes(nq) ? 1 : 2);
  out.sort((x, y) => score(x) - score(y));
  suggestCache.set(ck, out);
  return out;
}
const normTxt = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const LAST_WORLD = 'superspot.lastWorld';
// Derniers lieux Open World choisis à la main : proposés en tête du menu Voyager
const RECENT_WORLD = 'superspot.recentWorld';
function recentWorld() { try { return (JSON.parse(localStorage.getItem(RECENT_WORLD) || '[]') || []).map(parseWorldId).filter(Boolean); } catch (e) { return []; } }
function rememberWorld(spot) {
  const ids = [spot.id, ...recentWorld().map((s) => s.id).filter((id) => id !== spot.id)].slice(0, 4);
  try { localStorage.setItem(RECENT_WORLD, JSON.stringify(ids)); } catch (e) { /* rien */ }
}
function suggestBias() {
  try {
    if (state.spot && state.pano && document.body.dataset.screen === 'screen-game' && !state.demo) {
      const ll = state.pano.getPosition();
      if (ll) return { lat: ll.lat(), lng: ll.lng(), zoom: 10 };
    }
    const last = JSON.parse(localStorage.getItem(LAST_WORLD) || 'null');
    if (last && Number.isFinite(last.lat)) return { lat: last.lat, lng: last.lng, zoom: 8 };
  } catch (e) { /* rien */ }
  return { lat: 46.6, lng: 2.4, zoom: 5 }; // France
}
// drapeau du pays en image (Windows n'affiche pas les émojis de drapeaux)
function flagHtml(cc) {
  return /^[a-z]{2}$/.test(cc || '') ? `<img class="flag" src="https://flagcdn.com/w40/${cc}.png" alt="${cc.toUpperCase()}" width="20" height="15" loading="lazy" onerror="this.outerHTML='<span class=&quot;flag flag-txt&quot;>${cc.toUpperCase()}</span>'">` : '<span class="flag flag-none">📍</span>';
}
// Suggestions Google (les mêmes que Google Maps) : « Places API (New) » doit être activée sur la clé.
// Sinon on se rabat sur Photon / OpenStreetMap.
let gPlaces = null, gPlacesOff = false, gSession = null;
async function googleSuggest(q) {
  if (gPlacesOff || state.demo || !state.key) return null;
  try {
    await loadMaps(state.key);
    if (!gPlaces) gPlaces = await google.maps.importLibrary('places');
    if (!gSession) gSession = new gPlaces.AutocompleteSessionToken();
    const b = suggestBias();
    const { suggestions } = await gPlaces.AutocompleteSuggestion.fetchAutocompleteSuggestions({
      input: q, sessionToken: gSession, language: LANG,
      locationBias: { center: { lat: b.lat, lng: b.lng }, radius: 50000 },
    });
    return (suggestions || []).filter((x) => x.placePrediction).map((x) => {
      const p = x.placePrediction;
      const sec = p.secondaryText ? p.secondaryText.text : '';
      return { name: p.mainText ? p.mainText.text : p.text.text, place: sec, cc: countryCode(sec), gp: p };
    });
  } catch (e) {
    console.warn('Suggestions Google indisponibles, repli sur OpenStreetMap', e);
    gPlacesOff = true;
    return null;
  }
}
async function suggestPlaces(q) {
  const g = await googleSuggest(q);
  if (g && g.length) return g;
  return photonSuggest(q);
}
// « …, Montpellier, France » → « fr » (pour le drapeau)
let countryNames = null;
function countryCode(text) {
  const last = String(text).split(',').pop().trim().toLowerCase();
  if (!last) return '';
  if (!countryNames) {
    countryNames = new Map();
    try {
      const dn = new Intl.DisplayNames([LANG], { type: 'region' });
      const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      for (const a of A) for (const b of A) {
        const c = a + b, n = dn.of(c);
        if (n && n !== c && !countryNames.has(n.toLowerCase())) countryNames.set(n.toLowerCase(), c.toLowerCase());
      }
      countryNames.set('usa', 'us'); countryNames.set('royaume-uni', 'gb'); countryNames.set('uk', 'gb');
    } catch (e) { /* navigateur ancien */ }
  }
  return countryNames.get(last) || '';
}
// Coordonnées d'une suggestion (une requête de plus pour les suggestions Google)
async function suggestToSpot(f) {
  if (f.gp) {
    const place = f.gp.toPlace();
    await place.fetchFields({ fields: ['location', 'addressComponents'] });
    gSession = null; // la session Google se termine au choix d'un lieu
    const comp = (place.addressComponents || []).find((c) => (c.types || []).includes('country'));
    if (comp && !f.cc) f.cc = String(comp.shortText || '').toLowerCase();
    return worldSpot(place.location.lat(), place.location.lng(), f.name, f.place);
  }
  return worldSpot(f.lat, f.lng, f.name, f.place);
}
function suggestRow(f, onPick) {
  const b = el('button', 'travel-row suggest-row', `<b>${flagHtml(f.cc)}${esc(f.name)}</b><small>${esc(f.place)}</small>`);
  b.addEventListener('click', async () => {
    try { onPick(await suggestToSpot(f)); } catch (e) { console.error(e); toast('Impossible de localiser ce lieu.', 3000); }
  });
  return b;
}
// Lance les suggestions après une courte pause dans la frappe ; render(items) seulement si le texte n'a pas changé
let suggestTimer = 0;
function scheduleSuggest(input, render) {
  clearTimeout(suggestTimer);
  const q = input.value.trim();
  if (q.length < 2 || state.demo) { render(null); return; }
  suggestTimer = setTimeout(async () => {
    try {
      const items = await suggestPlaces(q);
      if (input.value.trim() === q) render(items);
    } catch (e) { if (e.name !== 'AbortError') render(null); }
  }, 220);
}

// Affiche les résultats dans une liste ; chaque résultat appelle onPick(spot)
async function renderWorldResults(list, q, onPick) {
  list.innerHTML = '';
  list.appendChild(el('p', 'muted small travel-empty', `🌍 Recherche de « ${esc(q)} »…`));
  try {
    const found = await searchWorld(q);
    list.innerHTML = '';
    if (!found.length) list.appendChild(el('p', 'muted small travel-empty', 'Aucun lieu trouvé. Essaie avec la ville ou le pays.'));
    for (const f of found) {
      const b = el('button', 'travel-row', `<b>${esc(f.name)}</b><small>${esc(f.place)}</small><i>🌍</i>`);
      b.addEventListener('click', () => onPick(worldSpot(f.lat, f.lng, f.name, f.place)));
      list.appendChild(b);
    }
    const first = list.querySelector('.travel-row');
    if (first) first.focus({ preventScroll: true });
  } catch (e) {
    list.innerHTML = '';
    list.appendChild(el('p', 'small travel-empty world-error', esc(e.message || 'Recherche impossible.')));
  }
}

// ---------------------------------------------------------------------
//  Google Maps / Street View
// ---------------------------------------------------------------------
function loadMaps(key) {
  if (window.google && google.maps && google.maps.StreetViewPanorama) return Promise.resolve();
  return new Promise((resolve, reject) => {
    window.__superspotMapsReady = () => resolve();
    // Appelé par Google si la clé est invalide ou l'API non activée
    window.gm_authFailure = () => homeError('Google a refusé la clé API. Vérifie qu\'elle est correcte et que « Maps JavaScript API » est activée.');
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&language=fr&callback=__superspotMapsReady`;
    s.async = true;
    s.onerror = () => reject(new Error('Impossible de charger Google Maps (connexion internet ?).'));
    document.head.appendChild(s);
  });
}

function initPano() {
  $('#pano').hidden = false;
  $('#demo-scene').hidden = true;
  if (state.pano) { initMinimap(); return; }
  state.sv = new google.maps.StreetViewService();
  state.pano = new google.maps.StreetViewPanorama($('#pano'), {
    // Comme GeoGuessr : pas d'adresse, pas de noms de rue
    addressControl: false,
    showRoadLabels: false,
    fullscreenControl: false,
    motionTracking: false,
    motionTrackingControl: false,
    zoomControl: false,
    panControl: false,
    enableCloseButton: false,
    linksControl: true,
    clickToGo: true,
    visible: true,
    keyboardShortcuts: false, // les flèches sont gérées par le jeu (avance continue, voir stepKeys)
  });
  state.pano.addListener('links_changed', onStepLinks);
  state.pano.addListener('zoom_changed', () => {
    const z = state.pano.getZoom();
    if (z < ZOOM_MIN || z > ZOOM_MAX) state.pano.setZoom(clamp(z, ZOOM_MIN, ZOOM_MAX));
    updateFocal();
  });
  state.pano.addListener('pano_changed', () => {
    // mode sans bouger : on revient au départ si le joueur a quand même avancé (flèches du clavier…)
    const o = state.origin;
    if (state.noMove && o && o.pano && state.pano.getPano() !== o.pano) { state.pano.setPano(o.pano); return; }
    checkStuck();
    yearsOnPano();
    panoMetaSoon();
  });
  // boussole : une seule mise à jour par image affichée
  let compassFrame = 0;
  state.pano.addListener('pov_changed', () => {
    if (compassFrame) return;
    compassFrame = requestAnimationFrame(() => { compassFrame = 0; updateCompass(state.pano.getPov().heading); });
  });
  initMinimap();
}

// Par défaut, on reste sur les vues Google. Les parcours contributifs vérifiés
// demandent deux directions de déplacement à proximité du point exact.
async function findPanorama(lat, lng, wide, communityRoute = false) {
  const S = google.maps.StreetViewSource;
  const source = communityRoute ? S.DEFAULT : S.GOOGLE || S.OUTDOOR;
  const radii = communityRoute ? [30] : wide ? [60, 250, 1000, 5000, 20000] : [80, 250, 800];
  for (const radius of radii) {
    try {
      const { data } = await state.sv.getPanorama({
        location: { lat, lng },
        radius,
        sources: [source],
        preference: google.maps.StreetViewPreference.NEAREST,
      });
      if (!data?.location?.pano) continue;
      const exits = new Set(data.links?.map(link => link?.pano).filter(Boolean));
      exits.delete(data.location.pano);
      if (exits.size >= (communityRoute ? 2 : 1)) return data;
    } catch (e) {
      // Ne pas multiplier les requêtes en cas de panne ou de refus de l’API.
      if (!String(e?.code || e?.status || e).includes('ZERO_RESULTS')) throw e;
    }
  }
  return null;
}

// Si le joueur arrive quand même sur une vue sans issue, on le prévient.
function checkStuck() {
  clearTimeout(checkStuck._t);
  checkStuck._t = setTimeout(() => {
    const links = state.pano && state.pano.getLinks();
    if (links && links.length === 0) toast('Pas de route ici : clique sur le nom de la ville, en haut, pour changer de lieu.', 4000);
  }, 1500);
}

function setHudSpot(spot) {
  state.spot = spot;
  $('#hud-city').textContent = spot.st ? `${spot.name}, ${spot.st}` : spot.name;
  $('#hud-place').textContent = spot.place;
  sendStatus();
}

async function travelTo(spot, starting = false) {
  try {
    return await loadDestination(spot, starting);
  } catch (e) {
    if (starting) throw e;
    console.warn('Street View', e);
    toast('Impossible de trouver une rue de départ. Réessaie.', 3500);
    return false;
  } finally {
    setLoading(false);
  }
}

async function loadDestination(spot, starting) {
  closeModal('#modal-travel');
  // défi du jour : point et orientation de départ identiques pour tous
  const heading = spot.fixedHeading ?? spot.startHeading ?? rand(0, 360);

  if (state.demo) {
    setHudSpot(spot);
    state.demoView = { heading, zoom: 1, seed: Math.floor(rand(1, 99999)) };
    if (!state.start) state.start = { s: spot.id, d: state.demoView.seed, h: r1(heading) };
    state.origin = { spot, heading, seed: state.demoView.seed };
    drawDemo();
    updateFocal();
    toast(`Bienvenue à ${spot.name} !`);
    return true;
  }

  setLoading(true, `Direction ${spot.name}…`);
  let points = spot.fixedHeading != null ? [...spot.points] : [...spot.points].sort(() => Math.random() - 0.5);
  // duel, ville choisie : chaque manche part d'un autre point de départ de la ville, et plus loin (±400 m)
  const lv = state.live, later = lv && lv.round > 1 && !spot.world;
  if (later) {
    const usedPts = lv.usedPts || [];
    points = [...points.filter((pt) => !usedPts.includes(`${spot.id}|${pt}`)), ...points.filter((pt) => usedPts.includes(`${spot.id}|${pt}`))];
  }
  let data = null;
  for (const [lat, lng] of points) {
    if (spot.communityRoute) {
      data = await findPanorama(lat, lng, false, true);
    } else if (later) {
      data = await findPanorama(lat + rand(-0.004, 0.004), lng + rand(-0.004, 0.004));
    } else {
      // petit décalage aléatoire pour ne jamais apparaître exactement au même endroit
      // Open World : point exact au départ ; en duel, manches suivantes dans une autre rue à quelques centaines de mètres
      const spread = spot.world && state.live && state.live.round > 1 ? 0.004 : 0;
      data = spot.fixedHeading != null ? await findPanorama(lat, lng) : spot.world ? await findPanorama(lat + rand(-spread, spread), lng + rand(-spread, spread), true) : await findPanorama(lat + rand(-0.005, 0.005), lng + rand(-0.005, 0.005)); // ±500 m : départ différent à chaque partie
    }
    if (data && lv && !spot.world) lv.usedPts = [...(lv.usedPts || []), `${spot.id}|${[lat, lng]}`];
    if (data) break;
  }
  if (!data) {
    if (!starting) toast(`Pas de Street View trouvée à ${spot.name}, essaie une autre ville.`, 3500);
    return false;
  }
  // Conserver la ville et le point de retour précédents jusqu’à trouver une rue.
  setHudSpot(spot);
  if (!spot.world && data.location.description) $('#hud-place').textContent = data.location.description; // rue réelle du point de départ
  state.origin = { spot, pano: data.location.pano, heading };
  showPano(data.location.pano, heading);
  if (spot.world) try { localStorage.setItem(LAST_WORLD, JSON.stringify({ lat: spot.points[0][0], lng: spot.points[0][1] })); rememberWorld(spot); } catch (e) { /* rien */ }
  if (!state.start) state.start = { s: spot.id, p: data.location.pano, h: r1(heading) };
  toast(`Bienvenue à ${spot.name} !`);
  return true;
}

// Départ imposé par un duel : même rue, même direction que l'adversaire
async function travelToStart(st, oppName) {
  setLoading(false); // sinon « Chargement de Google Street View… » reste affiché chez l'invité
  const spot = spotById(st.s);
  setHudSpot(spot);
  state.start = st;
  if (st.d != null) {
    if (!state.demo) { await travelTo(spot); return; } // défi créé en mode démo
    state.demoView = { heading: st.h, zoom: 1, seed: st.d };
    drawDemo();
    updateFocal();
  } else if (state.demo) {
    state.demoView = { heading: st.h, zoom: 1, seed: Math.floor(rand(1, 99999)) };
    drawDemo();
    updateFocal();
  } else {
    showPano(st.p, st.h);
  }
  state.origin = { spot, pano: st.p, heading: st.h, seed: state.demoView.seed };
  toast(`Même départ que ${oppName || 'ton adversaire'} : c'est parti !`, 3000);
}

// ---------- Déplacement au clavier (flèches) ----------
// Flèche maintenue : on avance de vue en vue tant que la touche reste enfoncée.
// Haut = devant, bas = derrière, gauche/droite = rue sur le côté (seulement si elle existe).
const STEP_KEYS = { ArrowUp: 0, ArrowDown: 180, ArrowLeft: -90, ArrowRight: 90 };
const STEP_GAP = 260;     // pause minimale entre deux pas (ms)
const STEP_MAX_ANGLE = 60; // écart maximal entre la direction voulue et la rue
const stepKeys = { held: [], waiting: false, last: 0, t: 0 };

function angleGap(a, b) { const d = Math.abs((((a - b) % 360) + 360) % 360); return d > 180 ? 360 - d : d; }

function canStep() {
  return !state.demo && state.pano && $('#screen-game').classList.contains('active')
    && !anyModalOpen() && !state.aiming && !(state.timed && state.timed.over);
}

function stepOnce() {
  clearTimeout(stepKeys.t);
  const key = stepKeys.held[stepKeys.held.length - 1];
  if (key == null || !canStep()) { stepKeys.held = []; return; }
  const wait = STEP_GAP - (Date.now() - stepKeys.last);
  if (wait > 0) { stepKeys.t = setTimeout(stepOnce, wait); return; }
  const target = state.pano.getPov().heading + STEP_KEYS[key];
  let best = null;
  for (const l of state.pano.getLinks() || []) {
    const g = angleGap(l.heading, target);
    if (l.pano && g <= STEP_MAX_ANGLE && (!best || g < best.g)) best = { g, pano: l.pano };
  }
  if (!best) return; // pas de rue dans cette direction : on ne bouge pas
  stepKeys.last = Date.now();
  stepKeys.waiting = true;
  state.pano.setPano(best.pano); // la vue garde son orientation
  stepKeys.t = setTimeout(onStepLinks, 1500); // filet si la vue suivante tarde
}

function onStepLinks() {
  if (!stepKeys.waiting) return;
  stepKeys.waiting = false;
  if (stepKeys.held.length) stepOnce();
}

function onStepKeyDown(e) {
  if (!(e.key in STEP_KEYS)) return;
  // aperçu agrandi : ← → passent d'une capture à l'autre
  if (previewBig() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault(); e.stopPropagation();
    previewStep(e.key === 'ArrowLeft' ? -1 : 1);
    return;
  }
  if (!canStep()) return;
  if (e.target.closest && e.target.closest('input, textarea, select, .travel-menu, .modal, .year-panel')) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.repeat) return;
  stepKeys.held = stepKeys.held.filter((k) => k !== e.key).concat(e.key);
  if (!stepKeys.waiting) stepOnce();
}

function onStepKeyUp(e) {
  if (!(e.key in STEP_KEYS)) return;
  stepKeys.held = stepKeys.held.filter((k) => k !== e.key);
}

// ---------- Lieu exact d'un cliché ----------
const r6 = (x) => Math.round(x * 1e6) / 1e6;
let geocodeOff = false; // l'API Geocoding n'est pas activée sur la clé : on n'insiste pas

// Adresse précise (n°, rue, code postal, ville) si l'API Geocoding est autorisée ; sinon on garde celle de Street View
function locateShot(shot) {
  if (geocodeOff || !shot.ll || !window.google || !google.maps || !google.maps.Geocoder) return;
  locateShot.g = locateShot.g || new google.maps.Geocoder();
  locateShot.g.geocode({ location: { lat: shot.ll[0], lng: shot.ll[1] } }).then(({ results }) => {
    const r = (results || []).find((x) => x.types.includes('street_address') || x.types.includes('premise')) || (results || [])[0];
    if (r && r.formatted_address) { shot.addr = r.formatted_address.replace(/, France$/, '').slice(0, 120); refreshLoc(shot); }
  }).catch((e) => { if (/DENIED|not authorized|not activated/i.test(String(e && (e.code || e.message)))) geocodeOff = true; });
}

function mapsUrl(shot) {
  if (shot.pano) {
    const q = new URLSearchParams({ api: '1', map_action: 'pano', pano: shot.pano, heading: Math.round(shot.heading || 0), pitch: Math.round(shot.pitch || 0), fov: Math.round(clamp(shot.fov || 90, 10, 100)) });
    return 'https://www.google.com/maps/@?' + q;
  }
  return shot.ll ? `https://www.google.com/maps/search/?api=1&query=${shot.ll[0]},${shot.ll[1]}` : '';
}

function locText(shot) {
  if (!shot.addr) return shot.city || '';
  return shot.addr.toLowerCase().includes(String(shot.city || '').toLowerCase()) ? shot.addr : `${shot.addr}, ${shot.city}`;
}

function locHtml(shot) {
  const url = mapsUrl(shot);
  if (!url) return '';
  return `<div class="shot-loc" data-loc="${esc(shot.id)}"><span title="Lieu exact du cliché">📍 <span class="loc-txt">${esc(locText(shot))}</span></span>`
    + ` <a href="${esc(url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Voir sur Google Maps ↗</a></div>`;
}

function refreshLoc(shot) {
  document.querySelectorAll(`.shot-loc[data-loc="${CSS.escape(shot.id)}"] .loc-txt`).forEach((n) => { n.textContent = locText(shot); });
}

// ---------- Autres années de prise de vue (« machine à remonter le temps » de Street View) ----------
// La réponse de getPanorama contient un champ « time », NON DOCUMENTÉ par Google (choix de l'utilisateur le 14/12/2026) :
// la liste des passages de la Google Car au même endroit, chacun avec son identifiant d'image et sa date.
// Si Google le retire, le bouton dit simplement qu'il n'y a pas d'autre année.
function panoYears(data) {
  const seen = new Set();
  const list = (Array.isArray(data && data.time) ? data.time : []).map((t) => {
    if (!t || typeof t.pano !== 'string') return null;
    const d = Object.values(t).find((v) => v instanceof Date && !isNaN(v));
    return d ? { pano: t.pano, d } : null;
  }).filter((x) => x && !seen.has(x.pano) && seen.add(x.pano));
  return list.sort((a, b) => b.d - a.d);
}
const yearLabel = (d) => d.toLocaleDateString(LOC, { month: 'short', year: 'numeric' });
// Seule une sélection explicite active la recherche pendant les déplacements.
let preferredDate = null, yearPicked = '', yearTimer, yearRequest = 0;
function clearYearChoice() {
  clearTimeout(yearTimer);
  yearRequest++;
  preferredDate = null;
  yearPicked = '';
  $('#year-cur').textContent = 'Année';
  $('#btn-year').classList.remove('picked', 'unavailable');
  $('#btn-year').title = 'Voir cette rue à une autre date';
}
function captureDates(data, id) {
  const list = panoYears(data);
  const match = /^(\d{4})(?:-(\d{2}))?$/.exec(data?.imageDate || '');
  if (match && !list.some(x => x.pano === id)) {
    list.push({ pano: id, d: new Date(+match[1], (+match[2] || 1) - 1, 1) });
  }
  return list.sort((a, b) => b.d - a.d);
}
function pickDate(it) {
  yearPicked = it.pano;
  const label = String(it.d.getFullYear());
  if ($('#year-cur').textContent !== label) $('#year-cur').textContent = label;
  $('#btn-year').classList.add('picked');
  $('#btn-year').classList.remove('unavailable');
  $('#btn-year').title = yearLabel(it.d) + ' · Changer de date';
  if (it.pano !== state.pano.getPano()) state.pano.setPano(it.pano);
}
function yearsOnPano() {
  const box = $('#hud-year');
  if(window.PuzzleSpot?.active()){box.hidden=true;return;}
  clearTimeout(yearTimer);
  const request = ++yearRequest;
  box.hidden = state.demo || !state.pano || !!state.noMove;
  closeYears();
  if (box.hidden || !preferredDate) return;
  const id = state.pano.getPano();
  if (!id || id === yearPicked) return;
  yearPicked = '';
  // Laisser Street View enchaîner les pas sans changer le libellé ni la vue.
  // Une seule vérification après la pause, même si les liens chargent lentement.
  const current = () => request === yearRequest && state.pano.getPano() === id &&
    !state.noMove && !state.aiming && $('#screen-game').classList.contains('active');
  async function checkYear() {
    if (!current()) return;
    if (stepKeys.held.length) {
      yearTimer = setTimeout(checkYear, 250);
      return;
    }
    let data;
    try { ({ data } = await state.sv.getPanorama({ pano: id })); }
    catch { return; } // Une panne ne signifie pas que l'année est absente.
    if (!current()) return;
    if (stepKeys.held.length) { yearsOnPano(); return; }
    const dates = captureDates(data, id);
    const year = preferredDate.getFullYear();
    const matches = dates.filter(x => x.d.getFullYear() === year);
    // Garder le panorama déjà affiché, même si un autre mois est plus proche.
    const best = matches.find(x => x.pano === id) ||
      matches.sort((a, b) => Math.abs(a.d - preferredDate) - Math.abs(b.d - preferredDate))[0];
    if (best) { pickDate(best); return; }
    const actual = dates.find(x => x.pano === id);
    yearPicked = id;
    $('#btn-year').classList.add('unavailable');
    $('#btn-year').title = (actual ? yearLabel(actual.d) + ' · ' : '') +
      `${year} indisponible ici. Reprise dès que possible.`;
  }
  yearTimer = setTimeout(checkYear, 850);
}
function dismissYears() {
  const wasOpen = !$('#year-panel').hidden;
  closeYears();
  if (wasOpen && preferredDate) yearsOnPano();
}
function closeYears() {
  const panel = $('#year-panel');
  if (panel) panel.hidden = true;
  $('#btn-year')?.setAttribute('aria-expanded', 'false');
}
async function openYears() {
  const panel = $('#year-panel'), btn = $('#btn-year');
  if (!panel.hidden) { dismissYears(); return; }
  const id = state.pano && state.pano.getPano();
  if (!id) return;
  closeTravelMenu();
  clearTimeout(yearTimer);
  const request = ++yearRequest;
  btn.setAttribute('aria-expanded', 'true');
  panel.innerHTML = '<div class="year-wait">Recherche des autres années…</div>';
  panel.hidden = false;
  let data = null;
  try { ({ data } = await state.sv.getPanorama({ pano: id })); } catch (e) { console.warn('Années Street View indisponibles', e); }
  if (request !== yearRequest || panel.hidden || state.pano.getPano() !== id) return;
  const list = captureDates(data, id);
  panel.innerHTML = '';
  if (preferredDate) {
    const reset = el('button', 'cp-opt year-opt', `Ne plus suivre ${preferredDate.getFullYear()}`);
    reset.type = 'button';
    reset.setAttribute('role', 'option');
    reset.addEventListener('click', () => { clearYearChoice(); closeYears(); btn.focus(); });
    panel.appendChild(reset);
  }
  if (list.length < 2) {
    panel.appendChild(el('div', 'year-wait', data ? "Pas d'autre année de prise de vue ici." : 'Dates indisponibles. Réessaie dans un instant.'));
  }
  for (const it of list) {
    const b = el('button', 'cp-opt year-opt' + (it.pano === id ? ' on' : ''), esc(yearLabel(it.d)));
    b.type = 'button';
    b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', it.pano === id ? 'true' : 'false');
    b.addEventListener('click', () => {
      closeYears();
      preferredDate = it.d;
      pickDate(it);
      btn.focus();
    });
    panel.appendChild(b);
  }
  panel.style.maxHeight = `${Math.max(160, Math.min(380, innerHeight - btn.getBoundingClientRect().bottom - 16))}px`;
  const on = panel.querySelector('.year-opt.on');
  if (on) on.focus({ preventScroll: true });
}

// ---------- Photos 360° publiées par des particuliers : correction de l'inclinaison ----------
// Le viseur (API JavaScript) redresse ces photos avec l'inclinaison enregistrée par leur auteur,
// l'API Static non : la photo sortait décalée vers le haut ou le bas (vidéo de l'utilisateur, Monaco 2017).
// L'inclinaison est lue dans data.tiles.originPitch, champ NON DOCUMENTÉ (accepté par l'utilisateur le 14/12/2026).
// Les images de la Google Car (« © Google ») ne sont pas touchées.
const panoMeta = new Map(); // pano → { google, tilt } une fois connu
let panoMetaTimer = 0;
function panoMetaSoon() {
  clearTimeout(panoMetaTimer);
  panoMetaTimer = setTimeout(() => { const id = state.pano && state.pano.getPano(); if (id) loadPanoMeta(id); }, 500);
}
function loadPanoMeta(id) {
  if (panoMeta.has(id) || !state.sv) return;
  panoMeta.set(id, null); // en cours
  state.sv.getPanorama({ pano: id }).then(({ data }) => {
    const google = /google/i.test((data && data.copyright) || '');
    const tilt = Number(data && data.tiles && data.tiles.originPitch);
    panoMeta.set(id, { google, tilt: Number.isFinite(tilt) ? tilt : 0 });
    if (!google) console.info(`Photo 360° de particulier (${data.copyright || '?'}) : inclinaison ${tilt}°`, data.tiles);
  }, () => panoMeta.delete(id));
}
// Inclinaison verticale à donner à l'API Static pour retrouver le cadrage du viseur
function staticPitch(pano, pitch) {
  const m = panoMeta.get(pano);
  return m && !m.google && m.tilt ? clamp(pitch - m.tilt, -90, 90) : pitch;
}

function showPano(panoId, heading) {
  state.pano.setPano(panoId);
  state.pano.setPov({ heading, pitch: 0 });
  state.pano.setZoom(1);
  state.pano.setVisible(true);
  updateFocal();
}

function getZoom() {
  return state.demo ? state.demoView.zoom : state.pano ? state.pano.getZoom() : 1;
}
function setZoom(z) {
  z = clamp(z, ZOOM_MIN, ZOOM_MAX);
  if (state.demo) { state.demoView.zoom = z; drawDemo(); updateFocal(); }
  else if (state.pano) state.pano.setZoom(z);
}
// Champ de vision horizontal réellement affiché par Street View : fov = 2·atan(2^(1 − zoom)).
// (L'ancienne approximation 180 / 2^zoom donnait des photos plus serrées que le viseur dès qu'on zoomait.)
const zoomToFov = (z) => clamp((2 * Math.atan(Math.pow(2, 1 - z)) * 180) / Math.PI, 10, 120);
const fovToZoom = (f) => 1 - Math.log2(Math.tan((f * Math.PI) / 360));

// Boussole : bande graduée qui défile avec la direction du regard
const COMPASS_PX = 2.2; // pixels par degré
function buildCompass() {
  const tape = $('#compass-tape');
  if (!tape || tape.childElementCount) return;
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
  for (let d = -360; d <= 720; d += 15) {
    const a = ((d % 360) + 360) % 360;
    const mark = el('span', names[a] != null ? 'c-label' + (a === 0 ? ' c-north' : '') : 'c-tick', names[a] || '');
    mark.style.left = `${(d + 360) * COMPASS_PX}px`;
    tape.appendChild(mark);
  }
}
function updateCompass(heading) {
  const tape = $('#compass-tape');
  if (!tape) return;
  buildCompass();
  const h = ((heading % 360) + 360) % 360;
  tape.style.transform = `translateX(${-(h + 360) * COMPASS_PX}px)`;
}

// Retour au point d'arrivée (le départ commun en duel)
function backToStart() {
  const o = state.origin;
  if (!o || anyModalOpen() || state.noMove) return;
  clearYearChoice();
  setHudSpot(o.spot);
  if (state.demo) {
    state.demoView = { heading: o.heading, zoom: 1, seed: o.seed };
    drawDemo();
    updateFocal();
  } else {
    showPano(o.pano, o.heading);
  }
  toast('Retour au point de départ');
}

function updateFocal() {
  const fov = photoFov(zoomToFov(getZoom()));
  const mm = Math.round(18 / Math.tan((fov * Math.PI) / 360)); // équivalent 24x36
  $('#vf-focal').textContent = `${mm} mm`;
}

function staticUrl(shot) {
  const p = new URLSearchParams({
    size: `${PHOTO_W}x${PHOTO_H}`,
    pano: shot.pano,
    heading: Number(shot.heading).toFixed(2),
    pitch: Number(shot.pitch).toFixed(2),
    fov: Number(shot.fov).toFixed(1),
    return_error_code: 'true',
    key: state.key,
  });
  return `https://maps.googleapis.com/maps/api/streetview?${p}`;
}

// ---------------------------------------------------------------------
//  Viseur : montre la zone qui sera réellement dans la photo (16:10)
// ---------------------------------------------------------------------
// Le cadre est le plus grand rectangle 16:10 qui tient dans l'écran : sur mobile (écran haut) il prend toute la largeur
// et l'image est assombrie au-dessus et en dessous ; sur ordinateur (écran large) il prend toute la hauteur et
// l'image est assombrie sur les côtés. La photo couvre exactement le cadre (state.frameRatio, voir photoFov).
function layoutViewfinder() {
  const W = innerWidth, H = innerHeight;
  const ratio = PHOTO_W / PHOTO_H;
  const frameW = Math.min(W, H * ratio);
  const frameH = frameW / ratio;
  const padY = Math.max(0, (H - frameH) / 2);
  const padX = Math.max(0, (W - frameW) / 2);
  state.frameRatio = W ? frameW / W : 1;
  $('.mask-top').style.height = padY + 'px';
  $('.mask-bottom').style.height = padY + 'px';
  $('.mask-left').style.width = padX + 'px';
  $('.mask-right').style.width = padX + 'px';
  const f = $('#viewfinder .frame');
  f.style.top = Math.max(padY, 84) + 'px';
  f.style.bottom = Math.max(padY, 120) + 'px';
  f.style.left = f.style.right = padX + 'px';
  if (state.demo) drawDemo();
  if (typeof updateFocal === 'function' && document.body.dataset.screen === 'screen-game') updateFocal();
}
// Champ de la photo : celui de l'écran réduit à la largeur du cadre
function photoFov(screenFov) {
  const r = state.frameRatio || 1;
  return r >= 0.999 ? screenFov : (2 * Math.atan(r * Math.tan((screenFov * Math.PI) / 360)) * 180) / Math.PI;
}
addEventListener('resize', layoutViewfinder);

// ---------------------------------------------------------------------
//  Prise de vue
// ---------------------------------------------------------------------
// Pellicule : 10 cases en haut à droite, avec la miniature de chaque photo prise
function renderFilm() {
  const f = $('#hud-film');
  f.innerHTML = '';
  for (let i = 0; i < MAX_SHOTS; i++) {
    const shot = state.shots[i];
    const slot = el('button', 'film-slot' + (shot ? ' used' : ''), shot ? '' : `<span>${i + 1}</span>`);
    slot.type = 'button';
    slot.tabIndex = -1;
    if (shot) {
      slot.title = `Photo ${i + 1} : clique pour la revoir (ou la supprimer)`;
      slot.addEventListener('click', () => showPreview(shot));
      getShotImage(shot).then(({ img }) => { if (slot.isConnected) slot.appendChild(img.cloneNode()); });
    } else {
      slot.disabled = true;
    }
    f.appendChild(slot);
  }
  // sur mobile : un seul bouton « pellicule » qui ouvre le sélecteur de captures
  const n = state.shots.length;
  const count = el('button', 'film-count', `<span class="film-ico" aria-hidden="true">🎞</span><b>${n}</b><small>/${MAX_SHOTS}</small>`);
  count.type = 'button';
  count.title = n ? 'Revoir mes captures' : 'Pellicule vide';
  count.addEventListener('click', () => { if (state.shots.length) showPreview(state.shots[state.shots.length - 1]); else toast('Pellicule vide : prends ta première photo !'); });
  f.appendChild(count);
  f.title = `${MAX_SHOTS - state.shots.length} photo(s) restante(s)`;
  $('#btn-shutter').disabled = state.shots.length >= MAX_SHOTS;
  $('#btn-develop').disabled = state.shots.length === 0;
  $('#btn-develop .dev-n').textContent = n + '/' + MAX_SHOTS;
  $('#btn-develop').setAttribute('aria-label', `Choisir mes photos, ${n} sur ${MAX_SHOTS}. Terminer la séance.`);
}

function renderStrip() { /* les miniatures sont maintenant dans la pellicule (renderFilm) */ }

// Réglage « bruit de l'obturateur » (activé par défaut), mémorisé dans le navigateur
const SOUND_STORAGE = 'superspot.shutterSound';
const shutterOn = () => localStorage.getItem(SOUND_STORAGE) !== 'off';
function setShutterOn(on) {
  try { localStorage.setItem(SOUND_STORAGE, on ? 'on' : 'off'); } catch (e) { /* rien */ }
  document.querySelectorAll('.opt-shutter').forEach((c) => { c.checked = on; });
}
function shutterSound() {
  if (!shutterOn()) return;
  try {
    const ctx = shutterSound.ctx || (shutterSound.ctx = new (window.AudioContext || window.webkitAudioContext)());
    // petit « clic » d'obturateur discret : deux bruits très courts, adoucis
    const len = Math.floor(0.025 * ctx.sampleRate);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    [0, 0.045].forEach((t) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = t ? 2400 : 3200;
      f.Q.value = 0.9;
      const g = ctx.createGain();
      g.gain.value = t ? 0.07 : 0.12;
      src.connect(f).connect(g).connect(ctx.destination);
      src.start(ctx.currentTime + t);
    });
  } catch (e) { /* pas de son, pas grave */ }
}

// Mode visée : le viseur n'apparaît que quand on lève l'appareil.
// Ouvre la connexion vers Gemini pendant qu'on vise : la requête d'identification part sans attendre la poignée de main TLS
let warmT = 0;
function warmGemini() {
  if (state.demo || geminiState === 'off' || Date.now() - warmT < 8000) return;
  warmT = Date.now();
  for (const href of ['https://generativelanguage.googleapis.com', 'https://maps.googleapis.com']) {
    const l = document.createElement('link');
    l.rel = 'preconnect'; l.href = href; l.crossOrigin = 'anonymous';
    document.head.appendChild(l);
    setTimeout(() => l.remove(), 9000);
  }
}
function setAiming(on) {
  const wasAiming = state.aiming;
  state.aiming = !!on;
  if (wasAiming && !state.aiming && preferredDate) yearsOnPano();
  if (state.aiming) warmGemini();
  $('#viewfinder').classList.toggle('aiming', state.aiming);
  $('#btn-shutter').classList.toggle('aiming', state.aiming);
  $('#shutter-hint').textContent = state.aiming ? 'Clic droit pour déclencher · Clic gauche pour annuler' : 'Clic droit pour viser';
}

// Intercepter uniquement les gestes photo sur la scène, avant Street View.
function bindMouseShutter(collapseMap) {
  let cancelled = false;
  const scene = e => e.target.closest('#pano, #demo-scene') && !e.target.closest('a, button, input, [role="button"]');
  const consume = e => { e.preventDefault(); e.stopPropagation(); };
  const game = $('#screen-game');
  game.addEventListener('contextmenu', e => {
    if (e.button === 2 && scene(e)) consume(e);
  }, true);
  game.addEventListener('pointerdown', e => {
    cancelled = false;
    if (e.pointerType !== 'mouse' || !scene(e) || anyModalOpen() || previewBig()) return;
    if (e.button === 0 && state.aiming) {
      consume(e);
      cancelled = true;
      setAiming(false);
    } else if (e.button === 2 && !state.timed?.over && !state.live?.graceUsed) {
      consume(e);
      dismissYears();
      closeTravelMenu();
      collapseMap();
      pressShutter();
    }
  }, true);
  // Le navigateur peut encore émettre click après un pointerdown annulé.
  game.addEventListener('click', e => {
    if (cancelled && e.detail && scene(e)) consume(e);
    cancelled = false;
  }, true);
}

// 1er appui : viser. 2e appui : déclencher.
function pressShutter() {
  if (state.shots.length >= MAX_SHOTS || anyModalOpen() || !state.spot) return;
  if (!state.aiming) { setAiming(true); return; }
  shoot();
}

function shoot() {
  if(window.PuzzleSpot?.active()) { window.PuzzleSpot.capture(); return; }
  if (state.shots.length >= MAX_SHOTS || anyModalOpen() || !state.spot) return;
  if (state.live && state.live.graceUsed) return; // plus de prises de vue après le chrono
  if (state.timed && state.timed.over) return;
  if (state.bingo?.won && !state.live) return;
  if (!state.demo && (!state.pano || !state.pano.getPano())) return;
  setAiming(false);

  const f = $('#flash');
  f.classList.remove('on');
  void f.offsetWidth;
  f.classList.add('on');
  shutterSound();

  let shot;
  if (state.demo) {
    const v = state.demoView;
    shot = { seed: v.seed, heading: v.heading, pitch: 0, fov: photoFov(zoomToFov(v.zoom)) };
    shot.src = demoSnapshot({ seed: v.seed, heading: v.heading, zoom: fovToZoom(shot.fov) });
  } else {
    const pov = state.pano.getPov();
    shot = {
      pano: state.pano.getPano(),
      heading: (pov.heading + 360) % 360,
      pitch: staticPitch(state.pano.getPano(), pov.pitch),
      fov: photoFov(zoomToFov(state.pano.getZoom())),
    };
    shot.src = staticUrl(shot);
    const loc = state.pano.getLocation && state.pano.getLocation();
    const pos = state.pano.getPosition && state.pano.getPosition();
    if (loc && (loc.description || loc.shortDescription)) shot.addr = String(loc.description || loc.shortDescription).slice(0, 120);
    if (pos) shot.ll = [r6(pos.lat()), r6(pos.lng())];
  }
  shot.id = 's' + Date.now() + Math.floor(Math.random() * 1000);
  shot.spotId = state.spot.id;
  shot.city = state.spot.name;
  shot.place = state.spot.place;
  shot.by = state.name;
  state.shots.push(shot);
  identifyCar(shot); // lance le JPEG simple avant les tuiles HD de la pellicule
  progressOnShot();
  renderFilm();
  renderStrip();
  sendStatus();
  saveDuel();
  showPreview(shot);
  pauseDuelClock();
  pauseTimed();
  locateShot(shot);
  if (state.shots.length >= MAX_SHOTS) {
    toast('Pellicule terminée ! Supprime une photo ratée pour en reprendre une, sinon on passe au développement.', 3500);
    clearTimeout(shoot._done);
    const session=state.shots;
    shoot._done = setTimeout(async () => {
      if(state.bingo&&!state.live&&session===state.shots){
        await Promise.allSettled(session.filter(s=>s.car?.status==='pending').map(s=>identificationTasks.get(s)).filter(Boolean));
      }
      if(session===state.shots&&state.shots.length>=MAX_SHOTS&&$('#screen-game').classList.contains('active'))goToSelection();
    }, 3500);
  }
}

// ---------- Reconnaissance de la voiture (Google Cloud Vision : web, logo et texte) ----------
// La même technologie que la recherche par image de Google : on envoie la photo,
// Google répond avec les entités web les plus probables (« Porsche 911 Carrera »…).
// Marques (nom affiché) et autres façons de les écrire
const CAR_BRANDS = {
  'Abarth': [], 'Alfa Romeo': [], 'Aston Martin': [], 'Audi': [], 'Bentley': [], 'BMW': [], 'Bugatti': [], 'Cadillac': [],
  'Chevrolet': ['Chevy'], 'Citroën': ['Citroen'], 'Cupra': [], 'Dacia': [], 'Dodge': [], 'Ferrari': [], 'Fiat': [], 'Ford': [],
  'Honda': [], 'Hyundai': [], 'Jaguar': [], 'Jeep': [], 'Kia': [], 'Koenigsegg': [], 'Lamborghini': [], 'Lancia': [],
  'Land Rover': ['Range Rover', 'Landrover'], 'Lexus': [], 'Lotus': [], 'Maserati': [], 'Maybach': [], 'Mazda': [], 'McLaren': [],
  'Mercedes-Benz': ['Mercedes-AMG', 'Mercedes Benz', 'Mercedes', 'Benz'], 'Mitsubishi': [], 'Nissan': [], 'Opel': [], 'Pagani': [],
  'Peugeot': [], 'Polestar': [], 'Porsche': [], 'Renault': [], 'Rimac': [], 'Rolls-Royce': ['Rolls Royce'], 'Škoda': ['Skoda'],
  'Subaru': [], 'Suzuki': [], 'Tesla': [], 'Toyota': [], 'Volkswagen': ['VW'], 'Volvo': [],
};
// Modèles courants : une inscription lue sur la carrosserie (« VITO ») suffit alors à trouver la marque
const CAR_MODELS = {
  'Mercedes-Benz': ['Classe A', 'Classe B', 'Classe C', 'Classe E', 'Classe S', 'Classe G', 'Classe V', 'G-Class', 'S-Class', 'E-Class', 'C-Class', 'V-Class',
    'GLA', 'GLB', 'GLC', 'GLE', 'GLS', 'CLA', 'CLS', 'SLK', 'SLS', 'AMG GT', 'G 63', 'G63', 'EQS', 'EQE', 'EQA', 'EQB', 'EQC', 'EQV',
    'Vito', 'Sprinter', 'Citan', 'Viano'],
  'Porsche': ['911 Turbo S', '911 GT3 RS', '911 GT3', '911 Carrera', '911 Targa', '911', '918 Spyder', 'Carrera GT', 'Cayenne', 'Macan', 'Panamera', 'Taycan', '718', 'Boxster', 'Cayman'],
  'Ferrari': ['SF90', 'LaFerrari', 'Purosangue', 'Roma', 'Portofino', '812 Superfast', '812', '296 GTB', '296', 'F8 Tributo', 'F8', '488', '458 Italia', '458', 'California', 'Enzo', 'F40', 'F12', '12Cilindri'],
  'Lamborghini': ['Aventador', 'Huracán', 'Huracan', 'Urus', 'Revuelto', 'Countach', 'Murciélago', 'Murcielago', 'Gallardo', 'Temerario'],
  'Bentley': ['Continental GT', 'Bentayga', 'Flying Spur', 'Mulsanne'],
  'Rolls-Royce': ['Cullinan', 'Phantom', 'Ghost', 'Wraith', 'Dawn', 'Spectre'],
  'McLaren': ['720S', '750S', '765LT', '600LT', '570S', 'Artura', 'Senna', 'P1', 'Elva', 'GTS'],
  'Aston Martin': ['DB11', 'DB12', 'DBS', 'DBX', 'Vantage', 'Valkyrie', 'Vanquish'],
  'Bugatti': ['Chiron', 'Veyron', 'Divo', 'Tourbillon'],
  'Koenigsegg': ['Jesko', 'Regera', 'Agera', 'Gemera'],
  'Pagani': ['Huayra', 'Zonda', 'Utopia'],
  'Maserati': ['Ghibli', 'Levante', 'Quattroporte', 'MC20', 'Grecale', 'GranTurismo'],
  'BMW': ['M2', 'M3', 'M4', 'M5', 'M8', 'X3 M', 'X5 M', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'XM', 'i4', 'i7', 'iX', 'Z4', 'Série 1', 'Série 3', 'Série 5', 'Série 7', '3 Series', '5 Series', '7 Series'],
  'Audi': ['RS Q8', 'RS3', 'RS4', 'RS5', 'RS6', 'RS7', 'R8', 'e-tron GT', 'e-tron', 'A1', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'Q2', 'Q3', 'Q5', 'Q7', 'Q8', 'TT'],
  'Volkswagen': ['ID. Buzz', 'ID.3', 'ID.4', 'Golf', 'Polo', 'Tiguan', 'Touareg', 'Transporter', 'Multivan', 'California', 'Caddy', 'Crafter', 'Passat', 'T-Roc', 'Arteon', 'Amarok'],
  'Tesla': ['Model S', 'Model 3', 'Model X', 'Model Y', 'Cybertruck', 'Roadster'],
  'Land Rover': ['Range Rover Sport', 'Range Rover Velar', 'Range Rover Evoque', 'Range Rover', 'Defender', 'Discovery'],
  'Renault': ['Clio', 'Mégane', 'Megane', 'Captur', 'Kangoo', 'Trafic', 'Master', 'Twingo', 'Zoe', 'Espace', 'Austral', 'Scenic'],
  'Peugeot': ['2008', '3008', '5008', '208', '308', '508', 'Partner', 'Expert', 'Boxer', 'Rifter', 'Traveller'],
  'Citroën': ['Berlingo', 'Jumpy', 'Jumper', 'SpaceTourer', 'C3', 'C4', 'C5'],
  'Toyota': ['Land Cruiser', 'Yaris', 'Corolla', 'RAV4', 'Prius', 'C-HR', 'Hilux', 'Supra', 'Proace'],
  'Ford': ['Transit', 'Mustang', 'Fiesta', 'Focus', 'Ranger', 'Kuga', 'Puma', 'F-150', 'GT'],
  'Fiat': ['Ducato', 'Panda', 'Tipo', 'Doblo', '500'],
  'Jeep': ['Grand Cherokee', 'Wrangler', 'Compass', 'Renegade'],
  'Škoda': ['Octavia', 'Superb', 'Kodiaq', 'Fabia', 'Enyaq'],
  'Volvo': ['XC40', 'XC60', 'XC90', 'V60', 'V90', 'S90', 'EX30', 'EX90'],
  'Lexus': ['RX', 'NX', 'UX', 'LX', 'LC', 'LS', 'ES'],
  'Dacia': ['Sandero', 'Duster', 'Jogger', 'Spring'],
  'Cadillac': ['Escalade'], 'Chevrolet': ['Corvette', 'Camaro', 'Tahoe'], 'Dodge': ['Challenger', 'Charger', 'Viper', 'RAM'],
};
const GENERIC_WORDS = /^(group|groupe|ag|gmbh|s\.?p\.?a\.?|ltd|inc|co|company|motor|motors|automobile|automobiles|automotive|auto|cars?|vehicles?|voitures?|van|vans|truck|suv|logo|dealer|dealership|concessionnaire|occasion|used|new|for|sale|the|de|du|la|le|les|et|and|of|in|en)$/i;

const norm = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const escRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (t) => new RegExp('(^|[^a-z0-9])' + escRe(norm(t)).replace(/[- ]/g, '[- .]?') + '($|[^a-z0-9])');

const BRAND_NAMES = Object.entries(CAR_BRANDS).flatMap(([b, alts]) => [b, ...alts].map((n) => ({ brand: b, re: wordRe(n), len: n.length })))
  .sort((a, b) => b.len - a.len);
const MODEL_NAMES = Object.entries(CAR_MODELS).flatMap(([b, ms]) => ms.map((m) => ({ brand: b, model: m, re: wordRe(m), len: m.length })))
  .sort((a, b) => b.len - a.len);

function brandsIn(text) {
  const n = norm(text);
  const out = new Set();
  BRAND_NAMES.forEach((x) => { if (x.re.test(n)) out.add(x.brand); });
  return [...out];
}
function modelsIn(text, brand) {
  const n = norm(text);
  return MODEL_NAMES.filter((x) => (!brand || x.brand === brand) && x.model.length >= 2 && x.re.test(n));
}

// Combine logo, texte lu sur la voiture et recherche web pour trouver « Marque Modèle »
function carLabelFrom(r) {
  const web = r.webDetection || {};
  const logos = r.logoAnnotations || [];
  const ocr = (r.fullTextAnnotation && r.fullTextAnnotation.text) || ((r.textAnnotations || [])[0] || {}).description || '';
  const webTexts = [];
  (web.bestGuessLabels || []).forEach((l) => l.label && webTexts.push({ text: l.label, score: 1 }));
  (web.webEntities || []).forEach((e) => e.description && webTexts.push({ text: e.description, score: Math.min(1.2, e.score || 0) }));

  const votes = new Map();
  const vote = (b, v) => votes.set(b, (votes.get(b) || 0) + v);
  logos.forEach((l) => brandsIn(l.description || '').forEach((b) => vote(b, 3 * (l.score || 0.6) + 1)));
  brandsIn(ocr).forEach((b) => vote(b, 2));
  modelsIn(ocr).forEach((m) => vote(m.brand, m.len >= 3 ? 2.5 : 0.4));
  webTexts.forEach((w) => {
    brandsIn(w.text).forEach((b) => vote(b, w.score));
    modelsIn(w.text).forEach((m) => vote(m.brand, 0.8 * w.score));
  });
  if (!votes.size) return null;
  const brand = [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];

  // modèle : d'abord l'inscription lue sur la voiture, puis la recherche web
  const tidy = (words) => words.map((x) => (/\d/.test(x) || x.length <= 3 ? x.toUpperCase() : x.charAt(0).toUpperCase() + x.slice(1))).join(' ');
  // texte web « Marque + reste » : le reste, sans les mots génériques
  const rests = webTexts.filter((w) => brandsIn(w.text).includes(brand)).map((w) => {
    let rest = norm(w.text);
    [brand, ...CAR_BRANDS[brand]].forEach((n) => { rest = rest.replace(wordRe(n), ' '); });
    return rest.split(/\s+/).filter((x) => x && !GENERIC_WORDS.test(x) && !brandsIn(x).length);
  }).filter((ws) => ws.length && ws.length <= 4 && ws.join('').length >= 2);
  // modèle : d'abord l'inscription lue sur la voiture, puis la recherche web (version la plus précise)
  let model = (modelsIn(ocr, brand)[0] || {}).model;
  const precise = rests.find((ws) => modelsIn(ws.join(' '), brand).length && (!model || wordRe(model).test(ws.join(' '))));
  if (precise) {
    // on garde l'orthographe du dictionnaire pour le modèle, et la suite (« Carrera 4S », « Competition »)
    const m = modelsIn(precise.join(' '), brand)[0];
    const tail = norm(precise.join(' ')).replace(m.re, ' ').trim().split(/\s+/).filter(Boolean);
    model = [m.model, tidy(tail)].filter(Boolean).join(' ');
  }
  if (!model) {
    for (const w of webTexts) { const m = modelsIn(w.text, brand)[0]; if (m) { model = m.model; break; } }
  }
  if (!model && rests.length) model = tidy(rests[0]);
  // Range Rover : le modèle porte déjà le nom
  if (model && /^Range Rover/.test(model)) return model.slice(0, 60);
  return (model ? `${brand} ${model}` : brand).slice(0, 60);
}
let visionWarned = false;

// Gemini (IA d'image de Google) : marque, modèle, génération et années, comme l'aperçu IA de la recherche par image
// un seul modèle, le plus rapide (choix du joueur, 28/12/2026) : plus de modèle complet ni de secours
const GEMINI_MODELS = [];
const GEMINI_FAST_MODELS = ['gemini-3.5-flash-lite'];
// secours : appelé seulement au 2e essai (1er raté ou modèle inconnu), donc sans coût quand 3.5 réussit
const GEMINI_BACKUP_MODELS = ['gemini-3.1-flash-lite'];
const GEMINI_PROMPT = `Tu es un expert en carspotting capable de reconnaître n'importe quelle voiture ou moto (toutes marques : Ducati, Harley-Davidson, Yamaha, BMW Motorrad, Vespa…), même partiellement visible. Identifie le véhicule principal (voiture ou moto) de cette photo Street View : celle au centre de l'image, sinon la plus grande.
Les logos et les plaques sont souvent floutés par Google : ne t'arrête pas à leur absence. Procède comme un expert :
1. Décris les indices visibles : type de carrosserie (SUV, break, coupé…), angle de vue, forme des feux avant ou arrière, calandre, vitres et montant arrière (custode), ligne de toit, rétroviseurs, jantes, inscriptions ou badges lisibles.
2. Propose 2 ou 3 modèles candidats compatibles avec ces indices.
3. Compare les candidats par les signatures lumineuses, la calandre, les vitrages, les proportions et les différences de génération ou de restylage. Retiens le modèle étayé par les détails visibles, sans inventer la finition, les années ou la génération. Si plusieurs modèles restent possibles, réduis la confiance et indique les alternatives.
Donne toujours la marque commerciale du véhicule, jamais le groupe propriétaire ni la plateforme partagée (ex. Land Rover et non Ford ou Tata, Audi et non Volkswagen, Lamborghini et non Audi, Cupra et non Seat si le badge Cupra est visible).
Réponds uniquement en JSON, dans cet ordre : {"indices": "phrase courte", "candidats": ["…", "…"], "found": true|false, "brand": "marque", "model": "modèle précis (ex. Freelander 2, Range Rover Sport, 911 Carrera 4S, Vito)", "generation": "code ou nom de génération si connu (ex. L359, L494, 992), sinon vide", "years": "années de production de cette génération (ex. 2006-2014), sinon vide", "cote_eur": cote actuelle estimée en euros (entier), "confidence": nombre entre 0 et 1}.
Pour "cote_eur" : prix moyen actuel sur le marché de l'occasion en Europe pour ce modèle et cette génération, version la plus probable d'après la photo, en bon état. Modèle encore vendu neuf et récent : prix catalogue. Voiture de collection ou série limitée : cote collectionneur. Donne un entier en euros, sans texte.
Moto ou scooter : model = nom commercial avec la cylindrée (ex. XMAX 300, MT-07, R 1250 GS), jamais le code interne (B74…), qui va dans generation ; years = année du millésime reconnu (ex. 2017).
Ajoute aussi au JSON "rarete", "categorie" et "pays", pour classer le modèle dans le CarDex du jeu :
- "rarete" : une seule lettre, rareté de ce modèle dans la rue (pas son prix) :
  C commune = voiture du quotidien très répandue (Clio, 208, Golf, Corolla, Sandero, F-150, Hilux) ;
  K courante = sportive ou premium répandue (Golf GTI, Mustang, Cayenne, Classe G, Range Rover, MX-5) ;
  (motos : C = scooter ou petite cylindrée du quotidien, K = roadster ou trail répandu, U = sportive haut de gamme, R et plus = séries limitées et classiques recherchés) ;
  U peu commune = sportive ou luxe peu fréquente (911 Carrera, M3, Portofino, Rolls Ghost, Lotus Elise, Jimny) ;
  R rare = supercar récente ou GT exclusive (Huracán, 458 Italia, AMG GT, McLaren Artura, DBS) ;
  E épique = supercar haut de gamme ou classique recherchée (Testarossa, Diablo, 911 GT3 RS, SLS, RX-7) ;
  L légendaire = icône produite en petite série (F40, Chiron, Senna, 918 Spyder, Carrera GT) ;
  M mythique = quelques exemplaires ou pièce de musée (250 GTO, Jesko, MC12, Nevera).
- "categorie" : une clé parmi hyper, super, sport, gt, luxe, daily, young, classic, jdm, muscle, track, homolog, ev, suv, moto (daily = voiture du quotidien ; moto = toute moto ou scooter).
- "pays" : code ISO à 2 lettres du pays d'origine de la marque (ex. fr, de, jp, us).
- "couleur" : couleur principale de la carrosserie, un mot parmi rouge, noir, blanc, gris (argent compris), bleu, jaune, orange, vert, marron (beige compris), violet, rose.
- "carrosserie" : un mot parmi citadine, berline, break, coupe, cabriolet (roadster, spider, targa ou capote compris), suv (4×4 compris), pickup, monospace, utilitaire, moto (scooter compris).
- "taxi" : true seulement si c'est clairement un taxi (enseigne lumineuse, livrée ou marquage taxi visibles), sinon false.
S'il n'y a aucune voiture ni moto nette, réponds {"found": false}.`;
let geminiState = 'unknown'; // 'ok' | 'off' (API non activée) | 'unknown'
let geminiWarned = false;

// Prompt court pour le modèle léger : pas de raisonnement écrit, juste l'identification (réponse quasi instantanée)
const GEMINI_FAST_PROMPT = `Identifie le véhicule net au centre, sinon le plus grand : voiture ou moto/scooter (toutes marques), par ses feux, calandre, vitres, proportions et silhouette malgré le floutage. Distingue les modèles proches, générations et restylages par les détails visibles. Ne devine pas une finition ni une génération incertaine ; réduis la confiance si plusieurs modèles sont plausibles. JSON uniquement. Champs : found (booléen), brand, model, generation (code), years (années), confidence (0 à 1), couleur (rouge, noir, blanc, gris, bleu, jaune, orange, vert, marron, violet, rose), carrosserie (citadine, berline, break, coupe, cabriolet, suv, pickup, monospace, utilitaire, moto), cote_eur (entier, valeur actuelle en Europe en bon état, prix neuf si récent, collection si rare), taxi (true seulement si enseigne, livrée ou marquage taxi visibles). Moto ou scooter : model = nom commercial avec la cylindrée (ex. XMAX 300, MT-07, R 1250 GS), jamais le code interne (B74…), qui va dans generation ; years = année du millésime reconnu (ex. 2017). Laisse vides les détails inconnus. Sans voiture ni moto nette : {"found":false}.`;

// Une seule image simple pour l’aperçu, Flash-Lite et le secours de la HD.
const plainShots = new WeakMap();
function plainShot(shot) {
  if (!plainShots.has(shot)) plainShots.set(shot, loadPlainShot(shot));
  return plainShots.get(shot);
}

// plain : image simple de 640 px (une seule requête, prête tout de suite) au lieu de la photo HD recollée
async function shotJpeg(shot, maxW = 1024, plain = false) {
  if (plain && !(shot.pano && shot.seed == null)) plain = false;
  const { img, cors, failed } = await (plain ? plainShot(shot) : getShotImage(shot));
  if (!cors || failed) throw new Error('image');
  const c = document.createElement('canvas');
  const w = Math.min(maxW, img.naturalWidth || img.width);
  c.width = w;
  c.height = Math.round(w * (img.naturalHeight || img.height) / (img.naturalWidth || img.width));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', plain ? 0.82 : 0.88).split(',')[1];
}

async function googleJson(url, body, timeoutMs = 18000) {
  const res = await fetch(url, {
    method: 'POST',
    referrerPolicy: 'no-referrer-when-downgrade',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const msg = (data.error && data.error.message) || res.statusText;
    const e = new Error(msg);
    e.status = res.status;
    if (res.status === 429) {
      const details = data.error?.details || [];
      const delay = details.find(d => d.retryDelay)?.retryDelay || msg.match(/retry in ([\d.hms]+)/i)?.[1]?.replace(/\.$/,'');
      e.retryAfter = GeminiQuota.seconds(delay) || GeminiQuota.seconds(res.headers.get('Retry-After'));
      e.daily = /per[ _-]?day|daily|\bRPD\b/i.test(msg + JSON.stringify(details));
    }
    e.setup = res.status === 403 || /not been used|disabled|not authorized|blocked|API key|SERVICE_DISABLED/i.test(msg);
    throw e;
  }
  return data;
}

// Cote d'une voiture : nombre d'euros (Gemini peut renvoyer « 85 000 € » ou 85000)
function parseEuro(v) {
  const n = typeof v === 'number' ? v : Number(String(v || '').replace(/[^0-9.,]/g, '').replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 500 && n < 100e6 ? Math.round(n) : 0;
}
// 85 000 → « 85 k€ », 1 250 000 → « 1,25 M€ »
function fmtEuro(n) {
  if (!n) return '—';
  if (n >= 1e6) return `${(n / 1e6).toLocaleString(LOC, { maximumFractionDigits: 2 })} M€`;
  if (n >= 1e4) return `${Math.round(n / 1e3).toLocaleString(LOC)} k€`;
  return `${(Math.round(n / 100) * 100).toLocaleString(LOC)} €`;
}
const shotValue = (s) => (s && s.car && s.car.status === 'ok' && s.car.value) || 0;

function geminiLabel(j) {
  if (!j || !j.found || !j.brand || !j.model) return null;
  const brand = String(j.brand).trim();
  let model = String(j.model).trim();
  // pas de doublon « Land Rover Range Rover… » ni « Porsche Porsche 911 »
  if (norm(model).startsWith(norm(brand))) model = model.slice(brand.length).trim();
  const name = /^range rover/i.test(model) ? model : `${brand} ${model}`;
  const years = String(j.years || '').trim().replace(/\s*[-–]\s*/, '–');
  return {
    // doute de Gemini : point d'interrogation, pour inviter à vérifier avec Google Lens
    label: ((years ? `${name} (${years})` : name).slice(0, 68) + ((Number(j.confidence) || 0) < 0.5 ? ' ?' : '')),
    generation: String(j.generation || '').trim(),
    confidence: Number(j.confidence) || 0,
    alts: (Array.isArray(j.candidats) ? j.candidats : []).map(String).filter((x) => !norm(x).includes(norm(model))).slice(0, 2),
    value: parseEuro(j.cote_eur),
    // champs bruts pour le CarDex (normalisés par progress.js)
    brand, model, years,
    // classement proposé par l'IA, utilisé seulement si le modèle n'est pas encore dans le CarDex
    rarity: String(j.rarete || '').trim().toUpperCase().slice(0, 1),
    cat: /^(moto|scooter)/i.test(String(j.carrosserie || '')) ? 'moto' : String(j.categorie || '').trim().toLowerCase().slice(0, 12),
    country: String(j.pays || '').trim().toLowerCase().slice(0, 2),
    color: String(j.couleur || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 12),
    taxi: j.taxi === true,
    body: String(j.carrosserie || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '').slice(0, 12),
  };
}

// Les deux usages partagent les mêmes délais, y compris après rechargement.
function geminiRequest(model, body, timeout) {
  const key = state.geminiKey || state.key;
  return GeminiQuota.request(model, key, () => googleJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
    body, timeout));
}
let lastIdentification = null;

const thinkRefused = new Set(); // « modèle|niveau » refusé une fois : on ne le redemande plus
async function identifyWithGemini(content, models = GEMINI_MODELS, timeoutMs = 35000, fast = false, done = () => false) {
  let lastErr;
  // réflexion réduite au minimum pour le modèle léger, « low » pour le complet ; si un réglage est refusé, on essaie le suivant
  const levels = fast ? ['minimal', 'low', null] : ['low', null];
  for (const m of models) {
    for (let li = 0; li < levels.length; li++) {
      if (done()) return null;
      const level = levels[li];
      if (level && thinkRefused.has(`${m}|${level}`)) continue;
      const t0 = performance.now();
      try {
        const generationConfig = { responseMimeType: 'application/json' }; // température par défaut : recommandée pour Gemini 3
        if (level) generationConfig.thinkingConfig = { thinkingLevel: level };
        if (fast) generationConfig.maxOutputTokens = 400;
        const data = await geminiRequest(m, {
          contents: [{ parts: [{ text: fast ? GEMINI_FAST_PROMPT : GEMINI_PROMPT }, { inline_data: { mime_type: 'image/jpeg', data: content } }] }],
          generationConfig,
        }, timeoutMs);
        const txt = (((data.candidates || [])[0] || {}).content || {}).parts?.filter((p) => !p.thought).map((p) => p.text || '').join('') || '';
        const json = txt.match(/\{[\s\S]*\}/);
        if (!json) throw new Error(`réponse vide de ${m}`);
        geminiState = 'ok';
        const res = geminiLabel(JSON.parse(json[0]));
        if (res) res.aiModel = data.modelVersion || m;
        console.info(`Gemini ${m} (réflexion ${level || 'par défaut'}) : ${Math.round(performance.now() - t0)} ms`, res);
        return res;
      } catch (e) {
        if (!e.skipped) console.warn(`Gemini ${m} (réflexion ${level || 'par défaut'}) a échoué après ${Math.round(performance.now() - t0)} ms`, e);
        // une erreur de délai (DOMException) a un message en lecture seule : on en crée une nouvelle
        lastErr = e.name === 'TimeoutError' ? Object.assign(new Error(`pas de réponse en ${Math.round(timeoutMs / 1000)} s`), { timeout: true }) : e;
        if (e.setup) throw lastErr;
        if (e.name === 'TimeoutError') break; // essayer le modèle de secours sans refaire le même appel
        // réglage de réflexion refusé par ce modèle : on essaie le suivant
        if (level && e.status === 400 && /think/i.test(e.message)) { thinkRefused.add(`${m}|${level}`); continue; }
        // Aucun sommeil sur quota. Le modèle suivant a son propre délai.
        break;
      }
    }
  }
  throw lastErr;
}

async function identifyWithVision(content) {
  const data = await googleJson(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(state.key)}`, {
    requests: [{ image: { content }, features: [{ type: 'WEB_DETECTION', maxResults: 15 }, { type: 'LOGO_DETECTION', maxResults: 5 }, { type: 'TEXT_DETECTION' }] }],
  });
  const r0 = (data.responses && data.responses[0]) || {};
  if (r0.error) throw new Error(r0.error.message);
  const label = carLabelFrom(r0);
  return label ? { label } : null;
}

// Le résultat provisoire est réservé aux étiquettes. Les règles, sauvegardes et
// duels continuent à voir « pending » jusqu’à la fin de la vérification.
const provisionalCars = new WeakMap();
const identificationTasks = new WeakMap();
const recognitionCache = new Map();
function catalogDetails(result) {
  if (!result || !window.PROGRESS || result.confidence < PROGRESS.CONFIG.minConfidence) return result;
  const car = PROGRESS.matchCar(result)?.car;
  if (!car || car.ai) return result;
  const enriched = { ...result, rarity: car.rarity, cat: car.cat, country: car.country };
  if (!result.years && result.generation) {
    const code = PROGRESS.genOf(car, { generation: result.generation });
    const years = car.gens?.find(g => g.code === code)?.years;
    if (years) {
      enriched.years = years.replace('-', '–');
      enriched.label = result.label + ' (' + enriched.years + ')';
    }
  }
  return enriched;
}

function trustedLite(r) {
  if (!r || !(r.confidence >= .95 && r.confidence <= 1) || !r.value || !r.color || !r.body) return false;
  const car = PROGRESS.matchCar(r)?.car;
  if (!car || car.ai) return false;
  if (!car.gens) return true;
  const code = PROGRESS.genOf(car, {generation:r.generation});
  if (!code) return false;
  const years = PROGRESS.parseYears(r.years);
  const known = PROGRESS.parseYears(car.gens.find(g => g.code === code)?.years);
  return !years || !known || (years[0] >= known[0] && years[0] <= known[1]);
}

async function recognizePhoto(shot, job) {
  const elapsed = () => Math.round(performance.now() - job.start);
  const done = () => job.closed;
  const jpeg = async (size, plain) => {
    const data = await shotJpeg(shot, size, plain);
    console.debug('SuperSpot JPEG', shot.id, size, elapsed(), 'ms', Math.round(data.length * .75 / 1024), 'Ko');
    return data;
  };
  try {
    let hd;
    const full = () => hd ||= jpeg(1024, false);
    let quick;
    const visionContent = () => full().catch(e => { if (quick) return quick; throw e; });
    let found = null, src = 'vision';
    if (geminiState !== 'off') {
      try {
        try {
          quick = await jpeg(768, true).catch(full); // conserve les 640 px natifs, sans agrandissement artificiel
          const light = await identifyWithGemini(quick, GEMINI_FAST_MODELS, 8000, true, done);
          if (done()) return;
          job.preview = catalogDetails(light);
          if (trustedLite(job.preview)) return { ...job.preview, status:'ok', src:'gemini' };
          if (job.bingo && state.bingo === job.bingo && !state.live && typeof MX !== 'undefined' && MX.bingoFastEnough(job.bingo.grid,job.bingo.goal,shot.id,job.preview,job.bingo.known)) return { ...job.preview, status:'ok', src:'gemini', bingoFast:true };
          if (job.preview?.confidence >= .50) { // affiché tout de suite (avec « ? » si incertain), affiné ensuite par le modèle complet
            for (const display of job.listeners) display(job.preview);
          }
        } catch (error) {
          if (error.setup) throw error;
          job.fastError = error;
        }
        if (done()) return;
        try {
          // sans modèle complet : 2e essai Flash-Lite sur l'image HD seulement si le 1er n'a rien trouvé (raté, délai ou « inconnu »)
          if (!GEMINI_MODELS.length && job.preview) throw Object.assign(new Error('pas de modèle complet'), { skipped: true });
          const precise = GEMINI_MODELS.length ? await identifyWithGemini(await full(), GEMINI_MODELS, 12000, false, done)
            : await identifyWithGemini(await full(), GEMINI_BACKUP_MODELS, 12000, false, done);
          found = catalogDetails(precise);
        } catch (error) {
          if (!job.preview && (job.fastError || error.setup)) throw error;
        }
        if (done()) return;
        found ||= job.preview;
        if(found && !trustedLite(found) && found === job.preview) found={...found,label:found.label.replace(/\s*\?$/,'')+' ?'};
        if (found) src = 'gemini';
        else found = await identifyWithVision(await visionContent()).catch(() => null);
      } catch (e) {
        if (done()) return;
        console.warn('Gemini indisponible, repli sur Cloud Vision', e);
        if (!e.setup && !geminiWarned) {
          geminiWarned = true;
          toast(`Gemini n'a pas répondu (${String(e.message || e).slice(0, 140)}). Reconnaissance simplifiée utilisée.`, 9000);
        }
        if (e.setup) {
          geminiState = 'off';
          if (!geminiWarned) {
            geminiWarned = true;
            toast(state.geminiKey ? `Ta clé Gemini est refusée par Google (${String(e.message || '').slice(0, 120)}). Vérifie-la sur aistudio.google.com/apikey.` : 'Pour avoir le modèle exact et les années, ajoute une clé Gemini sur l\'écran d\'accueil (aistudio.google.com/apikey).', 6500);
          }
        }
        found = await identifyWithVision(await visionContent());
      }
    } else {
      found = await identifyWithVision(await visionContent());
    }
    return found ? { status: 'ok', ...found, src } : { status: 'none' };
  } catch (e) {
    console.warn('Reconnaissance de la voiture impossible', e);
    if (done()) return;
    if (e.setup && !visionWarned) {
      visionWarned = true;
      toast('Pour reconnaître les voitures, active « Cloud Vision API » dans ton projet Google et autorise-la sur ta clé.', 6000);
    }
    return { status: e.setup ? 'setup' : 'error' };
  }
}

function recognitionJob(shot) {
  // Cadrage exact, sans clé API, sans arrondi et uniquement pour cette séance.
  const key = shot.pano ? JSON.stringify([shot.pano, shot.heading, shot.pitch, shot.fov]) : shot.id;
  const cached = recognitionCache.get(key);
  if (cached) {
    console.debug('SuperSpot réutilisation', shot.id, cached.closed ? 'cache' : 'en cours');
    return cached;
  }
  const job = { start: performance.now(), listeners: new Set(), closed: false, bingo: !state.live ? state.bingo : null };
  recognitionCache.set(key, job);
  if (recognitionCache.size > 24) recognitionCache.delete(recognitionCache.keys().next().value);
  let timer;
  const deadline = new Promise(resolve => {
    timer = setTimeout(() => resolve(job.preview ? { ...job.preview, label:job.preview.label.replace(/\s*\?$/,'')+' ?', status: 'ok', src: 'gemini' } : { status: 'error' }), 45000);
  });
  job.result = Promise.race([recognizePhoto(shot, job), deadline]).then(car => {
    clearTimeout(timer);
    job.closed = true;
    job.listeners.clear();
    job.preview = null;
    if ((car.src !== 'gemini' || !car.value || car.confidence < PROGRESS.CONFIG.minConfidence)
        && recognitionCache.get(key) === job) recognitionCache.delete(key);
    return car;
  });
  return job;
}

async function identifyCar(shot) {
  if (state.demo || !state.key || shot.car) return;
  const start = performance.now();
  const session = state.shots;
  shot.car = { status: 'pending' };
  refreshCarTags(shot);
  if (state.previewId === shot.id) clearTimeout(showPreview._t);
  const job = recognitionJob(shot);
  identificationTasks.set(shot, job.result);
  const cached = job.closed;
  const display = car => {
    if (session !== state.shots || !session.includes(shot)) return;
    job.previewMs ??= Math.round(performance.now()-job.start);
    provisionalCars.set(shot, { ...car, status: 'ok', src: 'gemini' });
    refreshCarTags(shot);
    if (state.bingo && typeof bingoOnCar === 'function') bingoOnCar(shot, provisionalCars.get(shot)); // aperçu des critères dès le premier retour Gemini
    else if (state.wanted && typeof wantedOnCar === 'function') wantedOnCar(shot, provisionalCars.get(shot)); // Wanted aussi
    console.info('SuperSpot aperçu', shot.id, Math.round(performance.now() - start), 'ms');
  };
  if (!job.closed) {
    job.listeners.add(display);
    if (job.preview?.confidence >= .70) display(job.preview);
  }
  const car = await job.result;
  provisionalCars.delete(shot);
  shot.car = { ...car };
  if (session !== state.shots || !session.includes(shot)) return;
  lastIdentification = {
    model:car.aiModel || (car.src === 'vision' ? 'Cloud Vision' : 'Aucun résultat'),
    confidence:car.confidence, ms:Math.round(performance.now()-start),
    cached, previewMs:cached ? null : job.previewMs
  };
  console.info('SuperSpot résultat', shot.id, car.status, Math.round(performance.now() - start), 'ms');
  refreshCarTags(shot);
  if (state.previewId === shot.id) armPreviewTimer(shot, 6000);
  if (huntMode()) modeOnCar(shot); // valider le Bingo avant les traitements annexes du CarDex
  if (shot.kept) registerKept(shot); // photo déjà gardée : le CarDex attendait la fin de l'identification
}

// Nom affiché : marque, modèle, génération (si Gemini la donne et qu'elle n'est pas déjà dans le nom), années
function carFullName(c) {
  const label = String(c.label || '');
  const g = String(c.generation || '').trim();
  if (!g || new RegExp(`(^|[\\s(/-])${g.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[\\s)/-])`, 'i').test(label)) return label;
  const m = label.match(/^(.*?)(\s*\([^)]*\)\s*\??)?$/); // « Renault Clio (2019–) » → « Renault Clio V (2019–) »
  return `${m[1]} ${g}${m[2] || ''}`;
}
// Recherche Google : modèle + génération + première année (« Renault Clio V 2019 »)
function carSearchQuery(c) {
  const name = carFullName(c).replace(/\s*\([^)]*\)/g, '').replace(/\s*\?$/, '').trim();
  const y = String(c.years || '').match(/\d{4}/) || String(c.label || '').match(/\((\d{4})/);
  const year = y ? (y[1] || y[0]) : '';
  return year && !name.includes(year) ? `${name} ${year}` : name;
}

// Étiquette grise, texte blanc, posée sur la photo
function carTag(shot, withLens) {
  const t = el('div', 'car-tag');
  t.dataset.shot = shot.id;
  fillCarTag(t, shot, withLens);
  return t;
}
function fillCarTag(t, shot, withLens) {
  const c = provisionalCars.get(shot) || shot.car;
  t.hidden = !c || (c.status !== 'ok' && c.status !== 'pending' && !withLens);
  t.classList.toggle('pending', !!c && c.status === 'pending');
  t.innerHTML = '';
  if (!c) return;
  if (c.status === 'ok') {
    // nom complet (génération comprise) ; un clic ouvre la recherche Google du modèle (ex. « Renault Clio V 2019 »)
    // années de production « (2012–2015) » sur une 2e ligne (planche-contact)
    const full = carFullName(c).replace(/\s*\?$/, ''), ym = full.match(/^(.*?)\s*(\([^()]*\d{4}[^()]*\))$/);
    const n = el('a', 'car-tag-name', `<span class="car-tag-model">🚘 ${c.src === 'vision' ? '≈ ' : ''}${esc(ym ? ym[1] : full)}</span>${ym ? ` <span class="car-tag-years">${esc(ym[2])}</span>` : ''}`);
    n.href = `https://www.google.com/search?q=${encodeURIComponent(carSearchQuery(c))}`;
    n.target = '_blank';
    n.rel = 'noopener';
    n.addEventListener('click', (ev) => ev.stopPropagation());
    n.title = `Rechercher « ${carSearchQuery(c)} » sur Google` + (c.generation ? ` · génération ${c.generation}` : '') + (c.src === 'vision' ? ' · reconnaissance simplifiée (Cloud Vision)' : c.src === 'gemini' ? ' · Gemini' : '') + (c.alts && c.alts.length ? ` · autres pistes : ${c.alts.join(', ')}` : '');
    t.appendChild(n);
    if (c.value) { const v = el('span', 'car-tag-value', `💰 ${fmtEuro(c.value)}`); v.title = 'Cote estimée par Gemini (marché actuel)'; t.appendChild(v); }
  }
  else if (c.status === 'pending') t.appendChild(el('span', 'car-tag-name', 'Identification…'));
  else if (withLens) t.appendChild(el('span', 'car-tag-name muted-tag', 'Modèle inconnu'));
  if (withLens && c.status !== 'pending') {
    const b = el('button', 'car-tag-lens', 'Google Lens');
    b.type = 'button';
    b.title = 'Copier la photo et ouvrir Google Lens (colle-la avec Ctrl+V)';
    b.addEventListener('click', (ev) => { ev.stopPropagation(); openInLens(shot); });
    t.appendChild(b);
  }
}
function refreshCarTags(shot) {
  if(state.previewId===shot.id)window.PuzzleSpot?.refreshPreviewButton();
  document.querySelectorAll(`.car-tag[data-shot="${shot.id}"]`).forEach((t) => fillCarTag(t, shot, !!t.querySelector('.car-tag-lens') || t.closest('.pv-img, .thumb') != null));
}

// Recherche manuelle : la photo est copiée, Google Lens s'ouvre dans un nouvel onglet, Ctrl+V pour chercher
async function openInLens(shot) {
  const tab = window.open('https://lens.google.com/', '_blank', 'noopener');
  try {
    const { img, cors } = await getShotImage(shot);
    if (!cors) throw new Error('cors');
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    toast('Photo copiée : dans Google Lens, fais Ctrl+V pour lancer la recherche.', 4500);
  } catch (e) {
    toast('Copie impossible : télécharge la photo puis glisse-la dans Google Lens.', 4500);
  }
  return tab;
}

// ---------- Aperçu de la dernière photo (avec corbeille) ----------
function showPreview(shot) {
  const box = $('#shot-preview');
  state.previewId = shot.id;
  const n = state.shots.findIndex((s) => s.id === shot.id) + 1;
  $('#pv-title').textContent = `Photo ${n}/${MAX_SHOTS}`;
  const frame = $('#pv-img');
  frame.innerHTML = '<span class="pv-loading">Développement…</span>';
  let fullReady = false;
  const paint = ({ img }) => {
    if (state.previewId !== shot.id) return;
    frame.replaceChildren(img.cloneNode(), carTag(shot, true));
  };
  // Réutiliser la photo déjà demandée par Flash-Lite, sans requête supplémentaire.
  if (plainShots.has(shot)) plainShot(shot).then(image => {
    if (!fullReady && !image.failed) paint(image);
  });
  getShotImage(shot).then(image => { fullReady = true; paint(image); });
  renderPreviewNav();
  window.PuzzleSpot?.refreshPreviewButton();
  document.body.classList.add('pv-open');
  box.hidden = false;
  box.classList.remove('show');
  void box.offsetWidth;
  box.classList.add('show');
  armPreviewTimer(shot, 5000);
}

// L'aperçu reste ouvert tant que la voiture est en cours d'identification, puis se ferme quelques secondes après le résultat
function armPreviewTimer(shot, ms) {
  clearTimeout(showPreview._t);
  if (state.previewId !== shot.id || $('#shot-preview').matches(':hover') || previewBig()) return;
  if (shot.car && (shot.car.status === 'pending' || shot.car.quick)) return; // reconnaissance pas encore terminée
  showPreview._t = setTimeout(hidePreview, ms);
}

// Sélecteur de captures dans l'aperçu : flèches ‹ ›, points, glisser du doigt
function renderPreviewNav() {
  const k = state.shots.findIndex((s) => s.id === state.previewId);
  const n = state.shots.length;
  $('#pv-prev').hidden = $('#pv-next').hidden = n < 2;
  $('#pv-prev').disabled = k <= 0;
  $('#pv-next').disabled = k >= n - 1;
  const dots = $('#pv-dots');
  dots.hidden = n < 2;
  dots.innerHTML = n < 2 ? '' : state.shots.map((s, i) => `<i class="${i === k ? 'on' : ''}"></i>`).join('');
}
function previewStep(d) {
  const k = state.shots.findIndex((s) => s.id === state.previewId);
  const next = state.shots[k + d];
  if (k < 0 || !next) return;
  showPreview(next);
  clearTimeout(showPreview._t);
  armPreviewTimer(next, 8000);
}

// Aperçu agrandi (quasi plein écran), avec la même barre et la même étiquette
function previewBig() { return $('#shot-preview').classList.contains('big'); }
function setPreviewBig(on) {
  if (on && !state.previewId) return;
  $('#shot-preview').classList.toggle('big', on);
  $('#pv-backdrop').hidden = !on;
  $('#pv-zoom').textContent = on ? '⤡' : '⤢';
  $('#pv-zoom').title = on ? 'Réduire (clic sur l\'image, touche F ou Échap)' : 'Agrandir (clic sur l\'image ou touche F)';
  clearTimeout(showPreview._t);
  if (!on) { const s = state.shots.find((x) => x.id === state.previewId); if (s) armPreviewTimer(s, 4000); }
}
function hidePreview() {
  setPreviewBig(false);
  resumeDuelClock();
  if (!$('#modal-pause').classList.contains('open')) resumeTimed();
  clearTimeout(showPreview._t);
  state.previewId = null;
  $('#shot-preview').classList.remove('show');
  $('#shot-preview').hidden = true;
  if (document.body.classList.contains('pv-open')) {
    document.body.classList.remove('pv-open');
    $('#minimap').dispatchEvent(new Event('previewclosed'));
  }
}

function deletePreviewed() {
  const id = state.previewId;
  if (!id) return;
  const i = state.shots.findIndex((s) => s.id === id);
  if (i < 0) return;
  if(state.bingo?.won && !state.live)return;
  state.shots.splice(i, 1);
  if(state.bingo && !state.live && typeof bingoPhotoRemoved==='function')bingoPhotoRemoved(id);
  state.selected = state.selected.filter((x) => x !== id);
  delete state.edits[id];
  state.imgCache.delete(id);
  hidePreview();
  renderFilm();
  renderStrip();
  sendStatus();
  toast(`Photo supprimée · ${MAX_SHOTS - state.shots.length} restante${MAX_SHOTS - state.shots.length > 1 ? 's' : ''}`);
}

function anyModalOpen() {
  return !!document.querySelector('.modal.open, #reveal:not([hidden])');
}
function openModal(sel) { $(sel).classList.add('open'); }
function closeModal(sel) { $(sel).classList.remove('open'); }

// ---------------------------------------------------------------------
//  Voyage
// ---------------------------------------------------------------------
// Menu déroulant sous le nom de la ville : changer de ville, avec recherche
function openTravel() {
  if(window.PuzzleSpot?.active()){toast('Retrouve la voiture dans ce quartier.');return;}
  if (state.noMove || state.live) {
    toast(state.live ? 'En duel, on ne change pas de lieu pendant une manche.' : 'Mode « sans bouger » : pas de voyage.');
    return;
  }
  setAiming(false);
  $('#travel-menu').hidden = false;
  $('#hud-loc').setAttribute('aria-expanded', 'true');
  $('#travel-search').value = '';
  renderTravelMenu();
  setTimeout(() => $('#travel-search').focus(), 30);
}

function renderTravelMenu() {
  const q = $('#travel-search').value.trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const list = $('#travel-menu-list');
  list.innerHTML = '';
  const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const items = SPOTS.filter((s) => !q || norm(`${s.name} ${s.place} ${spotCountry(s.country || '')}`).includes(q));
  const worldRow = () => {
    const b = el('button', 'travel-row world-row', `<b>🌍 Partout dans le monde</b><small>Chercher « ${esc($('#travel-search').value.trim())} » (adresse, lieu, coordonnées)</small>`);
    b.addEventListener('click', () => renderWorldResults(list, $('#travel-search').value, (sp) => { closeTravelMenu(); travelTo(sp); }));
    return b;
  };
  const canWorld = q && !state.demo;
  if (!items.length && canWorld) list.appendChild(worldRow());
  // en tête : le lieu actuel (ville du jeu ou lieu choisi à la main), puis les derniers lieux Open World
  const mine = [];
  if (state.spot) mine.push(state.spot);
  for (const w of recentWorld()) if (!mine.some((m) => m.id === w.id)) mine.push(w);
  const top = mine.filter((s) => !q || norm(`${s.name} ${s.place}`).includes(q));
  const row = (s, extra = '') => {
    const cur = state.spot && s.id === state.spot.id;
    // lieu Open World : la ville en titre, la rue dessous (« Castelnau-le-Lez · 1560 Avenue de l'Europe »)
    const title = s.world ? (s.place.split(',')[0].trim() || s.name) : (s.st ? `${s.name}, ${s.st}` : s.name);
    const sub = s.world ? s.name : ''; // villes : pas de quartier affiché (départ aléatoire)
    const b = el('button', 'travel-row' + (cur ? ' current' : '') + extra, `<b>${esc(title)}</b>${sub ? `<small>${s.world ? '📍 ' : ''}${esc(sub)}</small>` : ''}${cur ? '<i>ici</i>' : ''}`);
    b.addEventListener('click', () => { closeTravelMenu(); if (!cur) travelTo(s); });
    return b;
  };
  for (const s of top) list.appendChild(row(s, ' mine'));
  // villes du jeu regroupées par pays (ordre alphabétique), avec le drapeau en intertitre
  for (const g of spotsByCountry()) {
    const inGroup = g.spots.filter((s) => !top.some((t) => t.id === s.id) && (!q || norm(`${s.name} ${s.place} ${g.name}`).includes(q)));
    if (!inGroup.length) continue;
    list.appendChild(el('div', 'travel-group', `${flagHtml(g.cc)}<span>${esc(g.name)}</span>`));
    for (const s of inGroup) list.appendChild(row(s));
  }
  if (!list.children.length && !canWorld) list.appendChild(el('p', 'muted small travel-empty', 'Aucune ville trouvée.'));
  const box = el('div', 'suggest-box');
  if (canWorld) {
    if (items.length) list.appendChild(box); else list.insertBefore(box, list.firstChild);
    if (items.length) list.appendChild(worldRow());
  }
  const pick = (sp) => { closeTravelMenu(); travelTo(sp); };
  scheduleSuggest($('#travel-search'), (found) => {
    box.innerHTML = '';
    if (!found || !found.length) return;
    box.appendChild(el('p', 'suggest-title', 'Suggestions'));
    for (const f of found) box.appendChild(suggestRow(f, pick));
  });
}

// Flèches haut/bas pour passer d'une suggestion à l'autre
document.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const row = document.activeElement && document.activeElement.closest && document.activeElement.closest('.travel-row');
  if (!row) return;
  const list = row.closest('.travel-menu-list');
  const rows = [...list.querySelectorAll('.travel-row')];
  const i = rows.indexOf(row) + (e.key === 'ArrowDown' ? 1 : -1);
  e.preventDefault(); e.stopPropagation();
  if (i < 0) { const inp = $({ 'world-list': '#world-search', 'lobby-world-list': '#lobby-world-search' }[list.id] || '#travel-search'); inp.focus(); return; }
  if (rows[i]) rows[i].focus();
}, true);

// ---------- Bouton « Open World » de l'accueil ----------
function openWorldModal() {
  $('#home-error').textContent = '';
  if (!checkIdentity()) return;
  if (state.demo) { homeError('L\'L\'Open World a besoin de Google Street View : il ne marche pas en mode démo.'); return; }
  homeWorld.reset();
  openModal('#modal-world');
  setTimeout(() => $('#world-search').focus(), 30);
  loadMaps(state.key).then(initWorldMap).catch(() => { $('#world-pick').textContent = 'Carte indisponible : vérifie ta clé Google.'; });
}
// Grande carte de l'Open World : un clic choisit le lieu (couverture Street View en bleu, comme dans le jeu)
let worldMap = null, worldMarker = null, worldPick = null;
function initWorldMap() {
  worldPick = null;
  $('#btn-world-here').disabled = true;
  $('#world-pick').textContent = 'Clique où tu veux jouer (molette, pincement ou boutons + et − pour zoomer). Les lignes bleues montrent les rues couvertes par Street View.';
  if (worldMarker) worldMarker.setMap(null);
  if (worldMap) return;
  const recent = recentWorld()[0];
  const c = recent ? { lat: recent.points[0][0], lng: recent.points[0][1] } : { lat: 30, lng: 5 };
  worldMap = new google.maps.Map($('#world-map'), {
    center: c, zoom: recent ? 5 : 2, minZoom: 1, maxZoom: 21, disableDefaultUI: true, zoomControl: true,
    clickableIcons: false, gestureHandling: 'greedy', backgroundColor: '#1d2027',
    styles: [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }],
  });
  new google.maps.StreetViewCoverageLayer().setMap(worldMap);
  worldMarker = new google.maps.Marker({ clickable: false });
  worldMap.addListener('click', async (e) => {
    const lat = e.latLng.lat(), lng = e.latLng.lng();
    const coords = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    const pick = worldPick = { lat, lng, name: coords, place: 'Coordonnées GPS' };
    worldMarker.setPosition(e.latLng); worldMarker.setMap(worldMap);
    $('#btn-world-here').disabled = false;
    $('#world-pick').textContent = `📍 ${coords}`;
    try {
      const res = await new google.maps.Geocoder().geocode({ location: { lat, lng }, language: LANG });
      const r = (res.results || []).find((x) => !x.types.includes('plus_code')) || (res.results || [])[0];
      if (!r || worldPick !== pick) return;
      const parts = r.formatted_address.split(',').map((s) => s.trim());
      pick.name = parts[0]; pick.place = parts.slice(1).join(', ') || parts[0];
      $('#world-pick').textContent = `📍 ${r.formatted_address}`;
    } catch { /* sans Geocoding API : on garde les coordonnées */ }
  });
}
async function startWorldAt(spot) {
  closeModal('#modal-world');
  state.noMove = false;
  try { await beginSession({ spot }); } catch (e) { console.error(e); homeError(e.message || 'Impossible de démarrer.'); }
}
// Recherche Open World réutilisable (accueil et salon du duel) : suggestions pendant la frappe, Entrée = premier résultat
function worldSearchBox(input, list, onPick) {
  let sug = { q: '', items: [] };
  const onInput = () => scheduleSuggest(input, (found) => {
    list.innerHTML = '';
    sug = { q: input.value.trim(), items: found || [] };
    for (const f of found || []) list.appendChild(suggestRow(f, onPick));
    if (gPlacesOff && found && found.length) {
      list.appendChild(el('p', 'muted small travel-empty', 'Suggestions OpenStreetMap. Pour avoir les mêmes que Google Maps, active « Places API (New) » sur ta clé Google.'));
    }
  });
  const run = () => {
    const q = input.value.trim();
    if (!q) return;
    // Entrée : la première suggestion si elle correspond au texte tapé, sinon recherche Google
    if (sug.q === q && sug.items.length) {
      suggestToSpot(sug.items[0]).then(onPick).catch(() => renderWorldResults(list, q, onPick));
      return;
    }
    renderWorldResults(list, q, onPick);
  };
  input.addEventListener('input', onInput);
  return { run, reset: () => { sug = { q: '', items: [] }; input.value = ''; list.innerHTML = ''; } };
}
let homeWorld = null;
const runWorldSearch = () => homeWorld && homeWorld.run();

// ---------- Open World dans le salon du duel (choix de l'hôte) ----------
let lobbyWorld = null;
function onLobbyDest() {
  const box = $('#lobby-world');
  const want = $('#lobby-dest').value === 'world';
  box.hidden = !want;
  updateDuelGo();
  if (!want) return;
  if (state.demo) { box.hidden = true; $('#lobby-dest').value = 'random'; toast('L\'L\'Open World a besoin de Google Street View : il ne marche pas en mode démo.', 3500); return; }
  lobbyWorld.reset();
  setTimeout(() => $('#lobby-world-search').focus(), 30);
  loadMaps(state.key).catch(() => {});
}
function pickLobbyWorld(spot) {
  const sel = $('#lobby-dest');
  let grp = sel.querySelector('optgroup.og-world');
  if (!grp) {
    grp = document.createElement('optgroup');
    grp.className = 'og-world';
    grp.label = '🌍 Open World';
    sel.insertBefore(grp, sel.querySelector('optgroup.og-cities'));
  }
  grp.innerHTML = '';
  grp.appendChild(new Option(`🌍 ${spot.name} — ${spot.place}`, spot.id));
  grp.appendChild(new Option('🔍 Chercher un autre lieu…', 'world'));
  sel.value = spot.id;
  $('#lobby-world').hidden = true;
  updateDuelGo();
  toast(`Destination : ${spot.name}`, 2500);
}
function updateDuelGo() {
  const live = state.live;
  $('#btn-duel-go').disabled = !live || !live.opp.name || $('#lobby-dest').value === 'world';
}

function closeTravelMenu() {
  const m = $('#travel-menu');
  if (!m || m.hidden) return;
  m.hidden = true;
  $('#hud-loc').setAttribute('aria-expanded', 'false');
}

function toggleTravelMenu() {
  if ($('#travel-menu').hidden) openTravel(); else closeTravelMenu();
}

// ---------------------------------------------------------------------
//  Images (chargées une fois, avec CORS si possible pour pouvoir exporter)
// ---------------------------------------------------------------------
function placeholderImage(text) {
  const c = document.createElement('canvas');
  c.width = PHOTO_W; c.height = PHOTO_H;
  const g = c.getContext('2d');
  g.fillStyle = '#1d2027'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#9aa0ab'; g.font = '600 20px Inter, sans-serif'; g.textAlign = 'center';
  text.split('\n').forEach((l, i) => g.fillText(window.t(l), c.width / 2, c.height / 2 + i * 28 - 14));
  const img = new Image();
  img.src = c.toDataURL();
  return img;
}

// ---------- Photos HD ----------
// Google ne donne pas d'image de plus de 640 px. Pour une photo nette en 1280×800, on demande
// plusieurs images plus zoomées (4 ou 6) et on les recolle en recalculant la perspective pixel par pixel.
const HD_W = 1280;
const HD_H = 800;
const HD_TILE = 640;
const HD_MIN_FOV = 0; // photo HD à tous les zooms (avant : 640 px sous 25°, pixellisée sur les résultats)
const RAD = Math.PI / 180;

// Repère de la caméra (x = droite, y = haut, z = devant) pour un cap et une inclinaison donnés
function camBasis(headingDeg, pitchDeg) {
  const t = headingDeg * RAD;
  const f = pitchDeg * RAD;
  return {
    F: [Math.cos(f) * Math.sin(t), Math.sin(f), Math.cos(f) * Math.cos(t)],
    R: [Math.cos(t), 0, -Math.sin(t)],
    U: [-Math.sin(f) * Math.sin(t), Math.cos(f), -Math.sin(f) * Math.cos(t)],
  };
}
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const angle3 = (a, b) => Math.acos(clamp(dot3(norm3(a), norm3(b)), -1, 1)) / RAD;

function hdTiles(shot, HD_W = 1280, HD_H = 800) {
  const B = camBasis(shot.heading, shot.pitch);
  const f = (HD_W / 2) / Math.tan((shot.fov / 2) * RAD);
  const ray = (x, y) => [0, 1, 2].map((k) => B.F[k] * f + B.R[k] * (x - HD_W / 2) + B.U[k] * (HD_H / 2 - y));
  const big = HD_W > 1280; // Ultra HD : plus d'images, plus zoomées
  const cols = big ? Math.ceil(HD_W / 560) : shot.fov > 80 ? 3 : 2;
  const rows = big ? Math.ceil(HD_H / 560) : 2;
  const tiles = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = (HD_W * c) / cols, x1 = (HD_W * (c + 1)) / cols;
      const y0 = (HD_H * r) / rows, y1 = (HD_H * (r + 1)) / rows;
      const d = norm3(ray((x0 + x1) / 2, (y0 + y1) / 2));
      const heading = (Math.atan2(d[0], d[2]) / RAD + 360) % 360;
      const pitch = Math.asin(d[1]) / RAD;
      let half = 0;
      for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1], [x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]]) {
        half = Math.max(half, angle3(d, ray(x, y)));
      }
      const fov = Math.min(120, half * 2 * 1.08 + 2);
      tiles.push({ heading, pitch, fov });
    }
  }
  return tiles;
}

function tileUrl(shot, t) {
  const p = new URLSearchParams({
    size: `${HD_TILE}x${HD_TILE}`,
    pano: shot.pano,
    heading: t.heading.toFixed(2),
    pitch: t.pitch.toFixed(2),
    fov: t.fov.toFixed(2),
    return_error_code: 'true',
    key: state.key,
  });
  return `https://maps.googleapis.com/maps/api/streetview?${p}`;
}

function loadCorsImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer-when-downgrade';
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function buildHdImage(shot, HD_W = 1280, HD_H = 800) {
  const tiles = hdTiles(shot, HD_W, HD_H);
  const imgs = await Promise.all(tiles.map((t) => loadCorsImage(tileUrl(shot, t))));
  const px = imgs.map((img) => {
    const c = document.createElement('canvas');
    c.width = HD_TILE; c.height = HD_TILE;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, HD_TILE, HD_TILE);
    return g.getImageData(0, 0, HD_TILE, HD_TILE).data; // échoue si Google refuse le CORS
  });
  const cams = tiles.map((t) => ({ ...camBasis(t.heading, t.pitch), ft: (HD_TILE / 2) / Math.tan((t.fov / 2) * RAD) }));
  const B = camBasis(shot.heading, shot.pitch);
  const f = (HD_W / 2) / Math.tan((shot.fov / 2) * RAD);
  const out = document.createElement('canvas');
  out.width = HD_W; out.height = HD_H;
  const og = out.getContext('2d');
  const od = og.createImageData(HD_W, HD_H);
  const o = od.data;
  const T = HD_TILE, Tm = HD_TILE - 1.001;
  const d = [0, 0, 0];
  for (let y = 0; y < HD_H; y++) {
    const vy = HD_H / 2 - y - 0.5;
    for (let x = 0; x < HD_W; x++) {
      const vx = x + 0.5 - HD_W / 2;
      d[0] = B.F[0] * f + B.R[0] * vx + B.U[0] * vy;
      d[1] = B.F[1] * f + B.R[1] * vx + B.U[1] * vy;
      d[2] = B.F[2] * f + B.R[2] * vx + B.U[2] * vy;
      // image la plus centrée sur ce pixel
      let best = 0, bz = -Infinity;
      for (let k = 0; k < cams.length; k++) {
        const z = dot3(d, cams[k].F);
        if (z > bz) { bz = z; best = k; }
      }
      const cam = cams[best];
      const u = clamp(T / 2 + (cam.ft * dot3(d, cam.R)) / bz - 0.5, 0, Tm);
      const v = clamp(T / 2 - (cam.ft * dot3(d, cam.U)) / bz - 0.5, 0, Tm);
      // interpolation bilinéaire
      const u0 = u | 0, v0 = v | 0, fu = u - u0, fv = v - v0;
      const src = px[best];
      const i00 = (v0 * T + u0) * 4, i10 = i00 + 4, i01 = i00 + T * 4, i11 = i01 + 4;
      const j = (y * HD_W + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const a = src[i00 + ch] + (src[i10 + ch] - src[i00 + ch]) * fu;
        const b = src[i01 + ch] + (src[i11 + ch] - src[i01 + ch]) * fu;
        o[j + ch] = a + (b - a) * fv;
      }
      o[j + 3] = 255;
    }
  }
  og.putImageData(od, 0, 0);
  const img = new Image();
  await new Promise((resolve) => { img.onload = resolve; img.src = out.toDataURL('image/jpeg', 0.93); });
  return img;
}

function getShotImage(shot) {
  if (state.imgCache.has(shot.id)) return state.imgCache.get(shot.id);
  if (shot.pano && shot.seed == null && shot.fov >= HD_MIN_FOV) {
    // photo HD ; si ça échoue (CORS, quota…), on retombe sur l'image simple de 640 px
    const hd = buildHdImage(shot)
      .then((img) => ({ img, cors: true, hd: true }))
      .catch((e) => { console.warn('Photo HD impossible, image simple utilisée', e); return plainShot(shot); });
    state.imgCache.set(shot.id, hd);
    return hd;
  }
  const p = plainShot(shot);
  state.imgCache.set(shot.id, p);
  return p;
}

function loadPlainShot(shot) {
  return new Promise((resolve) => {
    // Adresse complète de la page envoyée à Google : sinon une clé limitée à « …/superspot/* » refuse l'image
    const withCors = new Image();
    withCors.referrerPolicy = 'no-referrer-when-downgrade';
    withCors.crossOrigin = 'anonymous';
    withCors.onload = () => resolve({ img: withCors, cors: true });
    withCors.onerror = () => {
      const plain = new Image();
      plain.referrerPolicy = 'no-referrer-when-downgrade';
      plain.onload = () => resolve({ img: plain, cors: false });
      plain.onerror = () => {
        const ph = placeholderImage('Image indisponible\nVérifie ta clé (Street View Static API)');
        const done = () => resolve({ img: ph, cors: true, failed: true });
        if (ph.complete) done(); else ph.onload = done;
      };
      plain.src = shot.src;
    };
    withCors.src = shot.src;
  });
}

// ---------------------------------------------------------------------
//  Planche contact (choix des 3)
// ---------------------------------------------------------------------
function goToSelection() {
  if(typeof bingoCelebrating==='function'&&bingoCelebrating())return;
  // Contre la montre : parties jouées et record (temps le plus court pour les 10 clichés)
  const tm = state.timed;
  if (tm && !tm.counted && !huntMode() && !state.live && !state.demo && typeof profile === 'object') {
    tm.counted = true;
    const st = profile.stats;
    st.timedGames = (st.timedGames || 0) + 1;
    if (state.shots.length >= MAX_SHOTS) { const used = tm.ms - timedLeft(); if (!st.timedBest || used < st.timedBest) st.timedBest = used; }
    if (typeof saveProfile === 'function') saveProfile();
  }
  hidePreview();
  if (!state.shots.length) return;
  closeModal('#modal-travel');
  setAiming(false);
  const keep = Math.min(KEEP, state.shots.length);
  state.selected = state.selected.filter((id) => state.shots.some((s) => s.id === id));
  $('#keep-count').textContent = keep;
  show('screen-select');
  setPhase('select');
  renderContactSheet();
}

function renderContactSheet() {
  const grid = $('#contact-grid');
  grid.innerHTML = '';
  const keep = Math.min(KEEP, state.shots.length);
  state.shots.forEach((shot, i) => {
    const sel = state.selected.includes(shot.id);
    const card = el('div', 'shot-card' + (sel ? ' selected' : ''));
    card.innerHTML = `
      <div class="thumb"></div>
      <span class="num">${String(i + 1).padStart(2, '0')}</span>
      <span class="check">${sel ? '✓' : ''}</span>
      <div class="meta">
        <div>
          <div class="car-name">${esc(shot.city)}</div>
          <div class="sub">${esc(shot.place)} · ${focalMm(shot.fov)} mm</div>
          ${locHtml(shot)}
        </div>
      </div>`;
    getShotImage(shot).then(({ img }) => {
      const t = card.querySelector('.thumb');
      t.appendChild(img.cloneNode());
      t.appendChild(carTag(shot, true));
    });
    card.addEventListener('click', () => {
      const idx = state.selected.indexOf(shot.id);
      if (idx >= 0) state.selected.splice(idx, 1);
      else if (state.selected.length < keep) state.selected.push(shot.id);
      else { state.selected.shift(); state.selected.push(shot.id); }
      renderContactSheet();
    });
    grid.appendChild(card);
  });
  const btn = $('#btn-to-edit');
  btn.disabled = state.selected.length !== keep;
  btn.textContent = `Retoucher (${state.selected.length}/${keep})`;
  // Car Bingo en solo : on peut passer sans rien garder (mode découverte, pas de jugement)
  const freeSkip = !!state.bingo && !state.live;
  $('#btn-skip-edit').disabled = (btn.disabled && !freeSkip)||(freeSkip&&bingoFinishing.has(state.bingo));
  if(freeSkip&&bingoFinishing.has(state.bingo))btn.disabled=true;
  $('#btn-skip-edit').title = freeSkip ? 'Enregistrer toutes les voitures reconnues dans le CarDex, sans retouche' : 'Garder les photos telles quelles, sans retouche';
}

const focalMm = (fov) => Math.round(18 / Math.tan((fov * Math.PI) / 360));

// ---------------------------------------------------------------------
//  Retouche
// ---------------------------------------------------------------------
const DEFAULT_EDIT = {
  preset: 'original', brightness: 100, contrast: 100, saturation: 100, warmth: 0,
  vignette: 0, grain: 0, sepia: 0, gray: 0, hue: 0, tint: null, fade: 0,
  bands: false, caption: false,
};

const PRESETS = [
  { id: 'original', name: 'Original', p: {} },
  { id: 'cinema', name: 'Cinéma', p: { contrast: 118, saturation: 85, warmth: 18, vignette: 45, tint: 'rgba(0,140,160,0.18)', bands: true } },
  { id: 'golden', name: 'Golden Hour', p: { brightness: 106, saturation: 125, warmth: 60, vignette: 30 } },
  { id: 'noir', name: 'Noir & Blanc', p: { gray: 100, contrast: 135, vignette: 55, grain: 35 } },
  { id: 'retro', name: 'Rétro 80s', p: { sepia: 30, saturation: 130, hue: -8, warmth: 30, grain: 45, fade: 18 } },
  { id: 'neon', name: 'Néon', p: { saturation: 165, contrast: 118, hue: 12, tint: 'rgba(255,0,170,0.28)', vignette: 40 } },
  { id: 'arctic', name: 'Glacé', p: { brightness: 108, saturation: 75, warmth: -55, contrast: 105 } },
  { id: 'magazine', name: 'Magazine', p: { brightness: 103, contrast: 112, saturation: 115, vignette: 22, caption: true } },
];

const SLIDERS = [
  { k: 'brightness', label: 'Luminosité', min: 50, max: 150, unit: '%' },
  { k: 'contrast', label: 'Contraste', min: 50, max: 170, unit: '%' },
  { k: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
  { k: 'warmth', label: 'Température', min: -100, max: 100, unit: '' },
  { k: 'vignette', label: 'Vignettage', min: 0, max: 100, unit: '' },
  { k: 'grain', label: 'Grain argentique', min: 0, max: 100, unit: '' },
];

const editOf = (shot) => shot.edit || state.edits[shot.id] || DEFAULT_EDIT;

function goToEdit() {
  if(typeof bingoCelebrating==='function'&&bingoCelebrating())return;
  state.selected.forEach((id) => { if (!state.edits[id]) state.edits[id] = { ...DEFAULT_EDIT }; });
  state.editIndex = 0;
  show('screen-edit');
  setPhase('edit');
  $('#btn-to-results').textContent = state.live ? 'Envoyer mes photos' : 'Terminer';
  buildEditorControls();
  renderEditTabs();
  refreshEditor();
}

function currentEditShot() {
  return state.shots.find((s) => s.id === state.selected[state.editIndex]);
}

function buildEditorControls() {
  const pres = $('#presets');
  pres.innerHTML = '';
  PRESETS.forEach((pr) => {
    const b = el('button', null, pr.name);
    b.dataset.id = pr.id;
    b.addEventListener('click', () => {
      const shot = currentEditShot();
      state.edits[shot.id] = { ...DEFAULT_EDIT, ...pr.p, preset: pr.id };
      refreshEditor();
    });
    pres.appendChild(b);
  });

  const box = $('#sliders');
  box.innerHTML = '';
  SLIDERS.forEach((s) => {
    const wrap = el('label', 'slider');
    wrap.innerHTML = `<span>${s.label}</span><output></output><input type="range" min="${s.min}" max="${s.max}" step="1">`;
    const input = wrap.querySelector('input');
    input.addEventListener('input', () => {
      const e = state.edits[currentEditShot().id];
      e[s.k] = Number(input.value);
      wrap.querySelector('output').textContent = input.value + s.unit;
      drawEditor();
    });
    box.appendChild(wrap);
  });

  $('#opt-bands').onchange = (ev) => { state.edits[currentEditShot().id].bands = ev.target.checked; drawEditor(); };
  $('#opt-caption').onchange = (ev) => { state.edits[currentEditShot().id].caption = ev.target.checked; drawEditor(); };
  $('#btn-reset').onclick = () => { state.edits[currentEditShot().id] = { ...DEFAULT_EDIT }; refreshEditor(); };
}

function renderEditTabs() {
  const tabs = $('#edit-tabs');
  tabs.innerHTML = '';
  state.selected.forEach((id, i) => {
    const shot = state.shots.find((s) => s.id === id);
    const b = el('button', i === state.editIndex ? 'active' : '');
    b.title = `Photo ${i + 1}`;
    getShotImage(shot).then(({ img }) => b.appendChild(img.cloneNode()));
    b.addEventListener('click', () => { state.editIndex = i; renderEditTabs(); refreshEditor(); });
    tabs.appendChild(b);
  });
}

function refreshEditor() {
  const e = state.edits[currentEditShot().id];
  document.querySelectorAll('#presets button').forEach((b) => b.classList.toggle('active', b.dataset.id === e.preset));
  document.querySelectorAll('#sliders .slider').forEach((wrap, i) => {
    const s = SLIDERS[i];
    wrap.querySelector('input').value = e[s.k];
    wrap.querySelector('output').textContent = e[s.k] + s.unit;
  });
  $('#opt-bands').checked = e.bands;
  $('#opt-caption').checked = e.caption;
  drawEditor();
}

async function drawEditor() {
  const shot = currentEditShot();
  const { img } = await getShotImage(shot);
  renderPhoto($('#edit-canvas'), img, state.edits[shot.id], shot);
}

let grainCache = null;
function grainCanvas(w, h) {
  if (grainCache && grainCache.width === w && grainCache.height === h) return grainCache;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const data = g.createImageData(w, h);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 255;
    data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
    data.data[i + 3] = 255;
  }
  g.putImageData(data, 0, 0);
  grainCache = c;
  return c;
}

// Dessine la photo retouchée dans un canvas
function renderPhoto(canvas, img, e, shot) {
  const W = img.naturalWidth || PHOTO_W;
  const H = img.naturalHeight || PHOTO_H;
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  g.save();
  g.filter = `brightness(${e.brightness}%) contrast(${e.contrast}%) saturate(${e.saturation}%) sepia(${e.sepia}%) grayscale(${e.gray}%) hue-rotate(${e.hue}deg)`;
  g.drawImage(img, 0, 0, W, H);
  g.restore();

  const layer = (op, style, alpha = 1) => {
    g.save();
    g.globalCompositeOperation = op;
    g.globalAlpha = alpha;
    g.fillStyle = style;
    g.fillRect(0, 0, W, H);
    g.restore();
  };
  if (e.warmth > 0) layer('soft-light', `rgba(255,140,20,${(e.warmth / 100) * 0.75})`);
  if (e.warmth < 0) layer('soft-light', `rgba(30,110,255,${(-e.warmth / 100) * 0.75})`);
  if (e.tint) layer('soft-light', e.tint);
  if (e.fade) layer('screen', `rgba(60,50,70,${e.fade / 100})`);

  if (e.grain) {
    g.save();
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = (e.grain / 100) * 0.45;
    g.drawImage(grainCanvas(W, H), 0, 0);
    g.restore();
  }
  if (e.vignette) {
    const r = Math.hypot(W, H) / 2;
    const grad = g.createRadialGradient(W / 2, H / 2, r * 0.35, W / 2, H / 2, r);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${(e.vignette / 100) * 0.9})`);
    layer('source-over', grad);
  }
  const band = e.bands ? Math.round(H * 0.11) : 0;
  if (band) {
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, band);
    g.fillRect(0, H - band, W, band);
  }
  if (e.caption) {
    const { town, street } = captionParts(shot);
    const title = town.toUpperCase();
    const sub = [street.toUpperCase(), shot.by ? window.t(`PHOTO ${shot.by.toUpperCase()}`) : ''].filter(Boolean).join(' · ');
    const tSize = Math.round(W * 0.045), sSize = Math.round(W * 0.022), gap = Math.round(W * 0.016);
    const x = Math.round(W * 0.04);
    const y = H - band - Math.round(H * 0.06); // ligne de base de l'adresse
    const ty = sub ? y - sSize - gap : y;     // ligne de base de la ville, quelques pixels au-dessus de l'adresse
    g.save();
    g.shadowColor = 'rgba(0,0,0,.7)';
    g.shadowBlur = 8;
    g.fillStyle = '#e10600';
    const top = ty - Math.round(tSize * 0.8);
    g.fillRect(x, top, 6, y - top + Math.round(sSize * 0.15));
    g.fillStyle = '#fff';
    g.font = `italic 800 ${tSize}px "Barlow Condensed", Impact, sans-serif`;
    g.fillText(title, x + 16, ty, W * 0.9);
    if (sub) {
      g.font = `500 ${sSize}px Inter, sans-serif`;
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.fillText(sub, x + 16, y, W * 0.9);
    }
    g.restore();
  }
}

// Légende Magazine : la ville et la rue de l'endroit où la photo a été prise (pas le point de départ)
function captionParts(shot) {
  const spot = spotById(shot.spotId);
  const parts = String(shot.addr || '').split(',').map((t) => t.trim()).filter(Boolean);
  const street = parts[0] || '';
  // adresse complète (Geocoding) : « 1358 Bis Av. de l'Europe, 34170 Castelnau-le-Lez » → ville après la virgule
  let town = parts.length > 1 ? parts[1].replace(/^\d[\d\s-]{2,}\s+/, '').replace(/\s+[A-Z]{1,3}\s*[\dA-Z\s-]{3,}$/, '').trim() : '';
  if (!town) town = spot && spot.world ? (String(shot.place || '').split(',')[0].trim() || shot.city || '') : (shot.city || '');
  // sans adresse de la photo : le lieu de la ville du jeu (jamais l'adresse de départ d'un lieu Open World)
  const fallback = spot && spot.world ? '' : (shot.place || '');
  return { town, street: street && normTxt(street) !== normTxt(town) ? street : fallback };
}

// Dessine une photo (avec ses retouches) dans une nouvelle carte
async function photoCanvas(shot) {
  const canvas = document.createElement('canvas');
  const { img } = await getShotImage(shot);
  renderPhoto(canvas, img, editOf(shot), shot);
  return canvas;
}

// ---------------------------------------------------------------------
//  Fin de séance
// ---------------------------------------------------------------------
function finishEditing() {
  if(typeof bingoCelebrating==='function'&&bingoCelebrating())return;
  const shots = state.selected.map((id) => {
    const s = state.shots.find((x) => x.id === id);
    s.edit = { ...(state.edits[id] || DEFAULT_EDIT) };
    return s;
  });
  saveShowcase(shots);
  if (state.live) submitMine(shots);  // duel : j'envoie mes photos à l'adversaire
  else { shots.forEach(retryWithGemini); goToResults(shots); }
}

// Car Bingo solo: the entire film counts for the CarDex, independent of the three artistic picks.
const bingoFinishing=new WeakSet();
async function finishBingoSkip(){
  const b=state.bingo,session=state.shots;
  if(!b||state.live||!session.length||bingoFinishing.has(b))return;
  bingoFinishing.add(b);
  $('#btn-skip-edit').disabled=true;
  $('#btn-to-edit').disabled=true;
  try{
    const pending=session.filter(s=>s.car?.status==='pending').map(s=>identificationTasks.get(s)).filter(Boolean);
    if(pending.length){
      toast('Identification des dernières voitures pour le CarDex…',5000);
      await Promise.allSettled(pending);
    }
    await waitBingoCelebration();
    if(state.bingo!==b||state.shots!==session||document.body.dataset.screen!=='screen-select')return;
    const shots=[...session];
    for(const s of shots)s.edit={...DEFAULT_EDIT};
    const showcase=shots.filter(s=>state.selected.includes(s.id));
    if(showcase.length)saveShowcase(showcase);
    // Existing progressAfterGame marks all shots kept and queues normal CarDex discoveries.
    goToResults(shots,{bingoSkip:true});
  }finally{
    bingoFinishing.delete(b);
    if(state.bingo===b&&document.body.dataset.screen==='screen-select')renderContactSheet();
  }
}

// Vitrine de l'accueil : miniatures des dernières photos gardées (localStorage, 8 au plus)
async function saveShowcase(shots) {
  if (state.demo) return; // photos de démonstration : pas de vitrine
  const uid = window.CLOUD?.user?.uid;
  const fresh = [];
  // identification encore en cours : on l'attend (20 s max) pour afficher le modèle sous la miniature
  const t0 = Date.now();
  while (shots.some((s) => s.car && s.car.status === 'pending') && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 400));
  for (const shot of shots) {
    try {
      const full = await photoCanvas(shot);
      const c = document.createElement('canvas');
      c.width = 480; c.height = Math.round(480 * full.height / full.width);
      c.getContext('2d').drawImage(full, 0, 0, c.width, c.height);
      const cp = captionParts(shot);
      const ok = shot.car && shot.car.status === 'ok';
      fresh.push({ img: c.toDataURL('image/jpeg', 0.72), city: cp.town || shot.city || '', addr: cp.street || '', car: ok ? carFullName(shot.car) : '', at: Date.now() });
    } catch (e) { /* image Google non exportable (CORS) : pas de miniature */ }
  }
  if (!fresh.length) return;
  const owner = uid || window.CLOUD?.user?.uid;
  Showcase.save(owner, Showcase.merge(fresh, Showcase.read(owner)));
  if (owner && owner === window.CLOUD?.user?.uid) window.CLOUD.schedulePush();
  if (typeof renderShowcase === 'function') renderShowcase();
}

async function goToResults(shots, {bingoSkip=false}={}) {
  stopTimed();
  clearSolo();
  state.mine = shots;
  show('screen-results');
  progressAfterGame(shots);
  if (typeof modeResults === 'function') modeResults();
  const box = $('#results');
  box.innerHTML = '';
  const total = shots.reduce((t, s) => t + shotValue(s), 0);
  $('#results-value').hidden = !total;
  $('#results-value').innerHTML = `💰 ${bingoSkip?'Valeur des voitures photographiées':'Valeur de ta sélection'} : <b>${fmtEuro(total)}</b> <span class="muted small">(cotes estimées par Gemini)</span>`;
  for (const [i, shot] of shots.entries()) {
    const card = el('div', 'result-card');
    const canvas = await photoCanvas(shot);
    card.appendChild(canvas);
    // Car Bingo : cases cochées par cette photo, affichées sur l'image
    const hits = state.bingo && typeof MX !== 'undefined' ? state.bingo.grid.cells.filter((c) => c.shot === shot.id).map((c) => MX.criterion(c.id)).filter(Boolean) : [];
    if (hits.length) card.appendChild(el('div', 'shot-bingo', hits.map((c) => `<span>${c.type === 'country' && typeof bingoFlag === 'function' ? bingoFlag(c.id.split(':')[1]) : c.icon} ${esc(c.label)}</span>`).join('')));
    const body = el('div', 'body', `
      <div class="title-row"><b>${esc(shot.city)}</b><span class="muted">${focalMm(shot.fov)} mm</span></div>
      <div class="muted small">${esc(shot.place)}</div>${locHtml(shot)}`);
    if(!bingoSkip)body.appendChild(juryBox(shot, canvas));
    const dl = el('button', 'btn small', 'Télécharger');
    dl.style.marginTop = '10px';
    dl.addEventListener('click', () => downloadCanvas(canvas, `superspot-${i + 1}-${shot.city}.png`));
    body.appendChild(dl);
    const uhd = ultraButton(shot, `superspot-${i + 1}-${shot.city}.png`);
    if (uhd) { uhd.style.marginTop = '10px'; uhd.style.marginLeft = '8px'; body.appendChild(uhd); }
    card.appendChild(body);
    box.appendChild(card);
  }
}

// Ultra HD : jusqu'à 2560×1600 (Google n'a pas beaucoup plus de détails), calculée seulement au téléchargement
function ultraSize(shot) {
  const W = clamp(Math.round((shot.fov * 45) / 16) * 16, 1280, 2560);
  return [W, Math.round(W * 0.625)];
}

function ultraButton(shot, name) {
  if (!shot.pano || shot.seed != null) return null; // mode démo : pas d'image Google
  const [W, H] = ultraSize(shot);
  if (W <= 1280) return null; // photo très zoomée : la HD est déjà au maximum
  const b = el('button', 'btn small', 'Ultra HD');
  b.title = `Télécharger en ${W}×${H} (${hdTiles(shot, W, H).length} images Google)`;
  b.addEventListener('click', async () => {
    const label = b.textContent;
    b.disabled = true;
    b.textContent = 'Calcul…';
    try {
      const img = await buildHdImage(shot, W, H);
      const c = document.createElement('canvas');
      renderPhoto(c, img, editOf(shot), shot);
      downloadCanvas(c, name.replace(/\.png$/, `-${W}x${H}.png`));
    } catch (e) {
      console.error(e);
      toast('Impossible de créer la photo Ultra HD (Google a refusé les images).', 4000);
    }
    b.disabled = false;
    b.textContent = label;
  });
  return b;
}

function downloadCanvas(canvas, name) {
  try {
    canvas.toBlob((blob) => {
      if (!blob) return alert('Export impossible.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name.replace(/[^\w.-]+/g, '_');
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  } catch (e) {
    alert('Le navigateur bloque l\'export de cette image (protection CORS de Google). Fais une capture d\'écran à la place.');
  }
}

// =====================================================================
//  DUEL EN DIRECT (1 vs 1, en même temps)
//
//  Les deux navigateurs se parlent directement grâce à PeerJS (WebRTC).
//  Si la box internet bloque cette connexion directe, les messages passent
//  par le relais ntfy.sh. L'hôte crée une salle (code à 5 lettres),
//  l'invité la rejoint. Messages échangés :
//    hello  : pseudo              start : point de départ commun
//    status : nb de photos, étape, ville (pour suivre l'adversaire en direct)
//    done   : mes 3 photos        notes : mes notes sur ses photos
//
//  L'hôte est « A », l'invité est « B » :
//    rA = notes données par A aux photos de B, rB = notes données par B à A.
// =====================================================================
const DUEL_MS = 5 * 60 * 1000;           // 5 minutes par manche pour photographier, choisir et retoucher
const ROUNDS = 3;                        // 3 manches, chacune dans un lieu différent
const SAVE_KEY = 'superspot.duel';       // partie en cours, pour pouvoir revenir après avoir quitté
const SAVE_TTL = 30 * 60 * 1000;
const PEER_PREFIX = 'superspot-v1-';
const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
// Relais de secours (gratuit, sans compte) si la connexion directe est bloquée par la box internet


const randomId = () => Math.random().toString(36).slice(2, 10);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const PHASES = {
  lobby: 'dans la salle', game: 'en séance photo', select: 'choisit ses photos', edit: 'retouche',
  done: 'a terminé ✓', rating: 'note tes photos', rated: 'a noté ✓', result: 'regarde le résultat',
};

function packEdit(e) {
  const out = {};
  for (const k of Object.keys(DEFAULT_EDIT)) if (e[k] !== DEFAULT_EDIT[k]) out[k] = e[k];
  return out;
}
// Règle du duel : 'notes' (notation humaine), 'price' (cote), 'jury' (jury IA /100), 'rarity' (rareté du CarDex)
const ruleOf = (r) => (['price', 'jury', 'rarity', 'bingo', 'wanted'].includes(r) ? r : 'notes');
const autoRule = (live) => live.rule !== 'notes'; // pas de notation par l'adversaire
const modeRule = (live) => !!live && (live.rule === 'bingo' || live.rule === 'wanted'); // Car Bingo / Wanted : un score par manche, pas par photo
const RARITY_MAX = 400; // points d'une Mythique (MODES.DAILY_POINTS)

function packShot(s) {
  const o = { s: s.spotId, h: r1(s.heading), t: r1(s.pitch), f: r1(s.fov), e: packEdit(editOf(s)) };
  if (s.pano) o.p = s.pano;
  if (s.seed != null) o.d = s.seed;
  if (s.car && s.car.label) o.c = s.car.label;
  if (shotValue(s)) o.v = Math.round(shotValue(s) / 1000); // cote en k€
  if (s.juryTotal != null) o.j = s.juryTotal; // note du jury IA /100
  if (s.rarPts != null) { o.r = s.rarPts; if (s.rarCode) o.k = s.rarCode; } // Rarity Battle : points de rareté
  if (s.addr) o.a = s.addr;
  if (s.ll) o.l = s.ll;
  return o;
}
function unpackShot(o, id, by) {
  const spot = RETIRED_SPOTS.find(s => s.id === o.s) || spotById(o.s);
  const shot = {
    id, by, spotId: spot.id, city: spot.name, place: spot.place,
    pano: o.p, seed: o.d, heading: o.h, pitch: o.t, fov: o.f,
    edit: { ...DEFAULT_EDIT, ...(o.e || {}) },
  };
  if (o.c) shot.car = { status: 'ok', label: String(o.c).slice(0, 70), value: clamp((Number(o.v) || 0) * 1000, 0, 100e6) };
  if (o.j != null) shot.juryTotal = clamp(Math.round(Number(o.j) || 0), 0, 100);
  if (o.r != null) shot.rarPts = clamp(Math.round(Number(o.r) || 0), 0, RARITY_MAX);
  if (typeof o.k === 'string' && P.CONFIG.rarity[o.k]) shot.rarCode = o.k;
  if (o.a) shot.addr = String(o.a).slice(0, 120);
  if (Array.isArray(o.l) && o.l.length === 2 && o.l.every(Number.isFinite)) shot.ll = o.l;
  shot.src = o.d != null
    ? demoSnapshot({ seed: o.d, heading: o.h, zoom: fovToZoom(o.f) })
    : staticUrl(shot);
  return shot;
}

// ---------------------------------------------------------------------
//  Partie solo : sauvegarde continue, pour reprendre au même endroit après F5
// ---------------------------------------------------------------------
const SOLO_KEY = 'superspot.solo';
const SOLO_TTL = 6 * 60 * 60 * 1000; // une partie abandonnée depuis plus de 6 h n'est pas reprise
const SOLO_SCREENS = { 'screen-game': 'game', 'screen-select': 'select', 'screen-edit': 'edit' };

function saveSolo() {
  if(window.PuzzleSpot?.active())return;
  if (state.live || state.resuming) return;
  const screen = SOLO_SCREENS[document.body.dataset.screen];
  if (!screen || !state.spot) return;
  let view;
  if (state.demo) view = { ...state.demoView };
  else if (state.pano && state.pano.getPano()) {
    const pov = state.pano.getPov();
    view = { p: state.pano.getPano(), h: r1(pov.heading), t: r1(pov.pitch), z: r1(state.pano.getZoom()) };
  }
  const o = state.origin || {};
  try {
    const json = JSON.stringify({
      demo: state.demo, screen, spotId: state.spot.id, noMove: !!state.noMove, start: state.start,
      origin: { s: (o.spot || state.spot).id, p: o.pano, h: o.heading, d: o.seed },
      view,
      shots: state.shots.map((x) => ({ id: x.id, ...packShot(x), car: x.car && x.car.status === 'ok' ? x.car : (state.bingo ? x.bingoEvidence : undefined) })),
      selected: state.selected, edits: state.edits, editIndex: state.editIndex,
      timed: state.timed ? { ms: state.timed.ms, left: Math.round(timedLeft() / 1000) * 1000, over: state.timed.over } : undefined,
      bingo: state.bingo || undefined,
      wanted: state.wanted || undefined,
      daily: state.daily || undefined,
    });
    if (json === saveSolo.last && Date.now() - saveSolo.at < 60000) return; // rien de neuf
    saveSolo.last = json;
    saveSolo.at = Date.now();
    localStorage.setItem(SOLO_KEY, json.slice(0, -1) + `,"t":${saveSolo.at}}`);
  } catch (e) { /* stockage plein ou bloqué */ }
}
function loadSolo() {
  try {
    const sv = JSON.parse(localStorage.getItem(SOLO_KEY) || 'null');
    if (sv && sv.spotId && !!sv.demo === state.demo && Date.now() - sv.t < SOLO_TTL && spotById(sv.spotId).id === sv.spotId) return sv;
  } catch (e) { /* illisible */ }
  return null;
}
function clearSolo() { try { localStorage.removeItem(SOLO_KEY); } catch (e) { /* rien */ } }

async function resumeSolo(sv) {
  refreshKeys();
  state.name = localStorage.getItem(NAME_STORAGE) || '';
  if (!state.demo && !state.key) return false;
  state.resuming = true;
  try {
    state.noMove = false;
    state.shots = (sv.shots || []).map((x) => {
      const shot = unpackShot(x, x.id, state.name);
      shot.edit = undefined;
      if (x.car) shot.car = x.car;
      return shot;
    });
    state.selected = (sv.selected || []).filter((id) => state.shots.some((x) => x.id === id));
    state.edits = sv.edits || {};
    state.start = sv.start || null;
    state.imgCache.clear();
    recognitionCache.clear();
    show('screen-game');
    setAiming(false);
    if (state.demo) initDemo();
    else {
      setLoading(true, 'Reprise de ta partie…');
      await loadMaps(state.key);
      initPano();
    }
    applyMoveMode();
    const spot = spotById(sv.spotId);
    setHudSpot(spot);
    const o = sv.origin || {};
    state.origin = { spot: spotById(o.s) || spot, pano: o.p, heading: o.h, seed: o.d };
    const v = sv.view;
    if (state.demo) {
      state.demoView = v && v.seed != null ? { ...v } : { heading: o.h || 0, zoom: 1, seed: o.d || 1 };
      drawDemo();
      updateFocal();
    } else if (v && v.p) {
      showPano(v.p, v.h);
      state.pano.setPov({ heading: v.h, pitch: v.t || 0 });
      state.pano.setZoom(v.z || 1);
    } else if (o.p) showPano(o.p, o.h || 0);
    else if (!await travelTo(spot)) return false;
    setLoading(false);
    renderFilm();
    renderStrip();
    state.bingo = sv.bingo && sv.bingo.grid ? sv.bingo : null;
    state.wanted = sv.wanted && sv.wanted.target ? sv.wanted : null;
    state.daily = sv.daily && sv.daily.day ? sv.daily : null;
    state.gameTimed = !!sv.timed && !huntMode();
    if (sv.timed) { startTimed(sv.timed.ms, sv.timed.left); if (sv.timed.over) state.timed.over = true; }
    if (huntMode() && typeof modeStarted === 'function') modeStarted(true);
    if (state.bingo && !state.bingo.won && sv.screen === 'game') state.shots.forEach(shot => { if (!shot.car) identifyCar(shot); });
    if (sv.screen === 'select' || sv.screen === 'edit') goToSelection();
    if (sv.screen === 'edit' && state.selected.length) {
      goToEdit();
      state.editIndex = clamp(sv.editIndex || 0, 0, state.selected.length - 1);
      renderEditTabs();
      refreshEditor();
    }
    toast('Partie reprise là où tu l\'avais laissée.', 2600);
    return true;
  } catch (e) {
    console.error('Reprise impossible', e);
    setLoading(false);
    return false;
  } finally {
    state.resuming = false;
  }
}

function loadPeerJs() {
  if (window.Peer) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PEERJS_URL;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Impossible de charger le module de duel (connexion internet ?).'));
    document.head.appendChild(s);
  });
}

const randomCode = () => Array.from({ length: 5 }, () => pick(CODE_CHARS)).join('');
const inviteLink = (code) => `${location.href.split('#')[0]}#salle=${code}`;

function duelError(msg) { $('#duel-error').textContent = msg || ''; }

// ---------- Salle d'attente ----------
function openDuelModal(code) {
  $('#home-error').textContent = '';
  code = code || state.pendingRoom || '';
  if (!checkIdentity((msg) => homeError(`${msg}${code ? ` Puis clique sur « Duel en direct » pour rejoindre la salle ${code}.` : ''}`))) {
    state.pendingRoom = code; // invitation gardée en mémoire
    return;
  }
  state.pendingRoom = '';
  leaveDuel();
  duelError('');
  $('#duel-setup').hidden = false;
  $('#duel-lobby').hidden = true;
  $('#btn-duel-retry').hidden = true;
  $('#btn-duel-cancel').textContent = 'Annuler';
  $('#duel-footer').classList.add('single');
  $('#room-code').value = code || '';
  const saved = loadSaved();
  $('#duel-back').hidden = !saved;
  if (saved) {
    $('#duel-back-info').textContent = `Salle ${saved.code} contre ${saved.oppName || 'ton adversaire'} · manche ${saved.round}/${ROUNDS}`;
  }
  openModal('#modal-duel');
  if (code) joinRoom(); // lien d'invitation : on rejoint la salle tout de suite
  else setTimeout(() => $(saved ? '#btn-room-back' : '#btn-room-create').focus(), 50);
}

function newLive(role, code, id) {
  state.live = {
    role, code, id: id || randomId(), oppId: null,
    transport: null,          // 'p2p' (connexion directe) ou 'relay' (relais ntfy.sh)
    peer: null, conn: null, es: null,
    lastStatus: 0, statusTimer: null,
    phase: 'lobby',
    opp: { name: '', shots: 0, phase: 'lobby', city: '', left: false },
    heard: false,             // l'adversaire a répondu (au moins un « hello »)
    back: false,              // je reviens dans une partie déjà commencée
    noMove: false, history: [], // history : photos et notes de chaque manche (pour le classement final)
    rule: 'notes',            // 'notes' : l'adversaire note les photos ; 'price' : les voitures les plus chères gagnent ; 'jury' : le jury IA note
    round: 1, scores: [],     // scores[i] = { a, b } : points reçus par l'hôte (a) et l'invité (b) à la manche i+1
    spotId: null, start: null,
    endsAt: 0, tick: null,
    mineDone: false, myShots: null, myPacked: null, myNotes: null, oppPhotos: null, oppNotes: null,
    pending: new Map(), ready: false, oppReady: false,
    finished: false,
  };
  return state.live;
}

// Remet à zéro ce qui concerne une manche
function resetRound(live, r) {
  clearDeliveries(live);
  clearTimeout(state.rating?.timer);
  Object.assign(live, { ready: false, oppReady: false, draft: null, sending: false, pausedAt: 0 });
  live.opp.votes = 0;
  live.round = r;
  live.mineDone = false;
  live.myShots = null;
  live.myPacked = null;
  live.myNotes = null;
  live.oppPhotos = null;
  live.oppNotes = null;
  live.mySc = 0;
  live.oppSc = 0;
  state.bingo = null;
  state.wanted = null;
  live.start = null;
  live.graceUsed = false;
  Object.assign(live.opp, { shots: 0, phase: 'game', city: '' });
  state.challenge = null;
  state.rating = null;
}

// ---------- Sauvegarde de la partie (pour revenir après avoir quitté) ----------
// Seul l’onglet qui jouait peut reprendre automatiquement, une seule fois
// par sauvegarde. Une ancienne partie reste accessible par reprise manuelle.
function autoDuel(live) {
  try {
    const key = 'superspot.autoDuel';
    if (live) sessionStorage.setItem(key, JSON.stringify([live.code, live.id]));
    else sessionStorage.removeItem(key);
  } catch (e) { /* stockage bloqué */ }
}

function takeAutoDuel(saved) {
  if (!saved) return false;
  try {
    const token = sessionStorage.getItem('superspot.autoDuel');
    autoDuel(null);
    return token === JSON.stringify([saved.code, saved.id]);
  } catch (e) { return false; }
}

function cancelDuel() {
  const live = state.live;
  autoDuel(null);
  if (live?.back) {
    const saved = loadSaved();
    if (saved?.code === live.code && saved.id === live.id) clearSaved();
    state.noMove = false;
  }
  leaveDuel();
  closeModal('#modal-duel');
}

function saveDuel() {
  const live = state.live;
  if (!live || live.phase === 'lobby' || live.back || live.restoring || live.launching) return;
  if (live.finished && !live.pending.size) { clearSaved(); return; }
  try {
    let view;
    if (!live.myPacked && !state.demo && state.pano?.getPano()) {
      const pov = state.pano.getPov();
      view = { p: state.pano.getPano(), h: pov.heading, t: pov.pitch, z: state.pano.getZoom() };
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ready: live.ready, oppReady: live.oppReady,
      // Ne jamais sérialiser les URL Street View (clé API).
      draft: !live.myPacked ? {
        view, phase: live.phase, selected: state.selected, edits: state.edits, editIndex: state.editIndex,
        shots: state.shots.map(x => ({ id: x.id, ...packShot(x), car: x.car?.status === 'ok' ? x.car : undefined })),
        bingo: state.bingo, wanted: state.wanted,
      } : live.phase === 'rating' && state.rating
        ? { notes: state.rating.notes, index: state.rating.index } : live.draft,
      code: live.code, role: live.role, id: live.id, oppId: live.oppId, oppName: live.opp.name,
      round: live.round, scores: live.scores, spotId: live.spotId, start: live.start, endsAt: live.endsAt + (live.pausedAt ? Date.now() - live.pausedAt : 0), graceUsed: live.graceUsed,
      noMove: live.noMove, history: live.history, rule: live.rule, dest: live.dest, used: live.used, usedPts: live.usedPts,
      myPacked: live.myPacked, myNotes: live.myNotes, oppPhotos: live.oppPhotos, oppNotes: live.oppNotes, mySc: live.mySc || 0, oppSc: live.oppSc || 0,
      t: Date.now(),
    }));
    autoDuel(live);
  } catch (e) { /* stockage plein ou bloqué */ }
}
function loadSaved() {
  try {
    const sv = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (sv && sv.code && Date.now() - sv.t < SAVE_TTL) return sv;
  } catch (e) { /* illisible */ }
  return null;
}
function clearSaved() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* rien */ } }

const helloMsg = (live) => ({ t: 'hello', name: state.name, pl: myPlate(), rid: live.id, ...(live.back ? { back: 1 } : {}) });

function showLobby() {
  const live = state.live;
  $('#duel-setup').hidden = true;
  $('#duel-lobby').hidden = false;
  $('#lobby-code').textContent = live.code;
  $('#lobby-link').value = inviteLink(live.code);
  $('#btn-duel-retry').hidden = false;
  $('#btn-duel-cancel').textContent = 'Quitter la salle';
  $('#duel-footer').classList.remove('single');
  renderLobbyConnection(live);
  const host = live.role === 'host';
  $('#lobby-dest-field').hidden = !host;
  $('#lobby-rule-field').hidden = !host;
  $('#btn-duel-go').hidden = !host;
  if (host && state.duelMode && !live.back) { // mode choisi avant de créer la salle
    const m = state.duelMode; state.duelMode = null;
    if (m === 'bingo' || m === 'wanted') $('#lobby-rule').value = m;
    if (m === 'world' && !state.demo) { $('#lobby-dest').value = 'world'; onLobbyDest(); }
  }
  updateDuelGo();
  window.renderLobbyInvite?.();
  if (live.back) {
    $('#lobby-dest-field').hidden = true;
    $('#lobby-rule-field').hidden = true;
    $('#btn-duel-go').hidden = true;
    $('#lobby-players').innerHTML = `<div class="player waiting"><span>Reconnexion à ${esc(live.opp.name || 'ton adversaire')}…</span></div>`;
    $('#lobby-status').textContent = `Retour dans la partie (manche ${live.round}/${ROUNDS})…`;
    return;
  }
  const me = `<div class="player duel-player ${host ? 'duel-host' : ''}"><span>${host ? '👑 ' : ''}${esc(state.name)} <small>(toi)</small></span></div>`;
  const opp = live.opp.name
    ? `<div class="player duel-player ${host ? '' : 'duel-host'}"><span>${host ? '' : '👑 '}${esc(live.opp.name)} <small>✓ connecté</small></span></div>`
    : `<div class="player waiting duel-player"><span>${host ? 'En attente d\'un adversaire…' : `Connexion à l'hôte de la salle ${esc(live.code)}…`}</span></div>`;
  $('#lobby-players').innerHTML = host ? me + opp : opp + me;
  $('#lobby-status').textContent = host
    ? (live.opp.name ? 'Tout le monde est là : lance la partie !' : 'Envoie le lien (ou le code) à ton adversaire et garde cette fenêtre ouverte : il apparaîtra ici dès qu\'il l\'ouvre.')
    : (live.opp.name ? `En attente que ${live.opp.name} lance la partie…` : 'Connexion à la salle…');
}

// ---------- Relais (secours quand la connexion directe est bloquée) ----------
function renderLobbyConnection(live) {
  const el = $('#lobby-connection');
  if (!el || state.live !== live) return;
  el.textContent = live.opp.name && !live.opp.left ? 'Adversaire connecté' : live.relayReady ? 'Serveur disponible · en attente' : 'Connexion au serveur en cours…';
  el.classList.toggle('connected', !!live.relayReady);
}
function openRelay(live) {
  return new Promise(resolve => {
    const connect = () => {
      if (state.live !== live) return resolve();
      if (live.es && live.es.readyState <= WebSocket.OPEN) return resolve();
      const url = new URL('wss://superspot-monuments-relay.onrender.com/cars-duel');
      for (const k of ['code','role','id']) url.searchParams.set(k,live[k]);
      const ws = new WebSocket(url); live.es = ws; live.relayReady = false;
      ws.onmessage = e => {
        if (state.live !== live || live.es !== ws) return;
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.type === 'relay-ready') { live.relayReady = true; renderLobbyConnection(live); resolve(); if (live.transport === 'relay') relayPost(helloMsg(live)); window.renderLobbyInvite?.(); return; }
        if (m.type === 'relay-peer') { if (live.transport === 'relay') relayPost(helloMsg(live)); return; }
        onRelayMessage(live,m);
      };
      ws.onclose = () => { if (state.live !== live || live.es !== ws) return; live.relayReady = false; renderLobbyConnection(live); window.renderLobbyInvite?.(); setTimeout(connect,2500); };
      ws.onerror = () => {};
    };
    connect(); setTimeout(resolve,5000);
  });
}
function relayPost(msg) {
  const live = state.live;
  if (live?.es?.readyState === WebSocket.OPEN && live.relayReady) {
    try { live.es.send(JSON.stringify({...msg,f:live.id})); } catch {}
  }
}

function onRelayMessage(live, m) {
  if (!m || typeof m !== 'object' || m.f === live.id) return;
  if (m.to && m.to !== live.id) return;
  if (m.t === 'full') { onDuelMessage(m); return; }
  if (m.t === 'hello') {
    if (live.oppId && m.f !== live.oppId) {
      if (live.role !== 'host') return;
      // Partie déjà lancée : la salle est pleine. Dans la salle d'attente, le nouveau venu
      // remplace l'ancien (souvent une tentative de connexion précédente restée bloquée).
      if (live.phase !== 'lobby') { relayPost({ t: 'full', to: m.f }); return; }
      dropOpponent(live);
    }
    live.oppId = m.f;
    if (live.transport !== 'relay') useTransport('relay');
    if ((live.role === 'host' || m.back || live.opp.left) && !m.re) relayPost({ t: 'hello', name: state.name, pl: myPlate(), to: m.f, re: 1 });
    onDuelMessage(m);
    return;
  }
  if (m.f !== live.oppId || live.transport !== 'relay') return;
  if (m.t === 'bye') onOpponentLeft();
  else onDuelMessage(m);
}

function useTransport(kind) {
  const live = state.live;
  live.transport = kind;
  if (kind === 'relay' && live.conn) {
    const c = live.conn;
    live.conn = null;
    try { c.close(); } catch (e) { /* déjà fermé */ }
  }
}

// ---------- Création / connexion à une salle ----------
async function createRoom() {
  leaveDuel();
  clearSaved();
  duelError('');
  const live = newLive('host', randomCode());
  showLobby();
  await openRelay(live);
  if (state.live !== live) return;
  hostListen(live);
}

function hostListen(live) {
  loadPeerJs().then(() => {
    if (state.live !== live) return;
    const peer = new Peer(PEER_PREFIX + live.code);
    live.peer = peer;
    peer.on('connection', (conn) => hostConn(live, conn));
    peer.on('error', () => {}); // pas grave : le relais prend le relais
  }).catch(() => {});
}

async function joinRoom() {
  duelError('');
  const code = $('#room-code').value.trim().toUpperCase();
  if (code.length !== 5) { duelError('Le code de la salle fait 5 caractères.'); return; }
  const saved = loadSaved();
  if (saved && saved.code === code) { rejoinDuel(); return; } // même salle : on reprend la partie
  leaveDuel();
  clearSaved();
  const live = newLive('guest', code);
  showLobby();
  await openRelay(live);
  if (state.live !== live) return;
  guestConnect(live);
  noAnswerTimeout(live, `Personne ne répond dans la salle « ${code} ». Vérifie le code, et que ton adversaire a toujours la fenêtre du duel ouverte, puis clique à nouveau sur « Rejoindre ».`);
}

// Revenir dans une partie quittée par erreur (onglet fermé, page rechargée, « Quitter »…)
async function rejoinDuel() {
  const sv = loadSaved();
  if (!sv) { duelError('Plus de partie en cours à reprendre.'); $('#duel-back').hidden = true; return; }
  leaveDuel();
  duelError('');
  const live = newLive(sv.role, sv.code, sv.id);
  Object.assign(live, {
    oppId: sv.oppId, round: sv.round || 1, scores: sv.scores || [], spotId: sv.spotId, start: sv.start,
    endsAt: sv.endsAt || 0, graceUsed: !!sv.graceUsed, noMove: !!sv.noMove, history: sv.history || [], rule: ruleOf(sv.rule), dest: sv.dest, used: sv.used, usedPts: sv.usedPts, myPacked: sv.myPacked, myNotes: sv.myNotes, oppPhotos: sv.oppPhotos, oppNotes: sv.oppNotes, mySc: +sv.mySc || 0, oppSc: +sv.oppSc || 0,
    back: true, draft: sv.draft, ready: !!sv.ready, oppReady: !!sv.oppReady,
  });
  live.opp.name = sv.oppName || '';
  state.noMove = live.noMove;
  openModal('#modal-duel');
  showLobby();
  await openRelay(live);
  if (state.live !== live) return;
  if (live.role === 'host') {
    hostListen(live);
    useTransport('relay');
    relayPost(helloMsg(live));
  } else {
    guestConnect(live);
  }
  live.rejoinTimer = setInterval(() => {
    if (state.live === live && live.back) relayPost(helloMsg(live));
  }, 4000);
  noAnswerTimeout(live, `${live.opp.name || 'Ton adversaire'} ne répond pas. Il a peut-être quitté le duel lui aussi : réessaie dans un instant avec « Revenir dans la partie ».`);
}

function noAnswerTimeout(live, msg) {
  setTimeout(() => {
    if (state.live !== live || (live.heard && !live.back)) return;
    leaveDuel();
    $('#duel-setup').hidden = false;
    $('#duel-lobby').hidden = true;
    duelError(msg);
  }, 20000);
}

function guestConnect(live) {
  // 1) on tente la connexion directe ; 2) si elle ne s'ouvre pas vite, on passe par le relais
  const fallback = () => {
    if (state.live !== live || live.transport) return;
    useTransport('relay');
    relayPost(helloMsg(live));
  };
  setTimeout(fallback, 6000);
  loadPeerJs().then(() => {
    if (state.live !== live) return;
    const peer = new Peer();
    live.peer = peer;
    peer.on('open', () => setupConn(live, peer.connect(PEER_PREFIX + live.code, { reliable: true })));
    peer.on('error', fallback);
  }).catch(fallback);
}

// Côté hôte : c'est le « hello » de l'invité qui valide une connexion directe.
function hostConn(live, conn) {
  conn.on('data', (m) => {
    if (state.live !== live) return;
    if (live.conn === conn) { if (live.transport === 'p2p') onDuelMessage(m); return; }
    if (!m || m.t !== 'hello') return;
    if (m.rid && m.rid === live.oppId && live.transport === 'relay' && !m.back) { conn.close(); return; } // il est passé par le relais
    if (live.oppId && m.rid !== live.oppId && live.phase !== 'lobby') { // partie lancée : salle pleine
      conn.send({ t: 'full' });
      setTimeout(() => conn.close(), 500);
      return;
    }
    if (live.oppId && m.rid !== live.oppId) dropOpponent(live);
    const old = live.conn;
    live.conn = conn;
    live.transport = 'p2p';
    live.oppId = m.rid || null;
    if (old) { try { old.close(); } catch (e) { /* déjà fermé */ } }
    conn.send(helloMsg(live));
    onDuelMessage(m);
  });
  conn.on('close', () => {
    if (state.live === live && live.conn === conn && live.transport === 'p2p') { live.conn = null; onOpponentLeft(); }
  });
  conn.on('error', () => {});
}

// Hôte, salle d'attente : on libère la place de l'adversaire précédent (il ne répond plus)
function dropOpponent(live) {
  if (live.transport === 'relay' && live.oppId) relayPost({ t: 'bye', to: live.oppId });
  if (live.conn) { const c = live.conn; live.conn = null; try { c.close(); } catch (e) { /* déjà fermé */ } }
  live.transport = null;
  live.oppId = null;
  live.opp.name = '';
}

// Côté invité
function setupConn(live, conn) {
  conn.on('open', () => {
    if (state.live !== live) return;
    if (live.transport) { conn.close(); return; } // le relais a déjà été choisi
    live.conn = conn;
    useTransport('p2p');
    conn.send(helloMsg(live));
  });
  conn.on('data', (m) => {
    if (state.live === live && live.conn === conn && live.transport === 'p2p') onDuelMessage(m);
  });
  conn.on('close', () => {
    if (state.live === live && live.conn === conn && live.transport === 'p2p') { live.conn = null; onOpponentLeft(); }
  });
  conn.on('error', () => {});
}

// Une seule livraison en cours par type et par manche. Les doublons sont acquittés sans rejouer l'action.
const reliableTypes = new Set(['start', 'done', 'notes', 'ready']);
function clearDeliveries(live) {
  live.pending.forEach(entry => clearTimeout(entry.timer));
  live.pending.clear();
}

function send(msg) {
  const live = state.live;
  if (!live || !reliableTypes.has(msg.t)) return transmit(msg);
  clearTimeout(live.pending.get(msg.t)?.timer);
  const entry = { attempts: 0 };
  live.pending.set(msg.t, entry);
  function attempt() {
    if (state.live !== live || live.round !== msg.r || live.pending.get(msg.t) !== entry) return;
    entry.attempts++;
    entry.timer = setTimeout(attempt, Math.min(15000, 2000 * entry.attempts));
    if (entry.attempts > 1) renderDelivery();
    if (entry.attempts > 3 && live.opp.left) return;
    if (entry.attempts === 3 && live.transport === 'p2p') {
      useTransport('relay');
      relayPost(helloMsg(live));
    }
    transmit(msg);
  }
  entry.retry = attempt;
  attempt();
}

function renderDelivery() {
  const live = state.live;
  if (!live) return;
  const anchor = live.phase === 'result' ? '#verdict-sub' : live.phase === 'rating' ? '#duel-sub' : '#wait-sub';
  const info = $('#duel-receipt') || el('p', 'muted small');
  info.id = 'duel-receipt';
  info.setAttribute('role', 'status');
  $(anchor).after(info);
  const parts = [];
  function receipt(kind, label) {
    const entry = live.pending.get(kind);
    parts.push(label + (!entry ? ' reçues ✓' : entry.attempts > 1 ? ' · nouvel envoi…' : ' · confirmation en attente…'));
  }
  if (live.myPacked) receipt('done', 'Photos');
  if (live.myNotes && !autoRule(live)) receipt('notes', 'Notes');
  if (!autoRule(live) && live.myPacked?.length && ['rating', 'rated'].includes(live.phase)) {
    const votes = Math.min(live.myPacked.length, live.oppNotes?.length ?? live.opp.votes ?? 0);
    parts.push(`${live.opp.name} · ${votes}/${live.myPacked.length} photos notées`);
  }
  if (live.phase === 'result' && !live.finished) {
    const btn = $('#btn-next-round');
    btn.disabled = live.ready;
    btn.textContent = live.ready ? 'Prêt ✓' : 'Prêt pour la manche suivante';
    parts.push(live.oppReady ? `${live.opp.name} est prêt ✓` : `En attente de ${live.opp.name}…`);
  }
  info.textContent = parts.join(' · ');
  info.hidden = !parts.length;
}

function transmit(msg) {
  const live = state.live;
  if (!live) return;
  if (live.transport === 'p2p') { if (live.conn?.open) { try { live.conn.send(msg); } catch (e) { console.warn('Connexion interrompue', e); } } }
  else if (live.transport === 'relay') relayPost(msg);
}

// Le relais limite le nombre de messages : on regroupe les mises à jour (une toutes les 3 s max)
function sendStatus() {
  const live = state.live;
  if (!live) return;
  renderDuelBar();
  clearTimeout(live.statusTimer);
  const gap = live.transport === 'relay' ? 3000 : 0;
  live.statusTimer = setTimeout(() => {
    if (state.live !== live) return;
    live.lastStatus = Date.now();
    send({ t: 'status', r: live.round, votes: state.rating?.notes.filter(Boolean).length || 0, shots: state.shots.length, phase: live.phase, city: state.spot ? state.spot.name : '' });
  }, Math.max(0, live.lastStatus + gap - Date.now()));
}

function setPhase(p) {
  if (!state.live) return;
  state.live.phase = p;
  sendStatus();
  saveDuel();
}

function onDuelMessage(m) {
  const live = state.live;
  if (!live || !m || typeof m !== 'object') return;
  if (m.r && m.r !== live.round && !['start', 'sync'].includes(m.t)) return;
  if (reliableTypes.has(m.t)) {
    if (live.back || (m.t === 'start' && live.role !== 'guest')) return;
    if (m.t === 'done' && !Array.isArray(m.photos)) return;
    if (m.t === 'notes' && (autoRule(live) || !Array.isArray(m.notes) || m.notes.length !== live.myPacked?.length)) return;
    send({ t: 'ack', kind: m.t, r: m.r });
    if ((m.t === 'done' && live.oppPhotos) || (m.t === 'notes' && live.oppNotes) || (m.t === 'ready' && live.oppReady)) return;
  }
  switch (m.t) {
    case 'ack':
      clearTimeout(live.pending.get(m.kind)?.timer);
      live.pending.delete(m.kind);
      renderDelivery();
      break;
    case 'ready':
      live.oppReady = true;
      renderDelivery();
      nextRound();
      break;
    case 'hello':
      live.opp.name = String(m.name || 'Adversaire').slice(0, 16);
      live.opp.plate = plateCode(m.pl) || 'FR';
      live.opp.left = false;
      if (live.pending.size) live.pending.forEach(entry => {
        if (entry.attempts > 3) { clearTimeout(entry.timer); entry.retry(); }
      });
      live.heard = true;
      if (m.rid && !live.oppId) live.oppId = m.rid;
      if (live.back) { if (m.back && live.start) sendSync(); break; }
      if (live.phase === 'lobby') showLobby();
      else {
        if (m.back) { toast(`${live.opp.name} est de retour !`, 3000); sendSync(); }
        renderDuelBar();
        if ($('#screen-wait').classList.contains('active')) renderWait();
      }
      break;
    case 'sync':
      if (live.back && m.r >= live.round) onSync(m);
      break;
    case 'full':
      duelError('Cette salle est déjà pleine.');
      $('#duel-setup').hidden = false;
      $('#duel-lobby').hidden = true;
      leaveDuel();
      break;
    case 'start': {
      const r = m.r || 1;
      if (live.role !== 'guest' || live.back) break;
      if (live.phase !== 'lobby' && r <= live.round && live.start) break; // manche déjà lancée
      resetRound(live, r);
      if (m.spot) live.spotId = m.spot;
      if (Array.isArray(m.scores)) live.scores = m.scores;
      live.noMove = !!m.nm;
      state.noMove = live.noMove;
      live.rule = ruleOf(m.rule);
      guestStart(m.start);
      if (live.rule === 'price' && r === 1) toast('💰 Règle du duel : les 3 voitures les plus chères gagnent.', 4000);
      if (live.rule === 'jury' && r === 1) toast('🤖 Règle du duel : le jury IA note chaque photo sur 100.', 4000);
      if (live.rule === 'bingo' && r === 1) toast('🎯 Règle du duel : Car Bingo, la même grille pour vous deux.', 4000);
      if (live.rule === 'wanted' && r === 1) toast('🔎 Règle du duel : Wanted, le plus rapide à photographier la cible gagne.', 4000);
      if (live.rule === 'rarity' && r === 1) toast('💎 Règle du duel : Rarity Battle, les voitures les plus rares gagnent.', 4000);
      break;
    }
    case 'status':
      live.opp.left = false;
      live.opp.votes = Math.max(live.opp.votes || 0, m.votes | 0);
      renderDelivery();
      Object.assign(live.opp, { shots: m.shots | 0, phase: m.phase, city: m.city || '' });
      renderDuelBar();
      if ($('#screen-wait').classList.contains('active')) renderWait();
      break;
    case 'done':
      if (m.r && m.r !== live.round) break;
      live.oppPhotos = Array.isArray(m.photos) ? m.photos.slice(0, KEEP) : [];
      live.oppSc = Math.max(0, Math.min(9999, Math.round(+m.sc || 0)));
      live.opp.phase = 'done';
      renderDuelBar();
      maybeStartRating();
      break;
    case 'notes':
      if ((m.r && m.r !== live.round) || live.phase === 'result' || autoRule(live)) break;
      live.oppNotes = Array.isArray(m.notes) ? m.notes.map((n) => clamp(n | 0, 1, 10)) : [];
      live.opp.phase = 'rated';
      renderDelivery();
      renderDuelBar();
      maybeVerdict();
      break;
  }
  saveDuel();
}

// ---------- Retour d'un joueur ----------
// Celui qui est resté envoie l'état de la manche à celui qui revient
function sendSync() {
  const live = state.live;
  send({
    t: 'sync', r: live.round, scores: live.scores, spot: live.spotId, start: live.start, rule: live.rule,
    left: live.start ? live.endsAt - duelNow(live) : null,
    photos: live.myPacked, notes: live.myNotes, sc: live.mySc, ready: live.ready,
    votes: (live.back ? live.draft : state.rating)?.notes?.filter(Boolean).length || 0,
    gotPhotos: !!live.oppPhotos, gotNotes: !!live.oppNotes,
    phase: live.phase, shots: state.shots.length, city: state.spot ? state.spot.name : '',
    nm: live.noMove ? 1 : 0, hist: live.history,
  });
}

// Celui qui revient se remet à l'endroit où en est la partie
async function onSync(m) {
  const live = state.live;
  clearInterval(live.rejoinTimer);
  live.back = false;
  const sameRound = m.r === live.round;
  live.heard = true;
  if (m.r !== live.round) resetRound(live, m.r);
  if (Array.isArray(m.scores)) live.scores = m.scores;
  if (m.rule) live.rule = ruleOf(m.rule);
  if (m.spot) live.spotId = m.spot;
  if (m.start) live.start = m.start;
  Object.assign(live.opp, { phase: m.phase || 'game', shots: m.shots | 0, city: m.city || '', left: false });
  live.noMove = !!m.nm;
  state.noMove = live.noMove;
  if (Array.isArray(m.hist) && m.hist.length > live.history.length) live.history = m.hist;
  live.oppReady = !!m.ready;
  live.opp.votes = m.votes | 0;
  if (live.ready) send({ t: 'ready', r: live.round });
  if (m.photos) {
    live.oppPhotos = m.photos.slice(0, KEEP);
    live.oppSc = Math.max(0, Math.min(9999, Math.round(+m.sc || 0)));
  }
  if (m.notes && !autoRule(live)) live.oppNotes = m.notes.map((n) => clamp(n | 0, 1, 10));
  // ce que l'adversaire n'a pas reçu de moi, je le renvoie
  if (live.myPacked && !m.gotPhotos) send({ t: 'done', r: live.round, photos: live.myPacked, sc: live.mySc || 0 });
  if (live.myNotes && !m.gotNotes && !autoRule(live)) send({ t: 'notes', r: live.round, notes: live.myNotes });
  closeModal('#modal-duel');
  toast(`De retour dans la partie contre ${live.opp.name} !`, 3000);

  if (live.myPacked) {
    live.mineDone = true;
    live.myShots = live.myPacked.map((p, i) => unpackShot(p, 'M' + i, state.name));
  }
  if (live.myNotes && live.oppNotes) { live.phase = 'rated'; maybeVerdict(); return; }
  if (live.myNotes) { setPhase('rated'); showWait('Notes envoyées !'); return; }
  if (live.mineDone) {
    setPhase('done');
    showWait();
    maybeStartRating();
    return;
  }
  if (!m.start) { setPhase('result'); showWait('En attente de la prochaine manche…'); return; }
  // manche en cours : on repart du même départ avec le temps qu'il reste
  live.restoring = true;
  if (!sameRound || !live.endsAt) live.endsAt = Date.now() + Math.max(0, m.left || 0);
  try {
    await beginSession({ start: m.start, oppName: live.opp.name });
  } catch (e) {
    if (state.live !== live) return;
    leaveDuel();
    show('screen-home');
    homeError('Reprise impossible. Réessaie depuis le menu Duel.');
    return;
  }
  if (state.live !== live) return;
  const draft = live.draft || {};
  if (draft.view?.p && !state.demo) {
    const v = draft.view;
    showPano(v.p, v.h);
    state.pano.setPov({ heading: v.h, pitch: v.t });
    state.pano.setZoom(v.z);
  }
  state.shots = (draft.shots || []).map(x => {
    const shot = unpackShot(x, x.id, state.name);
    delete shot.edit;
    if (x.car) shot.car = x.car;
    return shot;
  });
  state.selected = draft.selected || [];
  state.edits = draft.edits || {};
  state.bingo = draft.bingo || null;
  state.wanted = draft.wanted || null;
  live.draft = null;
  live.restoring = false;
  state.shots.forEach(shot => { if (!shot.car) identifyCar(shot); });
  renderFilm();
  renderStrip();
  startDuelClock(live.endsAt);
  if (live.phase !== 'game') return;
  if (draft.phase === 'select') goToSelection();
  if (draft.phase === 'edit' && state.selected.length) {
    goToEdit();
    state.editIndex = clamp(draft.editIndex || 0, 0, state.selected.length - 1);
    renderEditTabs();
    refreshEditor();
  }
}

function onOpponentLeft() {
  const live = state.live;
  live.opp.left = true;
  renderDuelBar();
  if (live.finished) return;
  if (live.back) return;
  if (live.phase === 'lobby') {
    live.opp.name = '';
    live.oppId = null;
    live.transport = null;
    if (live.role === 'host') showLobby();
    else { duelError('L\'hôte a fermé la salle.'); $('#duel-setup').hidden = false; $('#duel-lobby').hidden = true; leaveDuel(); }
    return;
  }
  if (live.transport === 'p2p') {
    useTransport('relay');
    relayPost(helloMsg(live));
  }
  toast(`${live.opp.name || 'Ton adversaire'} s'est déconnecté.`, 4000);
  if ($('#screen-wait').classList.contains('active')) renderWait();
}

function leaveDuel() {
  const live = state.live;
  if (!live) return;
  if (live.transport === 'relay') relayPost({ t: 'bye' });
  clearInterval(live.tick);
  clearTimeout(live.statusTimer);
  clearInterval(live.rejoinTimer);
  clearDeliveries(live);
  clearTimeout(state.rating?.timer);
  state.rating = null;
  $('#duel-receipt')?.remove();
  state.live = null;
  try { if (live.es) live.es.close(); } catch (e) { /* déjà fermé */ }
  try { if (live.conn) live.conn.close(); } catch (e) { /* déjà fermé */ }
  try { if (live.peer) live.peer.destroy(); } catch (e) { /* déjà fermé */ }
  state.challenge = null;
  renderDuelBar();
}

// ---------- Lancement ----------
async function hostStart() {
  const live = state.live;
  if (!live || !live.opp.name) return;
  const choice = $('#lobby-dest').value;
  if (choice === 'world') { toast('Choisis d\'abord un lieu Open World.', 3000); return; }
  closeModal('#modal-duel');
  live.noMove = false;
  state.noMove = live.noMove;
  live.rule = ruleOf($('#lobby-rule').value);
  const picked = choice === 'random' ? null : spotById(choice);
  // Open World : pas de repli sur une autre ville (la recherche Street View couvre déjà 20 km autour)
  const tries = !picked ? [...SPOTS].sort(() => Math.random() - 0.5) : picked.world ? [picked] : [picked, ...SPOTS];
  try {
    await beginSession({ spot: tries[0] });
    // Si aucune rue n'a été trouvée, on essaie d'autres villes
    for (let i = 1; !state.start && i < Math.min(4, tries.length); i++) await travelTo(tries[i]);
  } catch (e) {
    console.error(e);
    homeError(e.message || 'Impossible de démarrer.');
    leaveDuel();
    return;
  }
  if (!state.start) { homeError(picked && picked.world ? `Pas de Street View autour de ${picked.name} : choisis un autre lieu.` : 'Impossible de trouver une rue de départ. Réessaie.'); leaveDuel(); return; }
  live.spotId = state.start.s;
  live.start = state.start;
  live.dest = choice;
  live.used = [live.spotId];
  send({ t: 'start', r: live.round, spot: live.spotId, scores: live.scores, start: live.start, nm: live.noMove ? 1 : 0, rule: live.rule });
  startDuelClock();
}

// L'hôte lance la manche suivante, dans un autre lieu (demande de l'utilisateur : pas 3 fois la même carte)
//  - destination aléatoire : une nouvelle ville à chaque manche ;
//  - ville choisie : un autre quartier de la même ville (autre point de départ, plus loin) ;
//  - Open World : une autre rue à quelques centaines de mètres.
function readyForNextRound() {
  const live = state.live;
  if (!live || live.ready || live.phase !== 'result' || live.finished) return;
  live.ready = true;
  send({ t: 'ready', r: live.round });
  renderDelivery();
  saveDuel();
  nextRound();
}

async function nextRound() {
  const live = state.live;
  if (!live || live.role !== 'host' || live.phase !== 'result' || live.round >= ROUNDS) return;
  if (!live.ready || !live.oppReady || live.launching || live.back) return;
  live.launching = true;
  const prev = spotById(live.spotId);
  const used = new Set(live.used || [live.spotId]);
  const tries = prev.world || (live.dest && live.dest !== 'random') ? [prev] : [...SPOTS].filter((s) => !used.has(s.id)).sort(() => Math.random() - 0.5);
  try {
    await beginSession({ spot: tries[0] });
    for (let i = 1; !state.start && i < 4; i++) await travelTo(tries[Math.min(i, tries.length - 1)]);
  } catch (e) {
    console.error(e);
  }
  if (state.live !== live) return;
  live.launching = false;
  if (!state.start) {
    toast(`Pas de rue trouvée à ${tries[0].name}, réessaie.`, 3500);
    live.ready = false;
    showVerdict();
    return;
  }
  resetRound(live, live.round + 1);
  live.spotId = state.start.s;
  live.used = [...used, live.spotId];
  live.start = state.start;
  send({ t: 'start', r: live.round, spot: live.spotId, scores: live.scores, start: live.start, nm: live.noMove ? 1 : 0, rule: live.rule });
  startDuelClock();
}

async function guestStart(start) {
  const live = state.live;
  live.start = start;
  live.spotId = live.spotId || start.s;
  closeModal('#modal-duel');
  try {
    await beginSession({ start, oppName: state.live.opp.name });
  } catch (e) {
    console.error(e);
    homeError(e.message || 'Impossible de démarrer.');
    leaveDuel();
    return;
  }
  if (state.live === live) startDuelClock();
}

function startDuelClock(endsAt) {
  const live = state.live;
  if (!live) return;
  live.endsAt = endsAt || Date.now() + DUEL_MS;
  setPhase('game');
  if (modeRule(live) && typeof duelModeStart === 'function') duelModeStart(live, !!endsAt);
  if (Date.now() >= live.endsAt) { timeUp(); return; }
  clearInterval(live.tick);
  live.tick = setInterval(() => {
    if (state.live !== live) return;
    if (live.pausedAt && Date.now() - live.pausedAt > CLOCK_PAUSE_MAX) resumeDuelClock();
    renderDuelBar();
    if (!live.mineDone && duelNow(live) >= live.endsAt) timeUp();
  }, 250);
}

// Chrono en pause pendant l'aperçu du cliché qu'on vient de prendre (gardé ou supprimé : il repart).
// 20 s maximum par photo, pour qu'on ne puisse pas arrêter le temps indéfiniment.
const CLOCK_PAUSE_MAX = 20 * 1000;
const duelNow = (live) => live.pausedAt || Date.now();
function pauseDuelClock() {
  const live = state.live;
  if (!live || live.mineDone || live.graceUsed || live.pausedAt || live.phase !== 'game') return;
  live.pausedAt = Date.now();
  renderDuelBar();
}
function resumeDuelClock() {
  const live = state.live;
  if (!live || !live.pausedAt) return;
  live.endsAt += Date.now() - live.pausedAt;
  live.pausedAt = 0;
  saveDuel();
  renderDuelBar();
}

function renderDuelBar() {
  const bar = $('#duel-bar');
  const live = state.live;
  const visible = !!live && live.phase !== 'lobby' && live.phase !== 'result' && !live.finished && !live.back;
  bar.hidden = !visible;
  if (!visible) return;
  let clock = '✓';
  let low = false;
  if (!live.mineDone) {
    const left = Math.max(0, live.endsAt - duelNow(live));
    const s = Math.ceil(left / 1000);
    clock = `${live.pausedAt ? '⏸ ' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    low = s <= 30 || live.graceUsed;
  }
  const o = live.opp;
  const status = o.left ? 'déconnecté' : (PHASES[o.phase] || '');
  const chip = huntMode() && !live.mineDone && typeof modeChipHtml === 'function';
  if (chip) { bar.innerHTML = `<span class="clock${low ? ' low' : ''}">${clock}</span><span class="opp">M${live.round}/${ROUNDS} · <b>${esc(o.name)}</b> · 📷 ${o.shots}</span>${modeChipHtml()}`; return; }
  bar.innerHTML = `<span class="clock${low ? ' low' : ''}">${clock}</span>
    <span class="opp">${live.rule === 'price' ? '💰 ' : live.rule === 'jury' ? '🤖 ' : live.rule === 'rarity' ? '💎 ' : ''}Manche ${live.round}/${ROUNDS} · <b>${esc(o.name)}</b> · 📷 ${o.shots}/${MAX_SHOTS}${o.city ? ` · ${esc(o.city)}` : ''} · ${status}</span>`;
}

// ---------- Fin du chrono / envoi des photos ----------
const GRACE_MS = 60 * 1000; // quand le chrono tombe : 1 minute de plus pour choisir et retoucher

function timeUp() {
  const live = state.live;
  if (!live || live.mineDone || live.sending) return;
  if (!live.graceUsed && state.shots.length) {
    live.graceUsed = true;
    live.endsAt = Date.now() + GRACE_MS;
    saveDuel();
    toast('⏱ Fin des prises de vue ! Tu as 1 minute pour choisir et retoucher tes photos.', 5000);
    if ($('#screen-game').classList.contains('active')) goToSelection();
    return;
  }
  toast('⏱ Temps écoulé ! Tes photos sont envoyées.', 3000);
  forceFinish();
}

// Termine la séance tout de suite : complète la sélection avec les premières photos si besoin
function forceFinish() {
  const live = state.live;
  if (!live || live.mineDone) return;
  closeModal('#modal-travel');
  setAiming(false);
  const keep = Math.min(KEEP, state.shots.length);
  state.selected = state.selected.filter((id) => state.shots.some((s) => s.id === id)).slice(0, keep);
  for (const s of state.shots) {
    if (state.selected.length >= keep) break;
    if (!state.selected.includes(s.id)) state.selected.push(s.id);
  }
  state.selected.forEach((id) => { if (!state.edits[id]) state.edits[id] = { ...DEFAULT_EDIT }; });
  finishEditing();
}

// Voiture identifiée seulement par la reconnaissance simplifiée (Gemini saturé pendant la séance) : on redemande à Gemini
function retryWithGemini(shot) {
  const c = shot.car;
  if (!c || !(c.src === 'vision' || c.status === 'error') || geminiState === 'off' || !(state.geminiKey || state.key)) return null;
  const prev = c;
  shot.car = { status: 'pending' };
  refreshCarTags(shot);
  const retry = shotJpeg(shot, 1024).then((img) => identifyWithGemini(img, [...GEMINI_FAST_MODELS, ...GEMINI_MODELS], 30000))
    .then((r) => { shot.car = r ? { status: 'ok', ...r, src: 'gemini' } : prev; }, () => { shot.car = prev; })
    .then(() => { refreshCarTags(shot); if (shot.kept) registerKept(shot); });
  identificationTasks.set(shot, retry);
  return retry;
}

async function submitMine(shots) {
  const live = state.live;
  if (!live || live.mineDone || live.sending) return;
  live.sending = true;
  saveDuel();
  // Gemini n'avait pas répondu pour certaines photos gardées (quota par minute) : nouvel essai avant l'envoi
  const again = shots.map(retryWithGemini).filter(Boolean);
  if (again.length) {
    showWait('Identification des voitures…');
    $('#wait-sub').textContent = 'Gemini termine l\'identification de tes voitures.';
    await Promise.race([Promise.allSettled(again), new Promise((r) => setTimeout(r, 45000))]);
    if (state.live !== live) return;
  }
  progressAfterGame(shots, `${live.code}:${live.round}`);
  if ((live.rule === 'price' || live.rule === 'rarity') && shots.some((s) => s.car && s.car.status === 'pending')) {
    // règles « voitures les plus chères » et « Rarity Battle » : on attend l'identification de chaque voiture (25 s au plus)
    showWait(live.rule === 'price' ? 'Estimation de la cote…' : 'Identification des voitures…');
    $('#wait-sub').textContent = 'Gemini termine l\'identification de tes voitures.';
    const t0 = Date.now();
    while (shots.some((s) => s.car && s.car.status === 'pending') && Date.now() - t0 < 25000) await new Promise((r) => setTimeout(r, 400));
    if (state.live !== live) return;
  }
  if (live.rule === 'rarity') {
    // Rarity Battle : points selon la rareté du CarDex (identique pour les deux joueurs), un même modèle ne compte qu'une fois
    const sc = window.MODES ? MODES.dailyScore(shots.map((s) => s.car), '') : { rows: [] };
    shots.forEach((s, i) => { const r = sc.rows[i] || {}; s.rarPts = r.pts || 0; s.rarCode = r.rarity || ''; });
  }
  if (live.rule === 'jury') {
    // règle « jury IA » : chacun fait noter ses 3 photos par Gemini avant de les envoyer (même modèle, même barème)
    showWait('Le jury IA délibère…');
    $('#wait-sub').textContent = 'Gemini note tes photos sur 100.';
    const t0 = Date.now();
    while (shots.some((s) => s.car && s.car.status === 'pending') && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 400));
    let failed = 0;
    for (const s of shots) {
      if (state.live !== live) return;
      if (!juryAvailable()) { s.juryTotal = 0; failed++; continue; }
      try {
        const canvas = await photoCanvas(s);
        const r = await Promise.race([juryScore(s, canvas), new Promise((_, no) => setTimeout(() => no(new Error('délai dépassé')), 45000))]);
        s.juryTotal = r.total;
        progressOnJury(s, r);
      } catch (e) { console.warn('Jury IA indisponible pour une photo', e); s.juryTotal = 0; failed++; }
    }
    if (failed) toast(`Le jury IA n'a pas pu noter ${failed} photo${failed > 1 ? 's' : ''} : 0 point${failed > 1 ? 's' : ''} pour ${failed > 1 ? 'elles' : 'elle'}.`, 5000);
    if (state.live !== live) return;
  }
  live.mineDone = true;
  live.myShots = shots;
  live.myPacked = shots.map(packShot);
  live.mySc = modeRule(live) && typeof duelModeScore === 'function' ? duelModeScore() : 0;
  send({ t: 'done', r: live.round, photos: live.myPacked, sc: live.mySc });
  setPhase('done');
  showWait();
  maybeStartRating();
}

function showWait(title) {
  show('screen-wait');
  renderDelivery();
  renderWait(title);
}

function renderWait(title) {
  const live = state.live;
  if (!live) return;
  const o = live.opp;
  if (title) $('#wait-title').textContent = title;
  else $('#wait-title').textContent = live.phase === 'rated' ? 'Notes envoyées !' : 'Photos envoyées !';
  $('#wait-sub').textContent = o.left
    ? `${o.name || 'Ton adversaire'} s'est déconnecté. Tu peux quitter le duel.`
    : live.phase === 'rated'
      ? `En attente des notes de ${o.name}…`
      : `En attente de ${o.name} (${PHASES[o.phase] || '…'}, ${o.shots} photo${o.shots > 1 ? 's' : ''})…`;
}

// ---------- Notation ----------
function maybeStartRating() {
  const live = state.live;
  if (!live || !live.mineDone || !live.oppPhotos || state.challenge) return;
  if (autoRule(live)) {
    // pas de notation : chacun lit la cote (ou la note du jury IA) des 3 photos de l'autre, le verdict est immédiat
    if (modeRule(live)) {
      live.oppNotes = [Math.max(0, Math.round(+live.mySc || 0))];
      live.myNotes = [Math.max(0, Math.round(+live.oppSc || 0))];
      buildChallenge(live);
      maybeVerdict();
      return;
    }
    const vals = (arr) => (arr || []).map((p) => (live.rule === 'jury' ? clamp(Math.round(Number(p.j) || 0), 0, 100) : live.rule === 'rarity' ? clamp(Math.round(Number(p.r) || 0), 0, RARITY_MAX) : clamp((Number(p.v) || 0) * 1000, 0, 100e6)));
    live.oppNotes = vals(live.myPacked);  // « points reçus » par moi = cote de mes voitures
    live.myNotes = vals(live.oppPhotos);  // « points donnés » à l'adversaire = cote des siennes
    buildChallenge(live);
    maybeVerdict();
    return;
  }
  buildChallenge(live);
  setPhase('rating');
  startRating(live.role === 'host' ? 'A' : 'B');
}

function buildChallenge(live) {
  const me = { name: state.name, shots: live.myShots || [] };
  const opp = { name: live.opp.name, shots: live.oppPhotos.map((p, i) => unpackShot(p, 'O' + i, live.opp.name)) };
  state.challenge = live.role === 'host'
    ? { a: me, b: opp, rA: null, rB: null }
    : { a: opp, b: me, rA: null, rB: null };
}

// who = 'A' : l'hôte note les photos de B. who = 'B' : l'invité note celles de A.
// Une photo à la fois, en grand, avec flèches (ou ← →) pour passer de l'une à l'autre.
async function startRating(who) {
  const ch = state.challenge;
  const target = who === 'B' ? ch.a : ch.b;
  const draft = state.live?.draft;
  const notes = target.shots.map((_, i) => clamp(draft?.notes?.[i] | 0, 0, 10));
  const rating = { who, notes, index: clamp(draft?.index || 0, 0, Math.max(0, notes.length - 1)), target, canvases: [] };
  state.rating = rating;
  $('#duel-grid').replaceChildren();
  show('screen-duel');
  const round = state.live ? state.live.round : 1;
  $('#duel-title').textContent = `Manche ${round}/${ROUNDS} · Les photos de ${target.name}`;
  $('#duel-sub').innerHTML = target.shots.length
    ? `Voici les photos prises par <b>ton adversaire, ${esc(target.name)}</b>. Donne une note sur 10 à chacune. Pendant ce temps, ${esc(target.name)} note les tiennes.`
    : `${esc(target.name)} n'a pris aucune photo… Valide pour voir le résultat.`;
  renderDelivery();
  $('#btn-duel-validate').disabled = true;
  rating.canvases = await Promise.all(target.shots.map((shot) => photoCanvas(shot)));
  if (state.rating !== rating || state.live?.phase !== 'rating') return;
  $('#btn-duel-validate').disabled = notes.some(x => !x);
  renderRating();
}

function renderRating() {
  const r = state.rating;
  saveDuel();
  const grid = $('#duel-grid');
  grid.innerHTML = '';
  const n = r.target.shots.length;
  if (!n) return;
  const i = r.index;
  const shot = r.target.shots[i];
  const view = el('div', 'rate-view');
  // vignettes : on voit d'un coup d'œil combien il y a de photos et lesquelles sont notées
  const dots = el('div', 'rate-dots');
  r.target.shots.forEach((_, k) => {
    const d = el('button', 'rate-dot' + (k === i ? ' on' : '') + (r.notes[k] ? ' done' : ''),
      `Photo ${k + 1}${r.notes[k] ? ` · ${r.notes[k]}/10` : ''}`);
    d.addEventListener('click', () => { clearTimeout(r.timer); r.index = k; renderRating(); });
    dots.appendChild(d);
  });
  view.appendChild(dots);

  const stage = el('div', 'rate-stage');
  const prev = el('button', 'btn round rate-nav', '‹');
  const next = el('button', 'btn round rate-nav', '›');
  prev.title = 'Photo précédente (←)';
  next.title = 'Photo suivante (→)';
  prev.disabled = i === 0;
  next.disabled = i === n - 1;
  prev.addEventListener('click', () => moveRating(-1));
  next.addEventListener('click', () => moveRating(1));
  const card = el('div', 'result-card rate-card');
  card.appendChild(r.canvases[i]);
  card.appendChild(carTag(shot, false));
  const body = el('div', 'body', `<div class="title-row"><b>Photo ${i + 1} sur ${n}</b><span class="muted">${esc(r.target.name)} · ${esc(shot.city)}</span></div>${locHtml(shot)}`);
  const row = el('div', 'rate-row');
  for (let v = 1; v <= 10; v++) {
    const b = el('button', 'rate' + (v <= r.notes[i] ? ' on' : ''), String(v));
    b.addEventListener('click', () => {
      clearTimeout(r.timer);
      r.notes[i] = v;
      sendStatus();
      $('#btn-duel-validate').disabled = r.notes.some((x) => !x);
      // photo suivante non notée, s'il en reste
      const todo = r.notes.findIndex((x, k) => !x && k !== i);
      if (todo >= 0) r.timer = setTimeout(() => {
        if (state.rating !== r || state.live?.phase !== 'rating') return;
        r.index = todo;
        renderRating();
      }, 350);
      renderRating();
    });
    row.appendChild(b);
  }
  body.appendChild(row);
  const left = r.notes.filter((x) => !x).length;
  body.appendChild(el('p', 'muted small rate-hint', left
    ? `Encore ${left} photo${left > 1 ? 's' : ''} à noter. Utilise les flèches ‹ › (ou ← →) pour passer d'une photo à l'autre.`
    : 'Toutes les photos sont notées : clique sur « Valider mes notes ».'));
  card.appendChild(body);
  stage.append(prev, card, next);
  view.appendChild(stage);
  grid.appendChild(view);
}

function moveRating(d) {
  const r = state.rating;
  if (!r || !$('#screen-duel').classList.contains('active')) return;
  clearTimeout(r.timer);
  if (!r.canvases.length) return;
  const k = clamp(r.index + d, 0, r.target.shots.length - 1);
  if (k !== r.index) { r.index = k; renderRating(); }
}

function validateRating() {
  const ch = state.challenge;
  const live = state.live;
  if (!ch || !live || live.phase !== 'rating' || state.rating.notes.some(x => !x)) return;
  clearTimeout(state.rating.timer);
  const { who, notes } = state.rating;
  if (who === 'A') ch.rA = notes; else ch.rB = notes;
  live.myNotes = notes;
  send({ t: 'notes', r: live.round, notes });
  setPhase('rated');
  showWait('Notes envoyées !');
  maybeVerdict();
}

function maybeVerdict() {
  const live = state.live;
  if (!live || live.phase === 'result' || !live.oppNotes) return;
  if (!state.challenge && live.mineDone && live.oppPhotos) buildChallenge(live); // retour d'un joueur
  const ch = state.challenge;
  if (!ch) return;
  if (live.role === 'host') { ch.rB = live.oppNotes; if (live.myNotes) ch.rA = live.myNotes; }
  else { ch.rA = live.oppNotes; if (live.myNotes) ch.rB = live.myNotes; }
  if (ch.rA && ch.rB) {
    const sum = (arr) => (arr || []).reduce((a, b) => a + b, 0);
    live.scores[live.round - 1] = { a: sum(ch.rB), b: sum(ch.rA) };
    const hostPhotos = live.role === 'host' ? live.myPacked : live.oppPhotos;
    const guestPhotos = live.role === 'host' ? live.oppPhotos : live.myPacked;
    live.history = live.history.filter((h) => h.r !== live.round);
    live.history.push({ r: live.round, a: hostPhotos || [], b: guestPhotos || [], ra: ch.rB, rb: ch.rA });
    clearInterval(live.tick);
    if (live.round >= ROUNDS) live.finished = true;
    setPhase('result');
    renderDuelBar();
    showVerdict();
  }
}

// Classement final : toutes les photos de chaque joueur sur les 3 manches, de la mieux notée à la moins bien notée
async function renderRanking(ch) {
  const live = state.live;
  const box = $('#verdict-ranking');
  box.innerHTML = '';
  if (!live || !live.history.length) { box.hidden = true; return; }
  box.hidden = false;
  const isPrice = live.rule === 'price';
  const isJury = live.rule === 'jury';
  const isRar = live.rule === 'rarity';
  const isMode = modeRule(live);
  box.appendChild(el('h2', 'ranking-title', isMode ? '📸 Vos photos du duel' : isPrice ? '💰 Les voitures les plus chères' : isJury ? '🤖 Les meilleures notes du jury IA' : isRar ? '💎 Les voitures les plus rares' : '🏆 Classement des meilleures photos'));
  const cols = el('div', 'ranking-cols');
  box.appendChild(cols);
  const medals = ['🥇', '🥈', '🥉'];
  for (const side of ['a', 'b']) {
    const name = ch[side].name;
    const isMe = (live.role === 'host') === (side === 'a');
    const all = [];
    for (const h of [...live.history].sort((x, y) => x.r - y.r)) {
      const notes = h['r' + side] || [];
      (h[side] || []).forEach((p, i) => all.push({ p, note: notes[i] || 0, r: h.r, i }));
    }
    all.sort((x, y) => y.note - x.note || x.r - y.r);
    const col = el('div', 'ranking-col');
    col.appendChild(el('div', 'verdict-head', `<span class="verdict-name">${plateHtml(name)}</span><span class="muted small">${isMe ? 'tes photos' : 'ses photos'} · ${all.length} au total</span>`));
    if (!all.length) col.appendChild(el('p', 'muted', 'Aucune photo.'));
    for (const [k, it] of all.slice(0, 5).entries()) {
      const shot = unpackShot(it.p, `R${side}${it.r}-${it.i}`, name);
      const card = el('div', 'result-card ranking-card');
      const canvas = await photoCanvas(shot);
      card.appendChild(canvas);
      const body = el('div', 'body', `<div class="title-row"><b>${isMode ? '' : medals[k] || `#${k + 1}`} ${esc(shot.city)} · manche ${it.r}</b><span class="pts">${isMode ? '' : isPrice ? `💰 ${fmtEuro(it.note)}` : isRar ? `💎 ${it.note || 0} pts` : `${it.note || '–'}<small>/${isJury ? 100 : 10}</small>`}</span></div>${(isPrice || isRar) && shot.car && shot.car.label ? `<div class="muted small">🚘 ${shot.car.src === 'vision' ? '≈ ' : ''}${esc(shot.car.label)}</div>` : ''}${locHtml(shot)}`);
      const dl = el('button', 'btn small', 'Télécharger');
      const fname = `superspot-top-${name}-${k + 1}.png`;
      dl.addEventListener('click', () => downloadCanvas(canvas, fname));
      body.appendChild(dl);
      const uhd = ultraButton(shot, fname);
      if (uhd) { uhd.style.marginLeft = '8px'; body.appendChild(uhd); }
      card.appendChild(body);
      col.appendChild(card);
    }
    if (state.challenge !== ch) return;
    cols.appendChild(col);
  }
}

// pseudo affiché sur une plaque d'immatriculation, comme sur l'accueil
function plateHtml(name) {
  const live = state.live;
  const cc = name === state.name ? myPlate() : live && live.opp && name === live.opp.name ? live.opp.plate : 'FR';
  const d = plateDeco(cc, name);
  return `<span class="${d.cls} plate-name">${d.left}${d.seal}<b>${esc(name)}</b>${d.right}${d.extra}</span>`;
}
// Choix de la plaque dans les Réglages : une par pays des destinations
function renderPlatePicker() {
  const box = $('#plate-pick');
  if (!box) return;
  const cur = myPlate();
  const txt = ($('#player-name').value.trim() || 'SUPERSPOT').slice(0, 9);
  const name = (cc) => PLATES[cc].label || spotCountry(cc);
  box.innerHTML = Object.keys(PLATES).sort((a, b) => (a === 'FR' ? -1 : b === 'FR' ? 1 : name(a).localeCompare(name(b), LANG)))
    .map((cc) => { const d = plateDeco(cc, txt); return `<button type="button" class="pp-opt${cc === cur ? ' on' : ''}" data-cc="${cc}" role="radio" aria-checked="${cc === cur}"><span class="${d.cls} plate-name">${d.left}${d.seal}<b>${esc(txt)}</b>${d.right}${d.extra}</span><small>${esc(name(cc))}</small></button>`; }).join('');
}
function choosePlate(cc) {
  if (!plateCode(cc)) return;
  try { localStorage.setItem(PLATE_STORAGE, cc); } catch (e) { /* rien */ }
  applyPlate($('.top-plate .plate'), cc);
  if (window.fitPlateName) fitPlateName();
  renderPlatePicker();
}

async function showVerdict() {
  const ch = state.challenge;
  const sum = (arr) => (arr || []).reduce((a, b) => a + b, 0);
  const totalA = sum(ch.rB); // notes reçues par A
  const totalB = sum(ch.rA); // notes reçues par B
  const live = state.live;
  const isPrice = !!live && live.rule === 'price';
  const isJury = !!live && live.rule === 'jury';
  const isRar = !!live && live.rule === 'rarity';
  const isMode = modeRule(live);
  const max = KEEP * (isJury ? 100 : 10);
  const pts = (n) => (isPrice ? fmtEuro(n) : String(n));
  const round = live ? live.round : 1;
  const scores = live ? live.scores.filter(Boolean) : [];
  const cumA = scores.reduce((t, x) => t + x.a, 0);
  const cumB = scores.reduce((t, x) => t + x.b, 0);
  const last = round >= ROUNDS;
  show('screen-verdict');
  const winner = (x, y) => (x === y ? null : x > y ? ch.a.name : ch.b.name);
  if (last) {
    const w = winner(cumA, cumB);
    if (live) progressAfterDuel(live.code, live.role === 'host' ? cumA > cumB : cumB > cumA, live.opp.name);
    $('#verdict-title').textContent = w ? `${w} remporte le duel !` : 'Égalité parfaite !';
  } else {
    const w = winner(totalA, totalB);
    $('#verdict-title').textContent = `Manche ${round}/${ROUNDS} : ${w ? `${w} gagne la manche` : 'égalité'}`;
  }
  const detail = scores.map((x, i) => `M${i + 1} ${pts(x.a)}-${pts(x.b)}`).join(' · ');
  const next = last ? ` Manche ${round} · ${winner(totalA, totalB) ? winner(totalA, totalB) + ' gagne la manche' : 'égalité'}.` : ' La prochaine manche démarre quand vous êtes tous les deux prêts.';
  $('#verdict-sub').textContent = isPrice
    ? `Valeur des garages après ${round} manche${round > 1 ? 's' : ''} : ${ch.a.name} ${fmtEuro(cumA)}  —  ${ch.b.name} ${fmtEuro(cumB)}  (${detail}). Cotes estimées par Gemini.${next}`
    : isMode ? `${live.rule === 'bingo' ? 'Car Bingo' : 'Wanted'} après ${round} manche${round > 1 ? 's' : ''} : ${ch.a.name} ${cumA} pts  —  ${ch.b.name} ${cumB} pts  (${detail}). ${live.rule === 'bingo' ? '10 points par case cochée, 30 par ligne.' : 'Cible trouvée = 100 points + 1 point par seconde restante.'}${next}`
    : isRar ? `Points de rareté après ${round} manche${round > 1 ? 's' : ''} : ${ch.a.name} ${cumA} pts  —  ${ch.b.name} ${cumB} pts  (${detail}). Commune 10, Courante 20, Peu commune 35, Rare 60, Épique 100, Légendaire 200, Mythique 400 ; un même modèle ne compte qu'une fois par manche.${next}`
    : `${isJury ? 'Notes du jury IA après' : 'Total après'} ${round} manche${round > 1 ? 's' : ''} : ${ch.a.name} ${cumA}/${max * round}  —  ${ch.b.name} ${cumB}/${max * round}  (${detail}).${next}`;
  $('#btn-next-round').hidden = last || !live;
  renderDelivery();
  if (live?.ready && live.oppReady) nextRound();
  $('#btn-verdict-new').textContent = last || !live ? 'Retour à l\'accueil' : 'Quitter le duel';
  $('#verdict-ranking').hidden = true;

  const cols = $('#verdict-cols');
  cols.innerHTML = '';
  const players = [
    { p: ch.a, notes: ch.rB, total: totalA, win: last ? cumA > cumB : totalA > totalB },
    { p: ch.b, notes: ch.rA, total: totalB, win: last ? cumB > cumA : totalB > totalA },
  ];
  for (const { p, notes, total, win } of players) {
    const col = el('div', 'verdict-col' + (win ? ' winner' : ''));
    if (win) col.appendChild(el('span', 'win-sticker', last ? 'Champion' : 'Vainqueur'));
    col.appendChild(el('div', 'verdict-head',
      `<span class="verdict-name">${win ? '<i class="win-cup">🏆</i>' : ''}${plateHtml(p.name)}</span><span class="score-big">${isPrice ? fmtEuro(total) : isRar || isMode ? `${total}<small> pts</small>` : `${total}<small>/${max}</small>`}</span>`));
    const isMe = !!live && ((live.role === 'host') === (p === ch.a));
    col.appendChild(el('div', 'muted small', isPrice
      ? `${isMe ? 'Tes voitures' : `Voitures de ${esc(p.name)}`} · cote estimée · manche ${round}/${ROUNDS}`
      : isJury ? `${isMe ? 'Tes photos' : `Photos de ${esc(p.name)}`}, notées par le jury IA · manche ${round}/${ROUNDS}`
      : isRar ? `${isMe ? 'Tes voitures' : `Voitures de ${esc(p.name)}`} · rareté du CarDex · manche ${round}/${ROUNDS}`
      : isMode ? `${isMe ? 'Tes photos' : `Photos de ${esc(p.name)}`} · ${live.rule === 'bingo' ? 'score de la grille' : total ? 'cible trouvée' : 'cible manquée'} · manche ${round}/${ROUNDS}`
      : `${isMe ? 'Tes photos' : `Photos de ${esc(p.name)}`}, notées par ${isMe ? esc(live.opp.name) : 'toi'} · manche ${round}/${ROUNDS}`));
    if (!p.shots.length) col.appendChild(el('p', 'muted', 'Aucune photo.'));
    for (const [i, shot] of p.shots.entries()) {
      const card = el('div', 'result-card');
      const canvas = await photoCanvas(shot);
      card.appendChild(canvas);
      const note = notes && notes[i] ? notes[i] : '–';
      const rc = shot.rarCode && P.CONFIG.rarity[shot.rarCode];
      const ptsHtml = isMode ? '' : isPrice ? `💰 ${fmtEuro(notes && notes[i])}` : isRar ? `💎 ${notes && notes[i] ? notes[i] : 0} pts` : isJury ? `🤖 ${notes && notes[i] != null ? notes[i] : '–'}<small>/100</small>` : `${note}<small>/10</small>`;
      const label = (isPrice || isRar) && shot.car && shot.car.label ? `<div class="muted small">🚘 ${shot.car.src === 'vision' ? '≈ ' : ''}${esc(shot.car.label)}${isRar && rc ? ` · <b style="color:${rc.color}">${esc(rc.name)}</b>` : ''}</div>` : isRar ? '<div class="muted small">Voiture non reconnue</div>' : '';
      const body = el('div', 'body', `<div class="title-row"><b>${esc(shot.city)}</b><span class="pts">${ptsHtml}</span></div>${label}${locHtml(shot)}`);
      const dl = el('button', 'btn small', 'Télécharger');
      dl.addEventListener('click', () => downloadCanvas(canvas, `superspot-duel-${p.name}-${i + 1}.png`));
      body.appendChild(dl);
      const uhd = ultraButton(shot, `superspot-duel-${p.name}-${i + 1}.png`);
      if (uhd) { uhd.style.marginLeft = '8px'; body.appendChild(uhd); }
      card.appendChild(body);
      col.appendChild(card);
    }
    if (state.challenge !== ch) return;
    cols.appendChild(col);
  }
  if (last) await renderRanking(ch);
}

async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    const t = document.createElement('textarea');
    t.value = text;
    document.body.appendChild(t);
    t.select();
    document.execCommand('copy');
    t.remove();
  }
  if (btn) {
    const label = btn.textContent;
    btn.textContent = 'Copié !';
    setTimeout(() => { btn.textContent = label; }, 1500);
  }
}

// ---------------------------------------------------------------------
//  Mode démo (sans clé API) : une rue simulée dessinée au canvas
// ---------------------------------------------------------------------
function initDemo() {
  $('#pano').hidden = true;
  const c = $('#demo-scene');
  c.hidden = false;
  if (initDemo.done) return;
  initDemo.done = true;
  let drag = null;
  c.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, h: state.demoView.heading }; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', (e) => {
    if (!drag) return;
    state.demoView.heading = (drag.h - (e.clientX - drag.x) * 0.25 / state.demoView.zoom + 360) % 360;
    drawDemo();
  });
  c.addEventListener('pointerup', () => { drag = null; });
  c.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(getZoom() - Math.sign(e.deltaY) * 0.25); }, { passive: false });
}

function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function paintDemo(g, W, H, view) {
  const r = seeded(view.seed);
  const hue = Math.floor(r() * 360);
  const scale = Math.pow(2, view.zoom - 1);
  const pxPerDeg = (W / 90) * scale;
  const horizon = H * 0.58;

  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, `hsl(${hue},55%,62%)`);
  sky.addColorStop(1, `hsl(${(hue + 30) % 360},70%,82%)`);
  g.fillStyle = sky; g.fillRect(0, 0, W, horizon);
  g.fillStyle = '#2a2c31'; g.fillRect(0, horizon, W, H - horizon);
  g.fillStyle = '#3a3d44'; g.fillRect(0, horizon, W, 18 * scale);

  // 36 bâtiments + quelques voitures répartis à 360°
  const items = [];
  for (let i = 0; i < 36; i++) items.push({ a: i * 10, w: 8 + r() * 6, h: 0.15 + r() * 0.35, l: 25 + r() * 40, car: r() < 0.25, carHue: Math.floor(r() * 360) });
  for (const it of items) {
    const d = ((it.a - view.heading + 540) % 360) - 180;
    const x = W / 2 + d * pxPerDeg;
    const w = it.w * pxPerDeg;
    if (x + w < -W || x - w > 2 * W) continue;
    const bh = it.h * H * scale;
    g.fillStyle = `hsl(${hue},15%,${it.l}%)`;
    g.fillRect(x - w / 2, horizon - bh, w, bh);
    g.fillStyle = 'rgba(255,240,200,.35)';
    for (let wy = horizon - bh + 10 * scale; wy < horizon - 14 * scale; wy += 18 * scale)
      for (let wx = x - w / 2 + 6 * scale; wx < x + w / 2 - 10 * scale; wx += 14 * scale) g.fillRect(wx, wy, 6 * scale, 9 * scale);
    if (it.car) {
      const cw = 5 * pxPerDeg, ch = cw * 0.28, cy = horizon + 30 * scale;
      g.fillStyle = `hsl(${it.carHue},85%,50%)`;
      g.beginPath();
      g.moveTo(x - cw / 2, cy);
      g.lineTo(x - cw * 0.35, cy - ch * 0.7);
      g.lineTo(x + cw * 0.05, cy - ch * 1.1);
      g.lineTo(x + cw * 0.38, cy - ch * 0.6);
      g.lineTo(x + cw / 2, cy - ch * 0.4);
      g.lineTo(x + cw / 2, cy);
      g.closePath(); g.fill();
      g.fillStyle = '#111';
      [-0.3, 0.3].forEach((o) => { g.beginPath(); g.arc(x + o * cw, cy, ch * 0.35, 0, Math.PI * 2); g.fill(); });
    }
  }
}

function drawDemo() {
  if (!state.demo) return;
  const c = $('#demo-scene');
  c.width = innerWidth; c.height = innerHeight;
  paintDemo(c.getContext('2d'), c.width, c.height, state.demoView);
  updateCompass(state.demoView.heading);
}

function demoSnapshot(view) {
  const c = document.createElement('canvas');
  c.width = PHOTO_W; c.height = PHOTO_H;
  paintDemo(c.getContext('2d'), PHOTO_W, PHOTO_H, view);
  return c.toDataURL('image/jpeg', 0.92);
}

// ---------------------------------------------------------------------
//  Branchements
// ---------------------------------------------------------------------
// Carrousel de voitures sur l'accueil : défile tout seul toutes les 3,5 s.
// Chaque véhicule a son décor (.street-bgs .sbg, même index). Les véhicules « easter egg »
// (tracteur, caravane : .fan-car.egg, hors CarDex) surgissent de temps en temps entre deux supercars.
function initHeroFan() {
  const all = [...document.querySelectorAll('#hero-fan .fan-car')];
  if (!all.length) return;
  const bgs = [...document.querySelectorAll('.street-bgs .sbg')];
  const main = all.filter(c => !c.dataset.egg), eggs = all.filter(c => c.dataset.egg);
  const EGG_CHANCE = 0.18, EGG_MAX_GAP = 12;   // ≈ 1 passage sur 6, au plus tard après 12 voitures
  let cur = 0, mainIdx = 0, sinceEgg = 0, lastEgg = null, eggsReady = false, timer = null;
  function place(el) {
    all.forEach(c => {
      if (c === el) return;
      if (c.dataset.pos === '0') c.dataset.pos = '-1';
      else if (c.dataset.pos === '-1') c.dataset.pos = '-2';
    });
    if (el.dataset.pos !== '1') {          // la voiture entrante part toujours de la droite
      el.style.transition = 'none'; el.dataset.pos = '1'; void el.offsetWidth; el.style.transition = '';
    }
    el.dataset.pos = '0';
    cur = all.indexOf(el);
    bgs.forEach((b, j) => b.classList.toggle('on', j === cur));
  }
  function next() {
    const canEgg = eggsReady && eggs.length && !all[cur].dataset.egg && sinceEgg >= 2;
    if (canEgg && (Math.random() < EGG_CHANCE || sinceEgg >= EGG_MAX_GAP)) {
      const pool = eggs.length > 1 ? eggs.filter(e => e !== lastEgg) : eggs;
      lastEgg = pool[Math.floor(Math.random() * pool.length)];
      sinceEgg = 0;
      return place(lastEgg);
    }
    sinceEgg++;
    mainIdx = (mainIdx + 1) % main.length;
    place(main[mainIdx]);
  }
  // les easter eggs (images + décors) ne se chargent qu'après la page, pour ne pas la ralentir
  function loadEggs() {
    const imgs = eggs.flatMap(e => [...e.querySelectorAll('img[data-src]')]);
    let left = imgs.length;
    document.querySelector('.street-bgs')?.classList.add('eggs');
    imgs.forEach(img => {
      img.onload = img.onerror = () => { if (--left === 0) eggsReady = true; };
      img.src = img.dataset.src;
    });
  }
  if (document.readyState === 'complete') setTimeout(loadEggs, 800);
  else window.addEventListener('load', () => setTimeout(loadEggs, 800), { once: true });
  all.forEach(c => { c.dataset.pos = c === main[0] ? '0' : 'off'; });
  bgs.forEach((b,j)=>b.classList.toggle('on',j===all.indexOf(main[0])));
  clearInterval(timer);
  timer = setInterval(() => { if (!$('#screen-home').classList.contains('active') || document.hidden) return; next(); }, 3500);
}

// ---------- Pause (Échap) ----------
const PAUSE_SCREENS = ['screen-game', 'screen-select', 'screen-edit', 'screen-duel', 'screen-wait'];
function onEscape() {
  // Échap ferme d'abord ce qui est ouvert ; sinon, il ouvre (ou ferme) la pause
  if ($('#modal-pause').classList.contains('open')) { closeModal('#modal-pause'); resumeTimed(); return; }
  const travelOpen = !$('#travel-menu').hidden;
  if (previewBig()) { setPreviewBig(false); return; }
  const busy = anyModalOpen() || travelOpen || state.aiming || state.previewId;
  const bingoOpen = typeof bingoPanelOpen === 'function' && bingoPanelOpen();
  closeModal('#modal-travel'); closeModal('#modal-timed'); closeCarSheet(); closeModal('#modal-bingo'); closeModal('#modal-wanted'); closeModal('#modal-daily'); closeModal('#modal-contracts'); bingoPanel(false); closeTravelMenu(); setAiming(false); hidePreview();
  if (busy || bingoOpen || !PAUSE_SCREENS.includes(document.body.dataset.screen)) return;
  openPause();
}
function openPause() {
  closeModal('#modal-travel'); closeModal('#modal-timed'); closeTravelMenu(); setAiming(false); hidePreview();
  $('#pause-info').textContent = state.live
    ? 'Si tu quittes le duel, tu pourras y revenir depuis l\'accueil : « Duel en direct », puis « Revenir dans la partie ».'
    : 'Si tu quittes, cette partie et ses photos seront perdues.';
  openModal('#modal-pause');
  pauseTimed();
  setTimeout(() => $('#btn-pause-resume').focus(), 30);
}
function quitGame() {
  closeModal('#modal-pause');
  saveDuel();
  if (state.live) autoDuel(null);
  goHome();
  toast('Partie quittée.');
}

function bind() {
  initHeroFan();
  const collapseMap = bindMinimap();
  for (const [id, delta] of [['#street-in', .5], ['#street-out', -.5]]) {
    $(id).addEventListener('click', () => setZoom(getZoom() + delta));
  }
  $('#btn-shutter').addEventListener('click', collapseMap);
  $('#btn-develop').addEventListener('click', collapseMap);
  $('#btn-gear').addEventListener('click', collapseMap);
  bindMouseShutter(collapseMap);
  $('#btn-shutter').addEventListener('click', pressShutter);
  $('#hud-loc').addEventListener('click', toggleTravelMenu);
  $('#travel-search').addEventListener('input', renderTravelMenu);
  $('#travel-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const first = $('#travel-menu-list .travel-row'); if (first) first.click(); }
    if (e.key === 'ArrowDown') { const r = $('#travel-menu-list .travel-row'); if (r) { e.preventDefault(); r.focus(); } }
    if (e.key === 'Escape') closeTravelMenu();
    e.stopPropagation();
  });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.loc-wrap')) closeTravelMenu(); });
  $('#btn-back-start').addEventListener('click', backToStart);
  $('#pv-del').addEventListener('click', deletePreviewed);
  $('#pv-ok').addEventListener('click', hidePreview);
  $('#pv-close').addEventListener('click', hidePreview);
  $('#pv-zoom').addEventListener('click', () => setPreviewBig(!previewBig()));
  $('#pv-backdrop').addEventListener('click', () => setPreviewBig(false));
  $('#pv-img').addEventListener('click', (e) => {
    if (previewStep.swiped) { previewStep.swiped = false; return; }
    if (!e.target.closest('a, button, .car-tag')) setPreviewBig(!previewBig());
  });
  $('#pv-prev').addEventListener('click', () => previewStep(-1));
  $('#pv-next').addEventListener('click', () => previewStep(1));
  {
    let x0 = null, y0 = 0;
    const stage = $('.pv-stage');
    stage.addEventListener('dragstart', (e) => e.preventDefault());
    stage.addEventListener('pointercancel', () => { x0 = null; });
    stage.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; previewStep.swiped = false; });
    stage.addEventListener('pointerup', (e) => {
      if (x0 == null) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { previewStep.swiped = true; previewStep(dx < 0 ? 1 : -1); }
    });
  }
  $('#shot-preview').addEventListener('mouseenter', () => clearTimeout(showPreview._t));
  $('#shot-preview').addEventListener('mouseleave', () => { const s = state.shots.find((x) => x.id === state.previewId); if (s) setTimeout(() => armPreviewTimer(s, 2500)); });
  $('#btn-travel-close').addEventListener('click', () => closeModal('#modal-travel'));
  $('#btn-develop').addEventListener('click', () => {
    if (state.shots.length < MAX_SHOTS && !confirm(`Il te reste encore des photos sur ta pellicule (${MAX_SHOTS - state.shots.length}). Terminer la séance ?`)) return;
    goToSelection();
  });
  $('#btn-to-edit').addEventListener('click', goToEdit);
  $('#btn-skip-edit').addEventListener('click', () => { if ($('#btn-skip-edit').disabled) return; if(state.bingo&&!state.live)finishBingoSkip();else finishEditing(); }); // sans retouche : directement aux résultats (ou à l'envoi en duel)
  $('#btn-to-results').addEventListener('click', finishEditing);
  $('#btn-replay').addEventListener('click', goHome);
  $('#btn-duel-validate').addEventListener('click', validateRating);
  $('#btn-verdict-new').addEventListener('click', () => {
    const pending = state.live?.pending;
    if ((pending?.has('done') || pending?.has('notes')) &&
        !confirm("Ton adversaire n’a pas encore confirmé la réception. Quitter quand même ?")) return;
    goHome();
  });
  $('#btn-wait-quit').addEventListener('click', goHome);

  // Duel en direct
  $('#btn-room-create').addEventListener('click', createRoom);
  $('#btn-room-back').addEventListener('click', rejoinDuel);
  $('#btn-pause-resume').addEventListener('click', () => { closeModal('#modal-pause'); resumeTimed(); });
  $('#btn-start-timed').addEventListener('click', () => { $('#home-error').textContent = ''; openModal('#modal-timed'); });
  $('#btn-timed-cancel').addEventListener('click', () => closeModal('#modal-timed'));
  document.querySelectorAll('.timed-opt').forEach((b) => b.addEventListener('click', () => startGame(Number(b.dataset.ms))));
  $('#btn-pause-quit').addEventListener('click', quitGame);
  $('#btn-gear').addEventListener('click', openPause);
  $('#btn-year').addEventListener('click', openYears);
  document.addEventListener('pointerdown', (e) => { if (!$('#year-panel').hidden && !$('#hud-year').contains(e.target)) dismissYears(); });
  $('#hud-year').addEventListener('keydown', (e) => {
    if ($('#year-panel').hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dismissYears(); $('#btn-year').focus(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      const opts = [...$('#year-panel').querySelectorAll('.year-opt')];
      const n = opts[Math.max(0, Math.min(opts.length - 1, opts.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (n) n.focus();
    }
  });
  document.querySelectorAll('.opt-shutter').forEach((c) => {
    c.checked = shutterOn();
    c.addEventListener('change', () => setShutterOn(c.checked));
  });
  $('#modal-pause').addEventListener('click', (e) => { if (e.target.id === 'modal-pause') { closeModal('#modal-pause'); resumeTimed(); } });
  $('#btn-next-round').addEventListener('click', readyForNextRound);
  $('#btn-room-join').addEventListener('click', joinRoom);
  $('#room-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });
  $('#btn-duel-go').addEventListener('click', hostStart);
  $('#btn-copy-room').addEventListener('click', (e) => copyText(inviteLink(state.live.code), e.currentTarget));
  $('#btn-duel-cancel').addEventListener('click', cancelDuel);
  $('#btn-duel-retry').addEventListener('click', async () => {
    const live = state.live; if (!live || live.phase !== 'lobby') return;
    if (!live.relayReady) { const old = live.es; live.es = null; try { old?.close(); } catch {} await openRelay(live); }
    if (state.live !== live) return;
    if (!live.opp.name && live.role === 'guest' && live.relayReady) { useTransport('relay'); relayPost(helloMsg(live)); }
    renderLobbyConnection(live); window.renderLobbyInvite?.();
  });
  const dest = $('#lobby-dest');
  dest.appendChild(new Option('🎲 Aléatoire', 'random'));
  if (!state.demo) dest.appendChild(new Option('🌍 Open World : choisir un lieu…', 'world'));
  appendSpotGroups(dest);
  dest.addEventListener('change', onLobbyDest);
  lobbyWorld = worldSearchBox($('#lobby-world-search'), $('#lobby-world-list'), pickLobbyWorld);
  $('#btn-lobby-world-go').addEventListener('click', () => lobbyWorld.run());
  $('#lobby-world-search').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { const r = $('#lobby-world-list .travel-row'); if (r) { e.preventDefault(); r.focus(); } }
    if (e.key === 'Enter') { e.preventDefault(); lobbyWorld.run(); }
    if (e.key === 'Escape') { e.preventDefault(); $('#lobby-dest').value = 'random'; onLobbyDest(); }
    e.stopPropagation();
  });

  addEventListener('keydown', onStepKeyDown, true);
  addEventListener('keyup', onStepKeyUp, true);
  addEventListener('blur', () => { stepKeys.held = []; });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') onEscape();
    if (e.key === 'ArrowLeft') moveRating(-1);
    if (e.key === 'ArrowRight') moveRating(1);
    if (!$('#screen-game').classList.contains('active')) return;
    if (anyModalOpen()) return;
    if (e.code === 'Space' && e.target.closest?.('#btn-shutter')) e.preventDefault();
    if ((e.key === 'f' || e.key === 'F') && state.previewId) { setPreviewBig(!previewBig()); return; }
    if (e.key === 'r' || e.key === 'R') backToStart();
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.previewId) { e.preventDefault(); deletePreviewed(); }
  });
  const saveSession = () => state.live ? saveDuel() : saveSolo();
  addEventListener('beforeunload', saveSession);
  addEventListener('pagehide', e => {
    saveSession();
    if (!e.persisted && state.live) leaveDuel();
  });
  setInterval(saveSession, 2000);
}

initHome();
bind();


// F5 en pleine partie : on reprend la partie solo, ou on revient dans le duel en cours
(function autoResume() {
  if (/^#salle=/.test(location.hash)) return;
  const solo = loadSolo();
  if (solo) { resumeSolo(solo).then((ok) => { if (!ok) { clearSolo(); show('screen-home'); } }); return; }
  if (takeAutoDuel(loadSaved())) { readIdentity(); openDuelModal(); rejoinDuel(); }
})();

// Lien d'invitation ouvert directement (…/index.html#salle=CODE)
function openRoomFromHash() {
  const m = location.hash.match(/^#salle=([A-Za-z0-9]{5})$/);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (!state.live || state.live.finished) openDuelModal(m[1].toUpperCase()); // pas en pleine partie
}
addEventListener('hashchange', openRoomFromHash);
openRoomFromHash();

// Duel : cartes de mode (Classique / Open World / Car Bingo / Wanted) avant de créer la salle
document.addEventListener('click', (e) => {
  const b = e.target.closest('.duel-mode');
  if (!b) return;
  document.querySelectorAll('.duel-mode').forEach((x) => x.classList.toggle('on', x === b));
  state.duelMode = b.dataset.mode === 'classic' ? null : b.dataset.mode;
});
