'use strict';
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
const ZOOM_MIN = 0.6;  // ≈ 120° de champ
const ZOOM_MAX = 4;    // ≈ 11° de champ
const KEY_STORAGE = 'superspot.apiKey';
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
  if (id === 'screen-game') layoutViewfinder();
  window.scrollTo(0, 0);
}

function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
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
function initHome() {
  const sel = $('#dest');
  sel.appendChild(new Option('Aléatoire', 'random'));
  SPOTS.forEach((s) => sel.appendChild(new Option(`${s.name} — ${s.place}`, s.id)));

  $('#api-key').value = localStorage.getItem(KEY_STORAGE) || '';
  $('#player-name').value = localStorage.getItem(NAME_STORAGE) || '';
  if (state.demo) {
    $('#field-key').hidden = true;
    document.querySelector('details.help').hidden = true;
    $('.tagline').insertAdjacentHTML('beforeend', '<br><b style="color:var(--gold)">Mode démo : rues simulées, sans Street View.</b>');
  }
  $('#btn-start').addEventListener('click', () => startGame(false));
  $('#btn-start-duel').addEventListener('click', () => startGame(true));
}

function homeError(msg) {
  show('screen-home');
  setLoading(false);
  $('#home-error').textContent = msg;
}

function readIdentity() {
  state.key = $('#api-key').value.trim();
  state.name = $('#player-name').value.trim().slice(0, 16);
  if (state.key) localStorage.setItem(KEY_STORAGE, state.key);
  if (state.name) localStorage.setItem(NAME_STORAGE, state.name);
}

function goHome() {
  state.challenge = null;
  renderChallengeBanner();
  $('#home-error').textContent = '';
  show('screen-home');
}

// duel = true : à la fin de la séance, on crée directement le lien de défi
async function startGame(duel) {
  state.duelMode = !!duel && !state.challenge;
  $('#home-error').textContent = '';
  readIdentity();
  if (!state.name) { homeError('Choisis un pseudo (il apparaît dans les duels).'); return; }
  if (!state.demo && !state.key) {
    homeError('Colle ta clé API Google Maps (ou ajoute ?demo à l\'adresse pour tester sans clé).');
    return;
  }
  state.shots = [];
  state.selected = [];
  state.edits = {};
  state.start = null;
  state.imgCache.clear();

  const ch = state.challenge;
  const choice = $('#dest').value;
  const spot = ch ? spotById(ch.start.s) : choice === 'random' ? pick(SPOTS) : spotById(choice);

  show('screen-game');
  setAiming(false);
  renderFilm();
  renderStrip();
  try {
    if (state.demo) initDemo();
    else {
      setLoading(true, 'Chargement de Google Street View…');
      await loadMaps(state.key);
      initPano();
    }
    if (ch) await travelToStart(ch.start);
    else await travelTo(spot);
  } catch (e) {
    console.error(e);
    homeError(e.message || 'Impossible de démarrer.');
  }
}

const spotById = (id) => SPOTS.find((s) => s.id === id) || SPOTS[0];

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
  if (state.pano) return;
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
  });
  state.pano.addListener('zoom_changed', () => {
    const z = state.pano.getZoom();
    if (z < ZOOM_MIN || z > ZOOM_MAX) state.pano.setZoom(clamp(z, ZOOM_MIN, ZOOM_MAX));
    updateFocal();
  });
  state.pano.addListener('pano_changed', checkStuck);
}

// Cherche une vue Street View officielle de Google (voiture Google), où l'on peut se déplacer.
// Les photos 360° publiées par des particuliers n'ont pas de flèches : on les évite.
async function findPanorama(lat, lng) {
  const S = google.maps.StreetViewSource;
  const source = S.GOOGLE || S.OUTDOOR;
  for (const radius of [80, 250, 800]) {
    try {
      const { data } = await state.sv.getPanorama({
        location: { lat, lng },
        radius,
        source,
        preference: google.maps.StreetViewPreference.NEAREST,
      });
      if (data && data.location && data.links && data.links.length) return data;
    } catch (e) { /* aucune image à ce rayon, on élargit */ }
  }
  return null;
}

// Si le joueur arrive quand même sur une vue sans issue, on le prévient.
function checkStuck() {
  clearTimeout(checkStuck._t);
  checkStuck._t = setTimeout(() => {
    const links = state.pano && state.pano.getLinks();
    if (links && links.length === 0) toast('Pas de route ici : clique sur « Voyager » pour changer de spot.', 4000);
  }, 1500);
}

function setHudSpot(spot) {
  state.spot = spot;
  $('#hud-city').textContent = spot.name;
  $('#hud-place').textContent = spot.place;
}

async function travelTo(spot) {
  setHudSpot(spot);
  closeModal('#modal-travel');
  const heading = rand(0, 360);

  if (state.demo) {
    state.demoView = { heading, zoom: 1, seed: Math.floor(rand(1, 99999)) };
    if (!state.start) state.start = { s: spot.id, d: state.demoView.seed, h: r1(heading) };
    drawDemo();
    updateFocal();
    toast(`Bienvenue à ${spot.name} !`);
    return;
  }

  setLoading(true, `Direction ${spot.name}…`);
  const points = [...spot.points].sort(() => Math.random() - 0.5);
  let data = null;
  for (const [lat, lng] of points) {
    // petit décalage aléatoire pour ne jamais apparaître exactement au même endroit
    data = await findPanorama(lat + rand(-0.0006, 0.0006), lng + rand(-0.0006, 0.0006));
    if (data) break;
  }
  setLoading(false);
  if (!data) {
    toast(`Pas de Street View trouvée à ${spot.name}, essaie une autre ville.`, 3500);
    return;
  }
  showPano(data.location.pano, heading);
  if (!state.start) state.start = { s: spot.id, p: data.location.pano, h: r1(heading) };
  toast(`Bienvenue à ${spot.name} !`);
}

// Départ imposé par un défi : même rue, même direction que l'adversaire
async function travelToStart(st) {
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
  toast(`Même départ que ${state.challenge.a.name} : à toi de jouer !`, 3000);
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
const zoomToFov = (z) => clamp(180 / Math.pow(2, z), 10, 120);
const fovToZoom = (f) => Math.log2(180 / f);

function updateFocal() {
  const fov = zoomToFov(getZoom());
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
function layoutViewfinder() {
  const W = innerWidth, H = innerHeight;
  const frameH = W / (PHOTO_W / PHOTO_H);
  const pad = Math.max(0, (H - frameH) / 2);
  $('.mask-top').style.height = pad + 'px';
  $('.mask-bottom').style.height = pad + 'px';
  const f = $('#viewfinder .frame');
  f.style.top = Math.max(pad, 84) + 'px';
  f.style.bottom = Math.max(pad, 120) + 'px';
  if (state.demo) drawDemo();
}
addEventListener('resize', layoutViewfinder);

// ---------------------------------------------------------------------
//  Prise de vue
// ---------------------------------------------------------------------
function renderFilm() {
  const f = $('#hud-film');
  f.innerHTML = '';
  for (let i = 0; i < MAX_SHOTS; i++) {
    const s = el('i');
    if (i < state.shots.length) s.classList.add('used');
    f.appendChild(s);
  }
  f.title = `${MAX_SHOTS - state.shots.length} photo(s) restante(s)`;
  $('#btn-shutter').disabled = state.shots.length >= MAX_SHOTS;
  $('#btn-develop').disabled = state.shots.length === 0;
  $('#btn-develop').textContent = `Développer (${state.shots.length})`;
}

async function renderStrip() {
  const strip = $('#hud-strip');
  strip.innerHTML = '';
  for (const shot of state.shots.slice(-4)) {
    const { img } = await getShotImage(shot);
    strip.appendChild(img.cloneNode());
  }
}

function shutterSound() {
  try {
    const ctx = shutterSound.ctx || (shutterSound.ctx = new (window.AudioContext || window.webkitAudioContext)());
    const len = 0.09 * ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    [0, 0.07].forEach((t) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = t ? 0.25 : 0.45;
      src.connect(g).connect(ctx.destination);
      src.start(ctx.currentTime + t);
    });
  } catch (e) { /* pas de son, pas grave */ }
}

// Mode visée : le viseur n'apparaît que quand on lève l'appareil.
function setAiming(on) {
  state.aiming = !!on;
  $('#viewfinder').classList.toggle('aiming', state.aiming);
  $('#btn-shutter').classList.toggle('aiming', state.aiming);
  $('#shutter-hint').textContent = state.aiming ? 'Espace : déclencher · Échap : ranger' : 'Espace : viser';
}

// 1er appui : viser. 2e appui : déclencher.
function pressShutter() {
  if (state.shots.length >= MAX_SHOTS || anyModalOpen() || !state.spot) return;
  if (!state.aiming) { setAiming(true); return; }
  shoot();
}

function shoot() {
  if (state.shots.length >= MAX_SHOTS || anyModalOpen() || !state.spot) return;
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
    shot = { seed: v.seed, heading: v.heading, pitch: 0, fov: zoomToFov(v.zoom) };
    shot.src = demoSnapshot({ seed: v.seed, heading: v.heading, zoom: v.zoom });
  } else {
    const pov = state.pano.getPov();
    shot = {
      pano: state.pano.getPano(),
      heading: (pov.heading + 360) % 360,
      pitch: pov.pitch,
      fov: zoomToFov(state.pano.getZoom()),
    };
    shot.src = staticUrl(shot);
  }
  shot.id = 's' + Date.now() + Math.floor(Math.random() * 1000);
  shot.spotId = state.spot.id;
  shot.city = state.spot.name;
  shot.place = state.spot.place;
  shot.by = state.name;
  state.shots.push(shot);
  renderFilm();
  renderStrip();
  toast(`Photo ${state.shots.length}/${MAX_SHOTS}`);
  if (state.shots.length >= MAX_SHOTS) setTimeout(goToSelection, 900);
}

function anyModalOpen() {
  return !!document.querySelector('.modal.open');
}
function openModal(sel) { $(sel).classList.add('open'); }
function closeModal(sel) { $(sel).classList.remove('open'); }

// ---------------------------------------------------------------------
//  Voyage
// ---------------------------------------------------------------------
function openTravel() {
  setAiming(false);
  const list = $('#travel-list');
  list.innerHTML = '';
  for (const s of SPOTS) {
    const b = el('button', 'travel-item' + (state.spot && s.id === state.spot.id ? ' current' : ''),
      `<b>${s.name}</b><small>${s.place}</small>`);
    b.addEventListener('click', () => travelTo(s));
    list.appendChild(b);
  }
  openModal('#modal-travel');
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
  text.split('\n').forEach((l, i) => g.fillText(l, c.width / 2, c.height / 2 + i * 28 - 14));
  const img = new Image();
  img.src = c.toDataURL();
  return img;
}

function getShotImage(shot) {
  if (state.imgCache.has(shot.id)) return state.imgCache.get(shot.id);
  const p = new Promise((resolve) => {
    const withCors = new Image();
    withCors.crossOrigin = 'anonymous';
    withCors.onload = () => resolve({ img: withCors, cors: true });
    withCors.onerror = () => {
      const plain = new Image();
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
  state.imgCache.set(shot.id, p);
  return p;
}

// ---------------------------------------------------------------------
//  Planche contact (choix des 3)
// ---------------------------------------------------------------------
function goToSelection() {
  if (!state.shots.length) return;
  closeModal('#modal-travel');
  setAiming(false);
  const keep = Math.min(KEEP, state.shots.length);
  state.selected = state.selected.filter((id) => state.shots.some((s) => s.id === id));
  $('#keep-count').textContent = keep;
  show('screen-select');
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
        </div>
      </div>`;
    getShotImage(shot).then(({ img }) => card.querySelector('.thumb').appendChild(img.cloneNode()));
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
  state.selected.forEach((id) => { if (!state.edits[id]) state.edits[id] = { ...DEFAULT_EDIT }; });
  state.editIndex = 0;
  show('screen-edit');
  $('#btn-to-results').textContent = state.challenge ? 'Passer au duel' : state.duelMode ? 'Créer le défi' : 'Terminer';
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
    const title = shot.place.toUpperCase();
    const sub = `${shot.city.toUpperCase()}${shot.by ? ` · PHOTO ${shot.by.toUpperCase()}` : ''}`;
    const x = Math.round(W * 0.04);
    const y = H - band - Math.round(H * 0.06);
    g.save();
    g.shadowColor = 'rgba(0,0,0,.7)';
    g.shadowBlur = 8;
    g.fillStyle = '#e10600';
    g.fillRect(x, y - 52, 6, 52);
    g.fillStyle = '#fff';
    g.font = `italic 800 ${Math.round(W * 0.045)}px "Barlow Condensed", Impact, sans-serif`;
    g.fillText(title, x + 16, y - 22, W * 0.9);
    g.font = `500 ${Math.round(W * 0.022)}px Inter, sans-serif`;
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.fillText(sub, x + 16, y, W * 0.9);
    g.restore();
  }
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
  const shots = state.selected.map((id) => {
    const s = state.shots.find((x) => x.id === id);
    s.edit = { ...(state.edits[id] || DEFAULT_EDIT) };
    return s;
  });
  if (state.challenge) {
    // Je relève un défi : mes photos rejoignent le duel, puis je note l'adversaire
    state.challenge.b = { name: state.name, shots };
    startRating('B');
  } else {
    goToResults(shots).then(() => { if (state.duelMode) createChallenge(); });
  }
}

async function goToResults(shots) {
  state.mine = shots;
  show('screen-results');
  const box = $('#results');
  box.innerHTML = '';
  for (const [i, shot] of shots.entries()) {
    const card = el('div', 'result-card');
    const canvas = await photoCanvas(shot);
    card.appendChild(canvas);
    const body = el('div', 'body', `
      <div class="title-row"><b>${esc(shot.city)}</b><span class="muted">${focalMm(shot.fov)} mm</span></div>
      <div class="muted small">${esc(shot.place)}</div>`);
    const dl = el('button', 'btn small', 'Télécharger');
    dl.style.marginTop = '10px';
    dl.addEventListener('click', () => downloadCanvas(canvas, `superspot-${i + 1}-${shot.city}.png`));
    body.appendChild(dl);
    card.appendChild(body);
    box.appendChild(card);
  }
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
//  DUEL 1 vs 1 (défi par lien ou code, sans serveur)
//
//  Un défi contient :
//   start : point de départ commun     a : joueur qui lance le défi
//   b     : joueur qui le relève       rB : notes données par B aux photos de A
//                                      rA : notes données par A aux photos de B
//  Étapes : A joue → envoie le code → B joue au même départ et note A
//           → B renvoie le code (ou A note sur le même PC) → A note B → verdict.
// =====================================================================
const b64enc = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64dec = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

function packEdit(e) {
  const out = {};
  for (const k of Object.keys(DEFAULT_EDIT)) if (e[k] !== DEFAULT_EDIT[k]) out[k] = e[k];
  return out;
}
function packShot(s) {
  const o = { s: s.spotId, h: r1(s.heading), t: r1(s.pitch), f: r1(s.fov), e: packEdit(editOf(s)) };
  if (s.pano) o.p = s.pano;
  if (s.seed != null) o.d = s.seed;
  return o;
}
function unpackShot(o, id, by) {
  const spot = spotById(o.s);
  const shot = {
    id, by, spotId: spot.id, city: spot.name, place: spot.place,
    pano: o.p, seed: o.d, heading: o.h, pitch: o.t, fov: o.f,
    edit: { ...DEFAULT_EDIT, ...(o.e || {}) },
  };
  shot.src = o.d != null
    ? demoSnapshot({ seed: o.d, heading: o.h, zoom: fovToZoom(o.f) })
    : staticUrl(shot);
  return shot;
}

function encodeChallenge(ch) {
  const o = { v: 1, st: ch.start, a: { n: ch.a.name, ph: ch.a.shots.map(packShot) } };
  if (ch.b) o.b = { n: ch.b.name, ph: ch.b.shots.map(packShot) };
  if (ch.rB) o.rb = ch.rB;
  if (ch.rA) o.ra = ch.rA;
  return b64enc(JSON.stringify(o));
}
function decodeChallenge(code) {
  const o = JSON.parse(b64dec(code));
  if (!o || o.v !== 1 || !o.a || !o.st) throw new Error('code invalide');
  state.imgCache.clear();
  return {
    start: o.st,
    a: { name: o.a.n, shots: o.a.ph.map((p, i) => unpackShot(p, 'A' + i, o.a.n)) },
    b: o.b ? { name: o.b.n, shots: o.b.ph.map((p, i) => unpackShot(p, 'B' + i, o.b.n)) } : null,
    rB: o.rb || null,
    rA: o.ra || null,
  };
}

function shareLink(code) {
  return `${location.href.split('#')[0]}#defi=${code}`;
}

function showShare(title, text) {
  const code = encodeChallenge(state.challenge);
  $('#share-title').textContent = title;
  $('#share-text').textContent = text;
  $('#share-code').value = code;
  $('#btn-copy-link').onclick = () => copyText(shareLink(code), 'Lien copié !');
  $('#btn-copy-code').onclick = () => copyText(code, 'Code copié !');
  openModal('#modal-share');
}

async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    const t = $('#share-code');
    const old = t.value;
    t.value = text;
    t.select();
    document.execCommand('copy');
    t.value = old;
  }
  const b = document.activeElement;
  if (b && b.tagName === 'BUTTON') {
    const label = b.textContent;
    b.textContent = okMsg;
    setTimeout(() => { b.textContent = label; }, 1500);
  }
}

// A lance un défi à partir de sa sélection
function createChallenge() {
  if (!state.start || !state.mine) return;
  state.challenge = { start: state.start, a: { name: state.name, shots: state.mine }, b: null, rB: null, rA: null };
  showShare('Défier quelqu\'un',
    `Envoie ce lien (ou ce code) à ton adversaire. Il partira du même endroit que toi à ${spotById(state.start.s).name}, prendra ses photos, puis notera les tiennes.`);
}

// Ouverture d'un code ou d'un lien reçu
function openCode(raw) {
  raw = String(raw || '').trim();
  const m = raw.match(/defi=([\w-]+)/);
  const code = m ? m[1] : raw.replace(/\s+/g, '');
  if (!code) return;
  readIdentity();
  let ch;
  try { ch = decodeChallenge(code); } catch (e) {
    homeError('Ce code de défi est invalide ou incomplet. Vérifie qu\'il a été copié en entier.');
    return;
  }
  const needsKey = [...ch.a.shots, ...(ch.b ? ch.b.shots : [])].some((s) => s.seed == null);
  if (needsKey && !state.key && !state.demo) {
    homeError('Colle d\'abord ta clé API Google Maps, puis rouvre le défi.');
    return;
  }
  state.challenge = ch;
  $('#code-input').value = '';

  if (!ch.b) {
    // Étape 1 : je relève le défi
    renderChallengeBanner();
    show('screen-home');
  } else if (!ch.rA) {
    // Étape 2 : l'adversaire m'a renvoyé ses photos, je les note
    startRating('A');
  } else {
    // Étape 3 : tout est noté
    showVerdict();
  }
}

function renderChallengeBanner() {
  const ch = state.challenge;
  const banner = $('#challenge-banner');
  const inChallenge = ch && !ch.b;
  banner.hidden = !inChallenge;
  $('#field-dest').hidden = !!inChallenge;
  $('#btn-start').textContent = inChallenge ? 'Relever le défi' : 'Jouer en solo';
  $('#btn-start-duel').hidden = !!inChallenge;
  $('#duel-hint').hidden = !!inChallenge;
  if (inChallenge) {
    banner.innerHTML = `<b>Défi de ${esc(ch.a.name)}</b><br>Départ : ${esc(spotById(ch.start.s).name)}. Prends tes photos, puis note les siennes.
      <button class="link-btn" id="btn-cancel-challenge">annuler</button>`;
    $('#btn-cancel-challenge').onclick = goHome;
  }
}

// Notation : who = 'B' (B note les photos de A) ou 'A' (A note celles de B)
async function startRating(who) {
  const ch = state.challenge;
  const rater = who === 'B' ? ch.b : ch.a;
  const target = who === 'B' ? ch.a : ch.b;
  state.rating = { who, notes: target.shots.map(() => 0) };
  show('screen-duel');
  $('#duel-title').textContent = `${rater.name}, à toi de noter !`;
  $('#duel-sub').textContent = `Donne une note sur 10 à chaque photo de ${target.name}. Sois honnête 😉`;
  const grid = $('#duel-grid');
  grid.innerHTML = '';
  for (const [i, shot] of target.shots.entries()) {
    const card = el('div', 'result-card');
    card.appendChild(await photoCanvas(shot));
    const body = el('div', 'body', `<div class="title-row"><b>Photo ${i + 1}</b><span class="muted">${esc(shot.city)}</span></div>`);
    const row = el('div', 'rate-row');
    for (let n = 1; n <= 10; n++) {
      const b = el('button', 'rate', String(n));
      b.addEventListener('click', () => {
        state.rating.notes[i] = n;
        row.querySelectorAll('.rate').forEach((x, k) => x.classList.toggle('on', k < n));
        $('#btn-duel-validate').disabled = state.rating.notes.some((v) => !v);
      });
      row.appendChild(b);
    }
    body.appendChild(row);
    card.appendChild(body);
    grid.appendChild(card);
  }
  $('#btn-duel-validate').disabled = true;
}

function validateRating() {
  const ch = state.challenge;
  const { who, notes } = state.rating;
  if (who === 'B') {
    ch.rB = notes;
    $('#next-text').textContent = `Il faut maintenant que ${ch.a.name} note tes photos.`;
    $('#btn-next-here').textContent = `${ch.a.name} est à côté de moi : il note maintenant`;
    $('#btn-next-send').textContent = `Envoyer mes photos à ${ch.a.name}`;
    openModal('#modal-next');
  } else {
    ch.rA = notes;
    showVerdict();
  }
}

async function showVerdict() {
  const ch = state.challenge;
  const sum = (arr) => (arr || []).reduce((a, b) => a + b, 0);
  const totalA = sum(ch.rB); // notes reçues par A
  const totalB = sum(ch.rA); // notes reçues par B
  const max = KEEP * 10;
  show('screen-verdict');
  $('#verdict-title').textContent = totalA === totalB ? 'Égalité !' : `${totalA > totalB ? ch.a.name : ch.b.name} gagne !`;
  $('#verdict-sub').textContent = `${ch.a.name} ${totalA}/${max}  —  ${ch.b.name} ${totalB}/${max}`;
  $('#btn-verdict-share').onclick = () => showShare('Envoyer le résultat',
    'Envoie ce lien (ou ce code) à ton adversaire pour qu\'il voie le verdict.');

  const cols = $('#verdict-cols');
  cols.innerHTML = '';
  const players = [
    { p: ch.a, notes: ch.rB, total: totalA, win: totalA > totalB },
    { p: ch.b, notes: ch.rA, total: totalB, win: totalB > totalA },
  ];
  for (const { p, notes, total, win } of players) {
    const col = el('div', 'verdict-col' + (win ? ' winner' : ''));
    col.appendChild(el('div', 'verdict-head',
      `<span class="verdict-name">${win ? '🏆 ' : ''}${esc(p.name)}</span><span class="score-big">${total}<small>/${max}</small></span>`));
    for (const [i, shot] of p.shots.entries()) {
      const card = el('div', 'result-card');
      const canvas = await photoCanvas(shot);
      card.appendChild(canvas);
      const note = notes ? notes[i] : '–';
      const body = el('div', 'body', `<div class="title-row"><b>${esc(shot.city)}</b><span class="pts">${note}<small>/10</small></span></div>`);
      const dl = el('button', 'btn small', 'Télécharger');
      dl.addEventListener('click', () => downloadCanvas(canvas, `superspot-duel-${p.name}-${i + 1}.png`));
      body.appendChild(dl);
      card.appendChild(body);
      col.appendChild(card);
    }
    cols.appendChild(col);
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
function bind() {
  $('#btn-shutter').addEventListener('click', pressShutter);
  $('#btn-zoom-in').addEventListener('click', () => setZoom(getZoom() + 0.5));
  $('#btn-zoom-out').addEventListener('click', () => setZoom(getZoom() - 0.5));
  $('#btn-travel').addEventListener('click', openTravel);
  $('#btn-travel-close').addEventListener('click', () => closeModal('#modal-travel'));
  $('#btn-develop').addEventListener('click', () => {
    if (state.shots.length < MAX_SHOTS && !confirm(`Il te reste ${MAX_SHOTS - state.shots.length} photo(s). Terminer la séance ?`)) return;
    goToSelection();
  });
  $('#btn-to-edit').addEventListener('click', goToEdit);
  $('#btn-to-results').addEventListener('click', finishEditing);
  $('#btn-replay').addEventListener('click', goHome);
  $('#btn-challenge').addEventListener('click', createChallenge);
  $('#btn-share-close').addEventListener('click', () => {
    closeModal('#modal-share');
    // B vient d'envoyer ses photos : sa partie est terminée
    if ($('#screen-duel').classList.contains('active')) goHome();
  });
  $('#btn-open-code').addEventListener('click', () => openCode($('#code-input').value));
  $('#btn-duel-validate').addEventListener('click', validateRating);
  $('#btn-next-here').addEventListener('click', () => { closeModal('#modal-next'); startRating('A'); });
  $('#btn-next-send').addEventListener('click', () => {
    closeModal('#modal-next');
    showShare(`Envoyer à ${state.challenge.a.name}`,
      `Envoie ce lien (ou ce code) à ${state.challenge.a.name} : il verra tes photos, les notera, et découvrira le verdict.`);
  });
  $('#btn-verdict-new').addEventListener('click', goHome);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal('#modal-travel'); closeModal('#modal-share'); setAiming(false); }
    if (!$('#screen-game').classList.contains('active')) return;
    if (anyModalOpen()) return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) pressShutter(); }
  });
}

initHome();
bind();

// Lien de défi ouvert directement (…/index.html#defi=…)
function openCodeFromHash() {
  if (!location.hash.startsWith('#defi=')) return;
  const raw = location.hash;
  history.replaceState(null, '', location.pathname + location.search);
  closeModal('#modal-share');
  openCode(raw);
}
addEventListener('hashchange', openCodeFromHash);
openCodeFromHash();
