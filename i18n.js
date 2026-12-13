// =====================================================================
//  SUPERSPOT — traduction de l'interface
//  Le français est la langue source : chaque fichier i18n/<langue>.js associe
//  une phrase française à sa traduction ({0}, {1}… = parties variables).
//  Les textes affichés (et les attributs title/placeholder/aria-label/alt) sont
//  traduits à la volée par un MutationObserver : le code du jeu reste en français.
//  Ajouter une phrase : l'ajouter dans chaque i18n/<langue>.js (sinon elle reste en français).
// =====================================================================
(function () {
  const LANGS = [
    ['en', 'English', 'us'], ['fr', 'Français', 'fr'], ['es', 'Español', 'es'],
    ['de', 'Deutsch (Sie)', 'de'], ['ru', 'Русский', 'ru'], ['zh', '简体中文', 'cn'],
  ];
  const KEY = 'superspot.lang';
  const LOCALES = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES', de: 'de-DE', ru: 'ru-RU', zh: 'zh-CN' };
  let lang = null;
  try { lang = localStorage.getItem(KEY); } catch (e) { /* stockage bloqué */ }
  if (!LANGS.some((l) => l[0] === lang)) {
    const pref = [...(navigator.languages || []), navigator.language || ''].map((x) => String(x).slice(0, 2).toLowerCase());
    lang = pref.find((c) => LANGS.some((l) => l[0] === c)) || 'en';
  }
  const D = {};
  let pats = null;
  const cache = new Map();
  const outputs = new Set();
  window.LANG = lang;
  window.LANGS = LANGS;
  window.LOC = LOCALES[lang];
  window.I18N_SET = (obj) => { Object.assign(D, obj); pats = null; cache.clear(); };
  window.setLang = (l) => { try { localStorage.setItem(KEY, l); } catch (e) { /* ignore */ } location.reload(); };
  document.documentElement.lang = lang;

  const esc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  function compile() {
    pats = [];
    for (const k of Object.keys(D)) {
      if (!/\{\d+\}/.test(k)) continue;
      const names = [];
      // Suffixe pluriel français (« modèle{1} ») : ne capture que « s », pour ne pas mal découper deux {n} collés
      const src = esc(k).replace(/(cliché|photo|point|manche|(?<!du )jour|partie|destination|modèle|ligne|contrat|restante|photographiée)?\{(\d+)\}/g, (m, w, n) => { names.push(n); return (w || '') + (w ? '(s?)' : '([\\s\\S]*?)'); });
      pats.push({ k, names, re: new RegExp('^' + src + '$'), w: k.replace(/\{\d+\}/g, '').length });
    }
    pats.sort((a, b) => b.w - a.w);
  }
  const word = (v) => (v != null && D[v.trim()] != null ? v.replace(v.trim(), D[v.trim()]) : v);
  function core(s) {
    if (D[s] != null) return D[s];
    if (!pats) compile();
    for (const p of pats) {
      const m = p.re.exec(s);
      if (!m) continue;
      const r = D[p.k].replace(/\{(\d+)\}/g, (x, n) => { const i = p.names.indexOf(n); return i < 0 ? '' : word(m[i + 1] || ''); });
      // « Voiture blanche » → « white car » : garder la majuscule initiale de la phrase source
      return /^\p{Lu}/u.test(s) && /^\p{Ll}/u.test(r) && /^\{/.test(D[p.k]) ? r[0].toUpperCase() + r.slice(1) : r;
    }
    return null;
  }
  // Textes modifiés par l'administrateur (mode édition, admin.js) : { langue: { texte affiché d'origine: nouveau texte } }
  // Copie locale pour l'affichage immédiat ; admin.js la remplace par la version en ligne.
  const OV_KEY = 'superspot.texts';
  let OV = {};
  let AL = {}; // alignement choisi par l'administrateur : texte d'origine → 'center' | 'justify'
  const REV = new Map(); // nouveau texte → texte d'origine (pour pouvoir le modifier à nouveau)
  try { const a = JSON.parse(localStorage.getItem(OV_KEY) || '{}') || {}; OV = a[lang] || {}; AL = (a._align && a._align[lang]) || {}; } catch (e) { OV = {}; AL = {}; }
  const hasOv = () => Object.keys(OV).length > 0 || Object.keys(AL).length > 0;

  // traduit une chaîne affichée (garde les espaces autour) ; renvoie la chaîne telle quelle si inconnue
  function t(s) {
    if (s == null || (lang === 'fr' && !hasOv())) return s;
    s = String(s);
    if (cache.has(s)) return cache.get(s);
    const lead = s.match(/^\s*/)[0], trail = s.slice(lead.length).match(/\s*$/)[0];
    let mid = s.slice(lead.length, s.length - trail.length).replace(/\s+/g, ' ');
    let r = s;
    if (lang !== 'fr' && mid && /\p{L}/u.test(mid) && !outputs.has(mid)) {
      const v = core(mid);
      if (v != null) { r = lead + v + trail; outputs.add(v); mid = v; }
    }
    if (mid && OV[mid] != null && OV[mid] !== mid) { r = lead + OV[mid] + trail; outputs.add(OV[mid]); REV.set(OV[mid], mid); }
    if (cache.size > 20000) cache.clear();
    cache.set(s, r);
    return r;
  }
  window.t = t;
  // texte d'origine d'un texte affiché (avant modification par l'administrateur)
  window.TEXT_ORIGIN = (v) => REV.get(v) || v;
  // nouvelle liste de textes modifiés (toutes langues) : mise en cache et application à la page
  window.TEXTS_SET = (all) => {
    try { localStorage.setItem(OV_KEY, JSON.stringify(all || {})); } catch (e) { /* stockage plein */ }
    OV = (all && all[lang]) || {};
    AL = (all && all._align && all._align[lang]) || {};
    document.querySelectorAll('[data-adm-align]').forEach((el) => { el.style.textAlign = ''; el.removeAttribute('data-adm-align'); });
    cache.clear();
    if (hasOv()) { startObserver(); if (document.body) walk(document.body); }
  };

  // sélecteur de langue (en-tête de l'accueil)
  const flag = (cc) => 'img/flags/' + cc + '.svg';
  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-lang'), menu = document.getElementById('lang-menu');
    if (!btn || !menu) return;
    const cur = LANGS.find((l) => l[0] === lang);
    document.getElementById('lang-flag').src = flag(cur[2]);
    document.getElementById('lang-code').textContent = lang.toUpperCase();
    menu.innerHTML = LANGS.map(([c, n, f]) => `<button type="button" class="lang-opt${c === lang ? ' on' : ''}" data-lang="${c}"><img src="${flag(f)}" alt="" width="22" height="16"><span>${n}</span></button>`).join('');
    const open = (on) => { menu.hidden = !on; btn.setAttribute('aria-expanded', on ? 'true' : 'false'); };
    btn.addEventListener('click', (e) => { e.stopPropagation(); open(menu.hidden); });
    menu.addEventListener('click', (e) => { const o = e.target.closest('[data-lang]'); if (o && o.dataset.lang !== lang) setLang(o.dataset.lang); else open(false); });
    document.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('.lang-pick')) open(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
  });
  if (lang !== 'fr') {
    // fichier de la langue (chargé avant le reste, même version de cache que ce script)
    const ver = (document.currentScript && document.currentScript.src.split('?')[1]) || '';
    document.write('<script src="i18n/' + lang + '.js' + (ver ? '?' + ver : '') + '"><\/script>');
  }
  const _alert = window.alert.bind(window), _confirm = window.confirm.bind(window);
  window.alert = (m) => _alert(t(m));
  window.confirm = (m) => _confirm(t(m));

  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const skipEl = (el) => !el || (el.closest && el.closest('script,style,textarea,[translate="no"]'));
  function trText(n) { if (skipEl(n.parentElement)) return; const r = t(n.data); if (r !== n.data) n.data = r; align(n); }
  // alignement (centré / justifié) : posé sur le premier bloc qui contient le texte
  function align(n) {
    if (!Object.keys(AL).length) return;
    const shown = n.data.trim().replace(/\s+/g, ' ');
    if (!shown) return;
    const a = AL[REV.get(shown) || shown];
    if (!a) return;
    let el = n.parentElement;
    while (el && el !== document.body && getComputedStyle(el).display.startsWith('inline')) el = el.parentElement;
    if (el && el !== document.body) { el.style.textAlign = a; el.setAttribute('data-adm-align', a); }
  }
  window.TEXT_ALIGN = (key) => AL[key] || '';
  function trAttr(el, a) { const v = el.getAttribute(a); if (v) { const r = t(v); if (r !== v) el.setAttribute(a, r); } }
  function walk(root) {
    if (root.nodeType === 3) return trText(root);
    if (root.nodeType !== 1 || skipEl(root)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = root; n; n = w.nextNode()) {
      if (n.nodeType === 3) trText(n);
      else if (n.attributes.length) ATTRS.forEach((a) => n.hasAttribute(a) && !skipEl(n) && trAttr(n, a));
    }
  }
  // le texte inséré par l'analyseur HTML peut arriver par morceaux : on repasse sur toute la page une fois chargée
  // (en français, seulement s'il y a des textes modifiés par l'administrateur)
  let observing = false;
  function startObserver() {
    if (observing) return;
    observing = true;
    new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'childList') m.addedNodes.forEach(walk);
        else if (m.type === 'characterData') trText(m.target);
        else if (!skipEl(m.target)) trAttr(m.target, m.attributeName);
      }
    }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  document.addEventListener('DOMContentLoaded', () => { if (lang === 'fr' && !hasOv()) return; walk(document.head.querySelector('title') || document.head); walk(document.body); });
  if (lang !== 'fr' || hasOv()) startObserver();
})();
