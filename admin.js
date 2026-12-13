// =====================================================================
//  SUPERSPOT — mode administrateur : modifier les textes du jeu sans toucher au code
//  Les textes modifiés sont rangés dans Firestore (document site/texts), lisibles par tous,
//  modifiables seulement par les comptes administrateurs. La liste des administrateurs n'est PAS ici
//  (le code est public) : elle est dans les règles Firestore (privées). Pour savoir si le joueur
//  connecté est administrateur, on lit site/admin : Firestore ne l'autorise qu'aux administrateurs.
//  Ils s'appliquent par-dessus le texte d'origine (et la traduction) grâce à i18n.js.
//  Limite : un texte qui contient un nombre qui change (XP, chrono…) ne peut pas être modifié ici.
// =====================================================================
(function () {
  const PROJECT = 'superspot-a47e3';
  const API_KEY = 'AIzaSyAXcJ2_w9yZ0KAmM3SHOL6GwDECbidsvKo';
  const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/site/`;
  const URL = BASE + 'texts';
  const lang = window.LANG || 'fr';
  let all = {};
  try { all = JSON.parse(localStorage.getItem('superspot.texts') || '{}') || {}; } catch (e) { all = {}; }

  // ---------- Lecture (tous les joueurs) ----------
  async function load() {
    try {
      const r = await fetch(`${URL}?key=${API_KEY}`);
      if (r.status === 404) { if (Object.keys(all).length) { all = {}; window.TEXTS_SET(all); } return; }
      if (!r.ok) return; // règles pas encore publiées : on garde la copie locale
      const d = await r.json();
      const s = d && d.fields && d.fields.data && d.fields.data.stringValue;
      const next = s ? JSON.parse(s) : {};
      if (JSON.stringify(next) !== JSON.stringify(all)) { all = next; window.TEXTS_SET(all); }
    } catch (e) { /* hors ligne : copie locale */ }
  }

  // ---------- Écriture (administrateur) ----------
  const user = () => window.CLOUD && window.CLOUD.user;
  let adminOf = null, admin = false, checking = false; // uid vérifié, résultat
  const isAdmin = () => admin && !!user() && user().uid === adminOf;
  // 200 ou 404 = lecture autorisée = administrateur ; 403 = joueur normal
  async function checkAdmin() {
    const u = user();
    if (!u) { admin = false; adminOf = null; return; }
    if (adminOf === u.uid || checking) return;
    checking = true;
    try {
      const r = await fetch(BASE + 'admin', { headers: { Authorization: `Bearer ${await u.getIdToken()}` } });
      admin = r.ok || r.status === 404; adminOf = u.uid;
    } catch (e) { /* réessai au prochain passage */ }
    checking = false;
    render();
  }
  async function save() {
    const token = await user().getIdToken();
    const r = await fetch(`${URL}?updateMask.fieldPaths=data&updateMask.fieldPaths=updated`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { data: { stringValue: JSON.stringify(all) }, updated: { timestampValue: new Date().toISOString() } } }),
    });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      throw new Error(/PERMISSION_DENIED/.test(t) ? 'Refusé par Firestore : vérifie les règles (site/texts).' : `Erreur Firestore ${r.status}`);
    }
  }

  // ---------- Interface : bouton flottant, surlignage, éditeur ----------
  let on = false, cur = null, ui = null, pill = null, lib = null;
  const $ = (s) => document.querySelector(s);
  function build() {
    if (pill) return;
    pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'adm-pill adm-ui';
    pill.setAttribute('translate', 'no');
    pill.addEventListener('click', () => toggle(!on));
    document.body.appendChild(pill);
    lib = document.createElement('button');
    lib.type = 'button';
    lib.className = 'adm-pill adm-lib adm-ui';
    lib.setAttribute('translate', 'no');
    lib.textContent = '🖼️ Médiathèque';
    lib.addEventListener('click', () => window.MEDIA && window.MEDIA.open());
    document.body.appendChild(lib);
    ui = document.createElement('div');
    ui.className = 'adm-editor adm-ui';
    ui.setAttribute('translate', 'no');
    ui.hidden = true;
    ui.innerHTML = `
      <div class="adm-head">Modifier le texte</div>
      <p class="adm-orig"></p>
      <textarea rows="3" spellcheck="true"></textarea>
      <div class="adm-align" role="group" aria-label="Alignement">
        <span>Alignement</span>
        <button type="button" data-al="">Par défaut</button>
        <button type="button" data-al="center">Centrer</button>
        <button type="button" data-al="justify">Justifier</button>
      </div>
      <p class="adm-msg" aria-live="polite"></p>
      <div class="adm-btns">
        <button type="button" class="btn ghost" data-a="reset">Texte d'origine</button>
        <button type="button" class="btn" data-a="cancel">Annuler</button>
        <button type="button" class="btn primary" data-a="save">Enregistrer</button>
      </div>`;
    document.body.appendChild(ui);
    ui.addEventListener('click', (e) => {
      const al = e.target.closest('[data-al]');
      if (al) { if (cur) { cur.align = al.dataset.al; showAlign(); } return; }
      const a = e.target.closest('[data-a]'); if (a) act(a.dataset.a);
    });
    ui.querySelector('textarea').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); act('save'); } if (e.key === 'Escape') act('cancel'); });
    render();
  }
  function render() {
    const show = isAdmin();
    if (!show && on) toggle(false);
    if (!pill) { if (show) build(); return; }
    pill.hidden = !show;
    lib.hidden = !show || !on;
    pill.textContent = on ? '✓ Terminer l’édition' : '✏️ Modifier le site';
    pill.title = 'Mode édition : clic sur un texte ou une image pour le modifier. Astuce PC : Alt + clic marche aussi sans activer ce mode.';
    pill.classList.toggle('on', on);
  }
  function toggle(v) {
    on = v;
    document.body.classList.toggle('adm-editing', on);
    if (!on) close();
    render();
  }

  // texte visé par le clic : le nœud texte exactement sous le pointeur, sinon le seul texte de l'élément
  function textAt(e) {
    let n = null;
    if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(e.clientX, e.clientY); n = p && p.offsetNode; }
    else if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(e.clientX, e.clientY); n = r && r.startContainer; }
    if (n && n.nodeType === 3 && n.data.trim() && e.target.contains(n)) return n;
    const w = document.createTreeWalker(e.target, NodeFilter.SHOW_TEXT);
    const list = [];
    for (let x = w.nextNode(); x; x = w.nextNode()) if (x.data.trim()) list.push(x);
    return list.length ? list[0] : null;
  }
  // mode édition, ou Alt + clic à tout moment (sans quitter l'écran en cours)
  function onClick(e) {
    if (e.target.closest('.adm-ui')) return;
    if (!on && !(e.altKey && isAdmin())) return;
    e.preventDefault(); e.stopPropagation();
    if (!pill) build();
    const img = window.MEDIA && window.MEDIA.imageKeyAt(e.target);
    if (img) { close(); window.MEDIA.open(img); return; }
    if (e.target.closest('input,textarea,select,script,style,[translate="no"]')) return;
    const node = textAt(e);
    if (!node) return;
    open(node);
  }
  function open(node) {
    const shown = node.data.trim().replace(/\s+/g, ' ');
    const key = window.TEXT_ORIGIN(shown);
    cur = { node, key, shown, align: (window.TEXT_ALIGN && window.TEXT_ALIGN(key)) || '' };
    cur.align0 = cur.align;
    ui.querySelector('.adm-orig').textContent = key !== shown ? `Texte d'origine : « ${key} »` : (lang !== 'fr' ? `Langue : ${lang.toUpperCase()} (la modification ne vaut que pour cette langue)` : '');
    ui.querySelector('.adm-msg').textContent = /\d/.test(key) ? 'Attention : si ce texte contient un nombre qui change, la modification ne s’appliquera que tant que le nombre reste le même.' : '';
    const ta = ui.querySelector('textarea');
    ta.value = shown;
    ui.hidden = false;
    showAlign();
    document.querySelectorAll('.adm-target').forEach((x) => x.classList.remove('adm-target'));
    node.parentElement && node.parentElement.classList.add('adm-target');
    ta.focus(); ta.select();
  }
  function showAlign() {
    ui.querySelectorAll('[data-al]').forEach((b) => b.classList.toggle('on', !!cur && b.dataset.al === cur.align));
    const ta = ui.querySelector('textarea');
    ta.style.textAlign = cur && cur.align ? cur.align : '';
  }
  function close() {
    if (ui) ui.hidden = true;
    document.querySelectorAll('.adm-target').forEach((x) => x.classList.remove('adm-target'));
    cur = null;
  }
  async function act(a) {
    if (a === 'cancel' || !cur) return close();
    const msg = ui.querySelector('.adm-msg');
    const val = a === 'reset' ? cur.key : ui.querySelector('textarea').value.trim().replace(/\s+/g, ' ');
    if (!val) { msg.textContent = 'Le texte ne peut pas être vide.'; return; }
    const prev = JSON.stringify(all);
    all[lang] = all[lang] || {};
    if (val === cur.key) delete all[lang][cur.key]; else all[lang][cur.key] = val;
    if (!Object.keys(all[lang]).length) delete all[lang];
    // alignement : rangé à part (all._align[langue][texte d'origine]) ; « Texte d'origine » le remet par défaut
    const al = a === 'reset' ? '' : cur.align;
    all._align = all._align || {};
    all._align[lang] = all._align[lang] || {};
    if (al) all._align[lang][cur.key] = al; else delete all._align[lang][cur.key];
    if (!Object.keys(all._align[lang]).length) delete all._align[lang];
    if (!Object.keys(all._align).length) delete all._align;
    msg.textContent = 'Enregistrement…';
    try {
      await save();
      const n = cur.node;
      // on remet le texte d'origine puis on laisse i18n.js appliquer la nouvelle version
      n.parentElement && n.parentElement.classList.remove('adm-target');
      n.data = n.data.match(/^\s*/)[0] + cur.key + n.data.match(/\s*$/)[0];
      const back = val === cur.key;
      window.TEXTS_SET(all);
      close();
      if (typeof toast === 'function') toast(back ? 'Texte d’origine rétabli.' : 'Texte modifié pour tous les joueurs.', 2500);
    } catch (e) {
      all = JSON.parse(prev);
      msg.textContent = e.message || 'Enregistrement impossible.';
    }
  }

  window.ADMIN = { load, check: checkAdmin };
  document.addEventListener('DOMContentLoaded', () => {
    load();
    document.addEventListener('click', onClick, true);
    // l'état de connexion arrive après le chargement de Firebase (et peut changer) : vérification régulière
    setInterval(() => { const u = user(); if (!u ? admin || pill : adminOf !== u.uid) { if (!u) { admin = false; adminOf = null; render(); } else checkAdmin(); } }, 1500);
  });
})();
