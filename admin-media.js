// =====================================================================
//  SUPERSPOT — mode administrateur : images, pictos et médiathèque
//  Remplacer une image du site (logo, voitures, fonds d'écran, drapeaux, pictos du menu…)
//  par une image importée ou par une autre image du site, pour tous les joueurs.
//  Stockage gratuit dans Firestore (sans Firebase Storage, qui demande un forfait payant) :
//    media/{id}  = une image importée (data URL compressée en WebP, < 1 Mo) + miniature
//    site/images = table des remplacements { clé d'origine : 'img/…' | 'media:{id}' }
//  Clé d'origine : chemin de l'image (« img/bg-0.webp ») ou « svg:#i-duel » pour un picto du menu.
//  Le remplacement vaut partout où l'image est utilisée (balise <img>, fond CSS, style en ligne).
// =====================================================================
(function () {
  const PROJECT = 'superspot-a47e3';
  const API_KEY = 'AIzaSyAXcJ2_w9yZ0KAmM3SHOL6GwDECbidsvKo';
  const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/`;
  const MAP_KEY = 'superspot.images';
  // images livrées avec le site (pour la médiathèque)
  const SITE_IMAGES = [
    'img/logo-superspot.webp',
    ...['maybach', 'lambo', 'ferrari', 'bugatti', 'koenig', 'rolls', 'tractor', 'caravan'].flatMap((c) => [`img/car-${c}.webp`, `img/car-${c}-tuned.webp`]),
    ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [`img/bg-${i}.webp`, `img/bg-${i}-sm.webp`]),
    'img/car-pagani.webp', 'img/car-pagani-tuned.webp', 'img/bg-8.webp', 'img/bg-8-sm.webp',
    'img/car-porsche911.webp', 'img/car-porsche911-tuned.webp', 'img/bg-9.webp', 'img/bg-9-sm.webp',
    'img/car-clio3.webp', 'img/car-clio3-tuned.webp', 'img/bg-10.webp', 'img/bg-10-sm.webp',
    'img/car-c3.webp', 'img/car-c3-tuned.webp', 'img/bg-11.webp', 'img/bg-11-sm.webp',
    'img/car-lfa.webp', 'img/car-lfa-tuned.webp', 'img/bg-12.webp', 'img/bg-12-sm.webp',
    'img/car-sprinter.webp', 'img/car-sprinter-tuned.webp', 'img/bg-13.webp', 'img/bg-13-sm.webp',
    'img/car-m4.webp', 'img/car-m4-tuned.webp', 'img/bg-18.webp', 'img/bg-18-sm.webp',
    'img/car-forklift.webp', 'img/car-forklift-tuned.webp', 'img/bg-14.webp', 'img/bg-14-sm.webp',
    'img/car-bus.webp', 'img/car-bus-tuned.webp', 'img/bg-15.webp', 'img/bg-15-sm.webp',
    'img/car-golf.webp', 'img/car-golf-tuned.webp', 'img/bg-16.webp', 'img/bg-16-sm.webp',
    'img/car-tuktuk.webp', 'img/car-tuktuk-tuned.webp', 'img/bg-17.webp', 'img/bg-17-sm.webp',
    'img/eu-stars.svg', 'img/mc-badge.svg',
    ...['fr', 'us', 'es', 'de', 'ru', 'cn'].map((c) => `img/flags/${c}.svg`),
  ];
  const SITE_URL = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');

  let map = {};
  try { map = JSON.parse(localStorage.getItem(MAP_KEY) || '{}') || {}; } catch (e) { map = {}; }
  const urls = {}; // 'media:id' → URL utilisable (blob:)
  const rev = {};  // URL de remplacement (normalisée) → clé d'origine, pour modifier à nouveau un fond

  // ---------- Firestore ----------
  const get = (path) => fetch(`${DOCS}${path}${path.includes('?') ? '&' : '?'}key=${API_KEY}`);
  async function patch(path, fields, token) {
    const mask = Object.keys(fields).map((f) => 'updateMask.fieldPaths=' + f).join('&');
    const r = await fetch(`${DOCS}${path}?${mask}`, {
      method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
    });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      throw new Error(/PERMISSION_DENIED/.test(t) ? 'Refusé par Firestore : vérifie les règles (media et site/images).' : /exceeds the maximum|too large/i.test(t) ? 'Image trop lourde, même compressée.' : `Erreur Firestore ${r.status}`);
    }
    return r.json();
  }
  const str = (d, f) => d && d.fields && d.fields[f] && d.fields[f].stringValue;

  // ---------- Remplacement des images (tous les joueurs) ----------
  const norm = (u) => {
    if (!u) return '';
    let s = String(u).trim().replace(/^url\(|\)$/g, '').replace(/^["']|["']$/g, '').split(/[?#]/)[0];
    if (s.startsWith(SITE_URL)) s = s.slice(SITE_URL.length);
    return s.replace(/^\.\//, '');
  };
  async function resolve(ref) {
    if (!ref) return null;
    if (!ref.startsWith('media:')) return ref;
    if (urls[ref]) return urls[ref];
    const id = ref.slice(6);
    let data = null;
    try { const c = await caches.open('superspot-media'); const hit = await c.match(`/media/${id}`); if (hit) data = await hit.text(); } catch (e) { /* pas de cache */ }
    if (!data) {
      const r = await get(`media/${id}`);
      if (!r.ok) return null;
      data = str(await r.json(), 'data');
      if (!data) return null;
      try { const c = await caches.open('superspot-media'); await c.put(`/media/${id}`, new Response(data)); } catch (e) { /* pas de cache */ }
    }
    const blob = await (await fetch(data)).blob();
    urls[ref] = URL.createObjectURL(blob);
    return urls[ref];
  }
  const keyOfSvg = (svg) => { const u = svg.querySelector('use'); const h = u && (u.getAttribute('href') || u.getAttribute('xlink:href')); return h ? 'svg:' + h : null; };

  let styleEl = null, cssDone = {};
  async function applyAll(root = document) {
    // <img>
    root.querySelectorAll('img').forEach(async (im) => {
      // le jeu a pu changer l'image entre-temps : on repart de sa nouvelle source
      if (im.dataset.admOrig && im.getAttribute('src') !== im.dataset.admUrl) { delete im.dataset.admOrig; delete im.dataset.admUrl; }
      const orig = im.dataset.admOrig || norm(im.getAttribute('src'));
      if (!orig) return;
      if (map[orig]) {
        const u = await resolve(map[orig]);
        if (!u) return;
        im.dataset.admOrig = orig; im.dataset.admUrl = u;
        if (im.getAttribute('src') !== u) { im.removeAttribute('srcset'); im.setAttribute('src', u); }
      } else if (im.dataset.admOrig) { const o = im.dataset.admOrig; delete im.dataset.admOrig; delete im.dataset.admUrl; im.setAttribute('src', o); }
    });
    // pictos du menu (<svg><use href="#i-…">)
    root.querySelectorAll('svg').forEach(async (svg) => {
      const k = svg.dataset.admKey || keyOfSvg(svg);
      if (!k) return;
      if (map[k]) {
        const u = await resolve(map[k]);
        if (!u) return;
        if (!svg.dataset.admKey) { svg.dataset.admKey = k; svg.dataset.admHtml = svg.innerHTML; }
        svg.innerHTML = `<image href="${u}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="xMidYMid meet"/>`;
      } else if (svg.dataset.admKey) { svg.innerHTML = svg.dataset.admHtml; delete svg.dataset.admKey; delete svg.dataset.admHtml; }
    });
    // styles en ligne (--car:url(img/…))
    root.querySelectorAll('[style*="url("]').forEach(async (el) => {
      const now = el.getAttribute('style');
      if (!el.dataset.admStyle || now !== el.dataset.admDone) el.dataset.admStyle = now; // style changé par le jeu
      let s = el.dataset.admStyle;
      for (const m of s.matchAll(/url\(([^)]+)\)/g)) { const k = norm(m[1]); if (map[k]) { const u = await resolve(map[k]); if (u) { rev[norm(u)] = k; s = s.split(m[0]).join(`url("${u}")`); } } }
      el.dataset.admDone = s;
      if (el.getAttribute('style') !== s) el.setAttribute('style', s);
    });
    // fonds définis dans la feuille de style : règles de remplacement ajoutées à la fin
    if (root !== document) return;
    const sig = JSON.stringify(map);
    if (cssDone.sig === sig) return;
    cssDone.sig = sig;
    const out = [];
    for (const sh of document.styleSheets) {
      let rules;
      try { rules = sh.cssRules; } catch (e) { continue; }
      collect(rules, out, '');
    }
    const css = (await Promise.all(out.map(async ([sel, prop, val, media]) => {
      let v = val;
      for (const m of val.matchAll(/url\(([^)]+)\)/g)) { const k = norm(m[1]); if (map[k]) { const u = await resolve(map[k]); if (u) { rev[norm(u)] = k; v = v.split(m[0]).join(`url("${u}")`); } } }
      if (v === val) return '';
      const r = `${sel}{${prop}:${v} !important}`;
      return media ? `@media ${media}{${r}}` : r;
    }))).filter(Boolean).join('\n');
    if (!styleEl) { styleEl = document.createElement('style'); styleEl.id = 'adm-images'; document.head.appendChild(styleEl); }
    styleEl.textContent = css;
  }
  function collect(rules, out, media) {
    for (const r of rules) {
      if (r.cssRules && r.media) { collect(r.cssRules, out, r.media.mediaText); continue; }
      if (!r.style || !r.selectorText || r.parentStyleSheet && r.parentStyleSheet.ownerNode && r.parentStyleSheet.ownerNode.id === 'adm-images') continue;
      for (let i = 0; i < r.style.length; i++) {
        const p = r.style[i], v = r.style.getPropertyValue(p);
        if (/url\((?!["']?data:)/.test(v)) out.push([r.selectorText, p, v, media]);
      }
    }
  }
  function setMap(next) {
    map = next || {};
    try { localStorage.setItem(MAP_KEY, JSON.stringify(map)); } catch (e) { /* plein */ }
    applyAll();
  }
  async function load() {
    try {
      const r = await get('site/images');
      if (r.status === 404) { if (Object.keys(map).length) setMap({}); return; }
      if (!r.ok) return;
      const s = str(await r.json(), 'data');
      const next = s ? JSON.parse(s) : {};
      if (JSON.stringify(next) !== JSON.stringify(map)) setMap(next);
    } catch (e) { /* hors ligne */ }
  }
  // les écrans du jeu ajoutent des images au fil de l'eau
  let pending = false;
  new MutationObserver((muts) => {
    if (!Object.keys(map).length || pending) return;
    const hit = muts.some((m) => m.type === 'attributes'
      ? !(m.target.closest && m.target.closest('.adm-ui'))
      : [...m.addedNodes].some((n) => n.nodeType === 1 && !(n.closest && n.closest('.adm-ui'))));
    if (!hit) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; applyAll(document.body); });
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style'] });

  // ---------- Compression d'une image importée ----------
  const blobToData = (b) => new Promise((ok, ko) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = ko; f.readAsDataURL(b); });
  async function compress(file, max, limit) {
    if (file.type === 'image/svg+xml') {
      if (file.size > limit) throw new Error('Fichier SVG trop lourd (700 Ko maximum).');
      return { data: await blobToData(file), w: 0, h: 0 };
    }
    const bmp = await createImageBitmap(file);
    let scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    for (let tries = 0; tries < 8; tries++) {
      const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(bmp, 0, 0, w, h);
      for (const q of [0.9, 0.8, 0.7, 0.6]) {
        const b = await new Promise((ok) => c.toBlob(ok, 'image/webp', q));
        if (b && b.size <= limit) return { data: await blobToData(b), w, h };
      }
      scale *= 0.75;
    }
    throw new Error('Image trop lourde, même compressée.');
  }

  // ---------- Interface administrateur ----------
  let box = null, target = null, token = null, mediaList = null;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function build() {
    if (box) return;
    box = document.createElement('div');
    box.className = 'adm-media adm-ui';
    box.setAttribute('translate', 'no');
    box.hidden = true;
    box.innerHTML = `
      <div class="adm-media-card">
        <div class="adm-head"><span class="adm-title">Médiathèque</span><button type="button" class="adm-x" data-a="close" aria-label="Fermer">✕</button></div>
        <div class="adm-cur" hidden><div class="adm-thumb big"></div><div><p class="adm-curname"></p><p class="adm-hint">Choisis une image ci-dessous ou importe la tienne. Elle remplacera celle-ci partout sur le site, pour tous les joueurs.</p></div></div>
        <div class="adm-tools">
          <label class="btn primary adm-up">Importer une image<input type="file" accept="image/*" hidden></label>
          <button type="button" class="btn ghost" data-a="restore" hidden>Image d'origine</button>
        </div>
        <p class="adm-msg" aria-live="polite"></p>
        <h4>Tes images importées</h4><div class="adm-grid" data-g="media"><p class="adm-hint">Chargement…</p></div>
        <h4>Pictos du site</h4><div class="adm-grid" data-g="icons"></div>
        <h4>Images du site</h4><div class="adm-grid" data-g="site"></div>
      </div>`;
    document.body.appendChild(box);
    box.addEventListener('click', onBoxClick);
    box.querySelector('input[type=file]').addEventListener('change', onUpload);
  }
  const msg = (t) => { box.querySelector('.adm-msg').textContent = t || ''; };
  function tile(ref, label, preview, extra = '') {
    return `<div class="adm-tile" data-ref="${esc(ref)}" title="${esc(label)}">
      <div class="adm-thumb">${preview}</div><span class="adm-name">${esc(label)}</span>
      <div class="adm-acts">${target ? '<button type="button" data-a="use">Utiliser</button>' : ''}<button type="button" data-a="dl">Télécharger</button>${extra}</div></div>`;
  }
  const iconSvg = (id) => `<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${(document.getElementById(id) || { innerHTML: '' }).innerHTML}</svg>`;
  async function fill() {
    const gIcons = box.querySelector('[data-g=icons]'), gSite = box.querySelector('[data-g=site]'), gMedia = box.querySelector('[data-g=media]');
    gIcons.innerHTML = [...document.querySelectorAll('svg symbol[id^="i-"]')].map((s) => tile('svg:#' + s.id, s.id.slice(2), iconSvg(s.id))).join('');
    gSite.innerHTML = SITE_IMAGES.map((p) => tile(p, p.replace(/^img\//, ''), `<img src="${p}" alt="" loading="lazy">`)).join('');
    // images importées : liste sans les données complètes, puis miniatures
    try {
      if (!mediaList) {
        const r = await get('media?pageSize=200&mask.fieldPaths=name&mask.fieldPaths=thumb&mask.fieldPaths=created');
        const d = r.ok ? await r.json() : {};
        mediaList = (d.documents || []).map((x) => ({ id: x.name.split('/').pop(), name: str(x, 'name') || 'image', thumb: str(x, 'thumb') || '', created: (x.fields && x.fields.created && x.fields.created.timestampValue) || '' }))
          .sort((a, b) => (b.created > a.created ? 1 : -1));
      }
      gMedia.innerHTML = mediaList.length ? mediaList.map((m) => tile('media:' + m.id, m.name, m.thumb ? `<img src="${m.thumb}" alt="">` : '')).join('') : '<p class="adm-hint">Aucune image importée pour l’instant.</p>';
    } catch (e) { gMedia.innerHTML = '<p class="adm-hint">Liste indisponible.</p>'; }
  }
  async function open(t) {
    build();
    target = t || null;
    box.querySelector('.adm-title').textContent = target ? 'Changer l’image' : 'Médiathèque';
    const cur = box.querySelector('.adm-cur');
    cur.hidden = !target;
    box.querySelector('[data-a=restore]').hidden = !(target && map[target.key]);
    if (target) {
      box.querySelector('.adm-curname').textContent = target.key.startsWith('svg:') ? `Picto « ${target.key.slice(7)} »` : target.key;
      box.querySelector('.adm-cur .adm-thumb').innerHTML = target.key.startsWith('svg:') ? iconSvg(target.key.slice(5)) : `<img src="${target.key}" alt="">`;
    }
    msg('');
    box.hidden = false;
    await fill();
  }
  function close() { if (box) box.hidden = true; target = null; }

  async function download(ref, name) {
    let href, file = name;
    if (ref.startsWith('svg:')) {
      const sym = document.getElementById(ref.slice(5));
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${sym.getAttribute('viewBox') || '0 0 24 24'}" width="96" height="96" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${sym.innerHTML}</svg>`;
      href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      file = ref.slice(7) + '.svg';
    } else {
      href = await resolve(ref);
      if (ref.startsWith('media:')) file = (name || 'image').replace(/\.[a-z0-9]+$/i, '') + '.webp';
      else file = ref.split('/').pop();
    }
    const a = document.createElement('a'); a.href = href; a.download = file; document.body.appendChild(a); a.click(); a.remove();
  }
  async function saveMap(next) {
    token = await window.CLOUD.user.getIdToken();
    await patch('site/images', { data: { stringValue: JSON.stringify(next) }, updated: { timestampValue: new Date().toISOString() } }, token);
    setMap(next);
  }
  async function useRef(ref) {
    if (!target) return;
    if (ref === target.key) return restore();
    msg('Enregistrement…');
    try {
      await saveMap({ ...map, [target.key]: ref });
      if (typeof toast === 'function') toast('Image remplacée pour tous les joueurs.', 2500);
      close();
    } catch (e) { msg(e.message); }
  }
  async function restore() {
    if (!target) return;
    const next = { ...map }; delete next[target.key];
    msg('Enregistrement…');
    try { await saveMap(next); if (typeof toast === 'function') toast('Image d’origine rétablie.', 2500); close(); } catch (e) { msg(e.message); }
  }
  async function onUpload(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!/^image\//.test(f.type)) return msg('Ce fichier n’est pas une image.');
    msg('Compression…');
    try {
      const full = await compress(f, 1600, 700 * 1024);
      const th = f.type === 'image/svg+xml' ? full : await compress(f, 200, 40 * 1024);
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      msg('Envoi…');
      token = await window.CLOUD.user.getIdToken();
      await patch(`media/${id}`, { name: { stringValue: f.name.slice(0, 80) }, data: { stringValue: full.data }, thumb: { stringValue: th.data }, w: { integerValue: String(full.w) }, h: { integerValue: String(full.h) }, created: { timestampValue: new Date().toISOString() } }, token);
      mediaList = null;
      if (target) return useRef('media:' + id);
      msg('Image ajoutée à la médiathèque.');
      fill();
    } catch (err) { msg(err.message || 'Import impossible.'); }
  }
  function onBoxClick(e) {
    if (e.target === box) return close();
    const a = e.target.closest('[data-a]');
    if (!a) return;
    const t = a.closest('.adm-tile');
    const ref = t && t.dataset.ref;
    if (a.dataset.a === 'close') close();
    else if (a.dataset.a === 'restore') restore();
    else if (a.dataset.a === 'use') useRef(ref);
    else if (a.dataset.a === 'dl') download(ref, t.title).catch(() => msg('Téléchargement impossible.'));
  }

  // élément cliqué en mode édition → image à remplacer (ou null si c'est du texte)
  function imageKeyAt(el) {
    if (!el || !el.closest) return null;
    const svg = el.closest('svg');
    if (svg) { const k = svg.dataset.admKey || keyOfSvg(svg); if (k) return { key: k, el: svg }; }
    const im = el.closest('img');
    if (im) { const k = im.dataset.admOrig || norm(im.getAttribute('src') || im.dataset.src); if (k && !/^(blob|data):/.test(k)) return { key: k, el: im }; }
    // élément avec une image de fond (seulement s'il n'y a pas de texte directement dedans)
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) return null;
    for (let x = el, i = 0; x && i < 3; x = x.parentElement, i++) {
      const s = x.getAttribute && x.getAttribute('style');
      const inline = s && /url\(([^)]+)\)/.exec(s);
      const bg = getComputedStyle(x).backgroundImage;
      const m = (inline && inline[1]) || (/url\(/.test(bg) && !/data:/.test(bg) ? bg : '');
      if (m) {
        let k = norm(/url\(([^)]+)\)/.exec(m) ? /url\(([^)]+)\)/.exec(m)[1] : m);
        if (rev[k]) k = rev[k];
        if (k && /^img\//.test(k)) return { key: k, el: x };
      }
    }
    return null;
  }
  window.MEDIA = { load, apply: applyAll, open, imageKeyAt, close };
  document.addEventListener('DOMContentLoaded', () => { if (Object.keys(map).length) applyAll(); load(); });
})();
