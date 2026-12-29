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
  const diagnostics = document.getElementById('ai-diagnostics');
  const report = document.getElementById('ai-report');
  let updating = false;
  async function displayStats() {
    if (!isAdmin() || !diagnostics.open || !diagnostics.closest('.modal.open') || updating) return;
    updating = true;
    try {
      const key = state.geminiKey || localStorage.getItem(GEMINI_KEY_STORAGE) || state.key || localStorage.getItem(KEY_STORAGE);
      const rows = key ? await GeminiQuota.stats([...GEMINI_FAST_MODELS, ...GEMINI_BACKUP_MODELS, ...GEMINI_MODELS], key) : [];
      if (!isAdmin()) return;
      const lines = [];
      const last = lastIdentification;
      if (last) {
        const duration = ms => (ms / 1000).toLocaleString('fr-FR',{maximumFractionDigits:2}) + ' s';
        lines.push('Dernière identification · ' + last.model + (last.cached ? ' (cache)' : ''));
        lines.push((last.previewMs != null ? 'Aperçu ' + duration(last.previewMs) + ' · ' : '') +
          'Résultat ' + duration(last.ms) + (last.confidence != null ? ' · Confiance estimée ' + Math.round(100*last.confidence) + ' %' : ''));
      } else lines.push('Aucune identification pendant cette session.');
      lines.push('Appels Gemini tentés dans ce navigateur depuis minuit, heure du Pacifique, jury inclus.');
      for (const row of rows) {
        const left = Math.max(0, Math.ceil((row.until-Date.now())/1000));
        const timer = [Math.floor(left/3600), Math.floor(left/60)%60, left%60].map(n=>String(n).padStart(2,'0')).join(':');
        lines.push(row.model + ' · ' + row.count + (left ? ' · quota ' + (row.daily ? 'journalier' : 'temporaire') + ' · reprise dans ' + timer : ''));
      }
      if (!key) lines.push('Aucune clé enregistrée.');
      report.replaceChildren(...lines.map(text => {
        const line = document.createElement('div');
        line.style.marginTop = '6px';
        line.style.overflowWrap = 'anywhere';
        line.textContent = text;
        return line;
      }));
    } finally { updating = false; }
  }
  diagnostics.addEventListener('toggle',displayStats);
  setInterval(displayStats,1000);

  function render() {
    const show = isAdmin();
    diagnostics.hidden = !show;
    if (!show) { diagnostics.open = false; report.replaceChildren(); }
    // Tous les modes utilisent les mêmes écrans de partie, y compris les reprises.
    const screen = document.body.dataset.screen;
    const showTools = show && (!screen || screen === 'screen-home' || screen === 'screen-cardex');
    if (!showTools && on) return toggle(false);
    if (!pill) { if (showTools) build(); return; }
    pill.hidden = !showTools;
    lib.hidden = !showTools || !on;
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
    // case d'une fiche technique : correction propre à ce champ de cette fiche
    const td = e.target.closest('td[data-spec-key]');
    if (td) { openSpec(td); return; }
    const node = textAt(e);
    if (!node) return;
    open(node);
  }
  // bloc (paragraphe…) qui contient le texte : on édite tout le bloc, y compris les mots en couleur (<b>, <span>…)
  const isInline = (el) => getComputedStyle(el).display.startsWith('inline');
  function blockOf(node) {
    let el = node.parentElement;
    while (el && el !== document.body && isInline(el)) el = el.parentElement;
    return el;
  }
  function partsOf(node) {
    const blk = blockOf(node);
    if (!blk || blk === document.body) return [{ node, hi: false }];
    const w = document.createTreeWalker(blk, NodeFilter.SHOW_TEXT);
    const list = [];
    for (let x = w.nextNode(); x; x = w.nextNode()) {
      if (!x.data.trim() || blockOf(x) !== blk || x.parentElement.closest('script,style,textarea,input,select,[translate="no"]')) continue;
      list.push({ node: x, hi: x.parentElement !== blk });
    }
    return list.length && list.length <= 12 && list.some((p) => p.node === node) ? list : [{ node, hi: false }];
  }
  const norm = (v) => v.trim().replace(/\s+/g, ' ');
  // ---------- Fiches techniques : un champ d'une fiche (all._specs[fiche][champ], toutes langues) ----------
  function editorMode(spec) {
    ui.querySelector('.adm-head').textContent = spec ? 'Corriger la fiche technique' : 'Modifier le texte';
    ui.querySelector('.adm-align').hidden = !!spec;
    ui.querySelector('textarea').rows = spec ? 6 : 3;
  }
  function openSpec(td) {
    const key = td.dataset.specKey, row = td.dataset.specRow;
    const orig = ((window.SPEC_ORIG || {})[key] || {})[row];
    if (orig == null) return;
    const fixed = all._specs && all._specs[key] && all._specs[key][row];
    // texte ajouté à l'affichage (« dernière génération : ») : montré dans l'éditeur, retiré à l'enregistrement
    const pre = td.dataset.specPre || '';
    cur = { spec: { key, row, orig, pre } };
    editorMode(true);
    ui.querySelector('.adm-orig').textContent = `Fiche ${key} · ${row}` + (fixed != null ? ` · d'origine : « ${orig.replace(/\n/g, ' / ')} »` : '');
    ui.querySelector('.adm-msg').textContent = 'Une entrée par ligne (Maj + Entrée pour aller à la ligne). La correction vaut pour toutes les langues.';
    const ta = ui.querySelector('textarea');
    ta.value = pre + (fixed != null ? fixed : orig);
    ta.style.textAlign = '';
    ui.hidden = false;
    document.querySelectorAll('.adm-target').forEach((x) => x.classList.remove('adm-target'));
    td.classList.add('adm-target');
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight + 4, window.innerHeight * 0.4) + 'px';
    ta.focus();
  }
  async function actSpec(a) {
    const msg = ui.querySelector('.adm-msg');
    const { key, row, orig, pre } = cur.spec;
    let val = a === 'reset' ? orig : ui.querySelector('textarea').value.split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).filter(Boolean).join('\n');
    if (pre && val.startsWith(pre.trim())) val = val.slice(pre.trim().length).trim();
    if (!val) { msg.textContent = 'Le champ ne peut pas être vide.'; return; }
    const prev = JSON.stringify(all);
    all._specs = all._specs || {};
    all._specs[key] = all._specs[key] || {};
    if (val === orig) delete all._specs[key][row]; else all._specs[key][row] = val;
    if (!Object.keys(all._specs[key]).length) delete all._specs[key];
    if (!Object.keys(all._specs).length) delete all._specs;
    msg.textContent = 'Enregistrement…';
    try {
      await save();
      window.TEXTS_SET(all);
      close();
      if (window.refreshSpecs) window.refreshSpecs();
      if (typeof toast === 'function') toast(val === orig ? 'Valeur d’origine rétablie.' : 'Fiche corrigée pour tous les joueurs.', 2500);
    } catch (e) {
      all = JSON.parse(prev);
      msg.textContent = e.message || 'Enregistrement impossible.';
    }
  }
  function open(node) {
    editorMode(false);
    const parts = partsOf(node).map((p) => {
      const shown = norm(p.node.data);
      return { ...p, shown, key: window.TEXT_ORIGIN(shown) };
    });
    const multi = parts.length > 1;
    const key = parts[0].key;
    cur = { node: parts[0].node, parts, multi, key, align: (window.TEXT_ALIGN && (parts.map((p) => window.TEXT_ALIGN(p.key)).find(Boolean))) || '' };
    cur.align0 = cur.align;
    // texte complet tel qu'affiché : espaces et retours à la ligne d'origine entre les morceaux
    const gap = (x, y) => {
      const r = document.createRange(); r.setStartAfter(x.node); r.setEndBefore(y.node);
      if (r.cloneContents().querySelector('br')) return '\n';
      return /\s$/.test(x.node.data) || /^\s/.test(y.node.data) || /\s/.test(r.toString()) ? ' ' : '';
    };
    const wrap = (p, v) => (p.hi ? '[' + v + ']' : v);
    const joinAll = (f) => parts.map((p, i) => (i ? gap(parts[i - 1], p) : '') + wrap(p, f(p))).join('');
    const orig = multi ? joinAll((p) => p.key) : key;
    const shownAll = multi ? joinAll((p) => p.shown) : parts[0].shown;
    const info = [];
    if (orig !== shownAll) info.push(`Texte d'origine : « ${orig} »`);
    else if (lang !== 'fr') info.push(`Langue : ${lang.toUpperCase()} (la modification ne vaut que pour cette langue)`);
    ui.querySelector('.adm-orig').textContent = info.join(' ');
    const warn = [];
    if (multi) warn.push('Les passages entre [crochets] sont en couleur : garde les crochets (tu peux changer le texte dedans).');
    if (parts.some((p) => /\d/.test(p.key))) warn.push('Si un nombre de ce texte change en jeu, la modification ne s’appliquera que tant que le nombre reste le même.');
    ui.querySelector('.adm-msg').textContent = warn.join(' ');
    const ta = ui.querySelector('textarea');
    ta.value = shownAll;
    ui.hidden = false;
    showAlign();
    document.querySelectorAll('.adm-target').forEach((x) => x.classList.remove('adm-target'));
    const blk = multi ? blockOf(parts[0].node) : node.parentElement;
    blk && blk.classList.add('adm-target');
    // hauteur ajustée au texte complet
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight + 4, window.innerHeight * 0.4) + 'px';
    ta.focus(); ta.select();
  }
  // texte saisi → un texte par morceau (les [crochets] délimitent les passages en couleur)
  function splitParts(v) {
    const out = [];
    const re = /\[([^\[\]]*)\]/g;
    let i = 0, m;
    while ((m = re.exec(v))) {
      const before = norm(v.slice(i, m.index));
      if (before) out.push({ hi: false, v: before });
      out.push({ hi: true, v: norm(m[1]) });
      i = re.lastIndex;
    }
    const rest = norm(v.slice(i));
    if (rest) out.push({ hi: false, v: rest });
    return out;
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
    if (cur.spec) return actSpec(a);
    const msg = ui.querySelector('.adm-msg');
    const parts = cur.parts;
    let vals;
    if (a === 'reset') vals = parts.map((p) => p.key);
    else if (!cur.multi) vals = [norm(ui.querySelector('textarea').value)];
    else {
      const seg = splitParts(ui.querySelector('textarea').value);
      if (seg.length !== parts.length || seg.some((x, i) => x.hi !== parts[i].hi)) {
        msg.textContent = 'Garde le même découpage : ' + parts.filter((p) => p.hi).length + ' passage(s) en couleur entre [crochets], à la même place.';
        return;
      }
      vals = seg.map((x) => x.v);
    }
    if (vals.some((v) => !v)) { msg.textContent = 'Le texte ne peut pas être vide.'; return; }
    const prev = JSON.stringify(all);
    all[lang] = all[lang] || {};
    parts.forEach((p, i) => { if (vals[i] === p.key) delete all[lang][p.key]; else all[lang][p.key] = vals[i]; });
    if (!Object.keys(all[lang]).length) delete all[lang];
    // alignement : rangé à part (all._align[langue][texte d'origine du 1er morceau]) ; « Texte d'origine » le remet par défaut
    const al = a === 'reset' ? '' : cur.align;
    all._align = all._align || {};
    all._align[lang] = all._align[lang] || {};
    parts.forEach((p) => delete all._align[lang][p.key]);
    if (al) all._align[lang][cur.key] = al;
    if (!Object.keys(all._align[lang]).length) delete all._align[lang];
    if (!Object.keys(all._align).length) delete all._align;
    msg.textContent = 'Enregistrement…';
    try {
      await save();
      document.querySelectorAll('.adm-target').forEach((x) => x.classList.remove('adm-target'));
      // on remet le texte d'origine puis on laisse i18n.js appliquer la nouvelle version
      parts.forEach((p) => { const n = p.node; n.data = n.data.match(/^\s*/)[0] + p.key + n.data.match(/\s*$/)[0]; });
      const back = parts.every((p, i) => vals[i] === p.key);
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
    new MutationObserver(render).observe(document.body, { attributeFilter: ['data-screen'] });
    document.addEventListener('click', onClick, true);
    // l'état de connexion arrive après le chargement de Firebase (et peut changer) : vérification régulière
    setInterval(() => { const u = user(); if (!u ? admin || pill : adminOf !== u.uid) { if (!u) { admin = false; adminOf = null; render(); } else checkAdmin(); } }, 1500);
  });
})();
