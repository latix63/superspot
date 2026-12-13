// =====================================================================
//  SUPERSPOT — fiche technique automatique d'un modèle ajouté par l'IA
//  Lue dans l'infobox de l'article Wikipédia (en) du modèle, même méthode que les fiches du catalogue
//  (data/specs.json). Seuls les champs présents dans l'infobox sont repris : rien n'est estimé.
//  Pas de prix neuf (il demande une source vérifiée). Résultat gardé en cache (localStorage).
// =====================================================================
(function () {
  // ---------- Wikitext → texte ----------
  const UNIT = { mm: 'mm', in: 'in', kg: 'kg', lb: 'lb', cc: 'cm³', L: 'L', l: 'L', hp: 'ch', PS: 'ch', bhp: 'ch', kW: 'kW', Nm: 'Nm', 'N.m': 'Nm', 'N·m': 'Nm', lbft: 'lb·ft', 'lb.ft': 'lb·ft', 'km/h': 'km/h', mph: 'mph', km: 'km', mi: 'mi', kWh: 'kWh', m: 'm', cuin: 'in³' };
  const decode = (t) => {
    if (typeof document === 'undefined') return t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&times;/g, '×');
    const d = document.createElement('textarea'); d.innerHTML = t; return d.value;
  };
  function stripRefs(t) {
    return t.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>/]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '');
  }
  function splitParams(body) {
    const parts = []; let d = 0, cur = '';
    for (let i = 0; i < body.length; i++) {
      const two = body.substr(i, 2);
      if (two === '{{' || two === '[[') d++;
      if (two === '}}' || two === ']]') d--;
      const ch = body[i];
      if (ch === '|' && d <= 0 && !(i > 0 && '{['.includes(body[i - 1]))) { parts.push(cur); cur = ''; } else cur += ch;
    }
    parts.push(cur);
    return parts;
  }
  function params(body) {
    const out = {};
    for (const p of splitParams(body).slice(1)) {
      const i = p.indexOf('=');
      if (i >= 0) out[p.slice(0, i).trim().toLowerCase()] = p.slice(i + 1).trim();
    }
    return out;
  }
  function conv(inner) {
    const a = splitParams('convert|' + inner).slice(1).map((x) => x.trim());
    let v, u;
    if (a.length >= 4 && ['-', '–', 'to', 'and', 'x', '×'].includes(a[1])) { v = ['-', '–', 'to'].includes(a[1]) ? `${a[0]}–${a[2]}` : `${a[0]} × ${a[2]}`; u = a[3]; }
    else if (a.length >= 2) { v = a[0]; u = a[1]; }
    else return a[0] || '';
    return `${v} ${UNIT[u] || u}`;
  }
  function clean(t) {
    t = stripRefs(t || '');
    for (let n = 0; n < 6; n++) {
      let t2 = t.replace(/\{\{\s*[Cc]onvert\s*\|([^{}]*)\}\}/g, (m, x) => conv(x));
      t2 = t2.replace(/\{\{\s*(?:ubl|unbulleted list|plainlist|plain list|flatlist|hlist|bulleted list|ublist|collapsible list)\s*\|([^{}]*)\}\}/gi,
        (m, x) => splitParams('x|' + x).slice(1).map((s) => s.trim()).filter((s) => s && !/^\s*\w+\s*=/.test(s)).join('\n'));
      t2 = t2.replace(/\{\{\s*(?:nowrap|nobr|small)\s*\|([^{}]*)\}\}/gi, '$1');
      t2 = t2.replace(/\{\{\s*(?:start date|start date and age)\s*\|([^{}]*)\}\}/gi, (m, x) => x.split('|')[0]);
      t2 = t2.replace(/\{\{\s*(?:lang|langx)\s*\|[^|{}]*\|([^{}|]*)[^{}]*\}\}/gi, '$1');
      t2 = t2.replace(/\{\{\s*(?:circa|c\.)\s*\|?([^{}]*)\}\}/gi, 'c. $1');
      t2 = t2.replace(/\{\{[^{}]*\}\}/g, '');
      if (t2 === t) break;
      t = t2;
    }
    t = t.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[https?:\/\/\S+\s*([^\]]*)\]/g, '$1').replace(/'''?/g, '')
      .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
    t = decode(t).replace(/ /g, ' ');
    return t.split('\n').map((l) => l.replace(/^[*#:;\s]+/, '').replace(/^[ ,;]+|[ ,;]+$/g, '').trim()).filter(Boolean).join('\n');
  }
  function infoboxes(t) {
    const out = []; let i = 0;
    const re = /\{\{\s*(Infobox[ _](?:automobile|electric[ _]vehicle|car))\s*[|\n}]/i;
    for (;;) {
      const m = re.exec(t.slice(i));
      if (!m) break;
      const s = i + m.index; let d = 0, j = s;
      while (j < t.length) {
        if (t.startsWith('{{', j)) { d++; j += 2; continue; }
        if (t.startsWith('}}', j)) { d--; j += 2; if (d === 0) break; continue; }
        j++;
      }
      out.push(params(t.slice(s + 2, j - 2)));
      i = j;
    }
    return out;
  }

  // ---------- Anglais → français (mêmes règles que les fiches du catalogue) ----------
  const FR = [[/(\d),(\d{3})\b/g, '$1 $2'], [/(\d)\.(\d)\s?L\b/g, '$1,$2 L'], [/(\d)\s?cc\b/g, '$1 cm³'], [/\b(\d[\d ]*) (?:units )?(?:produced|built|made)\b/g, '$1 exemplaires'],
    [/\bautomated manual\b/g, 'robotisée'], [/\belectric motors?\b/g, 'moteur(s) électrique(s)'], [/\bincluding\b/g, 'dont'], [/\bPetrol\b/g, 'Essence'], [/\bGasoline\b/g, 'Essence'], [/\bgasoline\b/g, 'essence'],
    [/\bplug-in hybrid\b/g, 'hybride rechargeable'], [/\bmild hybrid\b/g, 'hybride léger'], [/\btwin-turbo(?:charged)?\b/g, 'biturbo'], [/\bdual[- ]clutch\b/g, 'double embrayage'], [/\s*\(\d+ cu in\)/g, ''],
    [/\s+engine\b/g, ''], [/\s+platform\b/g, ''], [/(\d+)-speed\b/g, '$1 rapports'], [/\bsemi-automatic\b/g, 'robotisée'], [/\bsequential\b/g, 'séquentielle'], [/\bpresent\b/g, "aujourd'hui"],
    [/\bJanuary\b/g, 'janvier'], [/\bFebruary\b/g, 'février'], [/\bMarch\b/g, 'mars'], [/\bApril\b/g, 'avril'], [/\bMay\b/g, 'mai'], [/\bJune\b/g, 'juin'], [/\bJuly\b/g, 'juillet'], [/\bAugust\b/g, 'août'],
    [/\bSeptember\b/g, 'septembre'], [/\bOctober\b/g, 'octobre'], [/\bNovember\b/g, 'novembre'], [/\bDecember\b/g, 'décembre'], [/\bcurb\b/g, 'à vide']];
  const PH = [['quad-turbo', 'quadriturbo'], ['twin-turbocharged', 'biturbo'], ['twin-turbo', 'biturbo'], ['twin turbo', 'biturbo'], ['turbocharged', 'turbo'], ['supercharged', 'compresseur'], ['front-wheel drive', 'traction'],
    ['rear-wheel drive', 'propulsion'], ['all-wheel drive', 'transmission intégrale'], ['four-wheel drive', '4 roues motrices'], ['naturally-aspirated', 'atmosphérique'], ['naturally aspirated', 'atmosphérique'],
    ['pre-facelift', 'avant restylage'], ['post-facelift', 'après restylage'], ['station wagon', 'break'], ['electric motors', 'moteurs électriques'], ['electric motor', 'moteur électrique'], ['electric', 'électrique'],
    ['flex-fuel', 'flexfuel'], ['plug-in', 'rechargeable'], ['front', 'avant'], ['rear', 'arrière']];
  const W = {"petrol": "essence", "hybrid": "hybride", "units": "exemplaires", "unit": "exemplaire", "motor": "moteur", "motors": "moteurs", "battery": "batterie", "models": "modèles", "model": "modèle", "with": "avec", "engines": "moteurs", "platform": "plateforme", "system": "système", "body": "carrosserie", "manual": "manuelle", "wagon": "break", "automatic": "automatique", "integrated": "intégré", "sedan": "berline", "saloon": "berline", "estate": "break", "convertible": "cabriolet", "cabriolet": "cabriolet", "facelift": "restylage", "gearbox": "boîte", "transmission": "transmission", "induction": "à induction", "each": "chacun", "for": "pour", "not": "non", "until": "jusqu'à", "available": "disponible", "optional": "en option", "only": "uniquement", "planned": "prévu", "market": "marché", "ethanol": "éthanol", "export": "export", "global": "mondial", "first": "premier", "generator": "générateur", "alternator": "alternateur", "combined": "combinée", "version": "version", "versions": "versions", "variant": "variante", "gear": "rapport", "speed": "vitesses", "built": "produits", "made": "produits", "produced": "produits", "cylinder": "cylindre", "valve": "soupape", "litre": "litre", "and": "et", "or": "ou", "to": "à", "in": "en", "all": "tous", "base": "base", "regular": "standard", "see": "voir", "power": "puissance", "net": "net", "china": "Chine", "brazil": "Brésil", "russia": "Russie", "argentina": "Argentine", "india": "Inde", "mexico": "Mexique", "japan": "Japon", "colombia": "Colombie", "germany": "Allemagne", "spain": "Espagne", "indonesia": "Indonésie", "thailand": "Thaïlande", "romania": "Roumanie", "yugoslavia": "Yougoslavie", "algeria": "Algérie", "iran": "Iran", "pakistan": "Pakistan", "taiwan": "Taïwan", "canada": "Canada", "europe": "Europe", "america": "Amérique", "africa": "Afrique", "turkey": "Turquie", "malaysia": "Malaisie", "philippines": "Philippines", "vietnam": "Viêt Nam", "egypt": "Égypte", "australia": "Australie", "korea": "Corée", "italy": "Italie", "france": "France", "hungary": "Hongrie", "poland": "Pologne", "portugal": "Portugal", "slovakia": "Slovaquie", "czech": "tchèque", "united": "", "states": "États-Unis", "kingdom": "Royaume-Uni", "rpm": "tr/min", "internal": "interne", "synchronous": "synchrone", "except": "sauf", "including": "dont", "approx": "env.", "approximately": "environ", "standard": "standard", "high": "haute", "low": "basse", "performance": "performance", "sport": "sport", "long": "long", "short": "court", "range": "autonomie", "million": "million"};
  const cap = (src, dst) => (src[0] && src[0] === src[0].toUpperCase() && dst ? dst[0].toUpperCase() + dst.slice(1) : dst);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function fr(s) {
    for (const [a, b] of FR) s = s.replace(a, b);
    s = s.replace(/\bUnited States\b/g, 'États-Unis').replace(/\bUnited Kingdom\b/g, 'Royaume-Uni');
    for (const [a, b] of PH) s = s.replace(new RegExp(`\\b${esc(a)}\\b`, 'gi'), (m) => cap(m, b));
    s = s.replace(/(?<![-\w])[A-Za-z]+(?![-\w])/g, (m) => (W[m.toLowerCase()] != null && !(m === m.toUpperCase() && m.length > 1) ? cap(m, W[m.toLowerCase()]) : m));
    return s.replace(/\s{2,}/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();
  }

  // ---------- Infobox → lignes de la fiche ----------
  const y0 = (s) => { const m = String(s || '').match(/(1[89]\d\d|20\d\d)/); return m ? +m[1] : null; };
  const num = (s) => s.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1 ');
  const cut = (v, n = 170) => { if (v.length <= n) return v; let out = ''; for (const p of v.split(' · ')) { if (out.length + p.length + 3 > n) break; out = out ? `${out} · ${p}` : p; } return out || v.slice(0, n); };
  const richness = (p) => ['engine', 'motor', 'electric_motor', 'transmission', 'length', 'weight', 'wheelbase', 'platform', 'battery', 'range'].filter((k) => clean(p[k])).length;
  // infobox de la bonne génération : celle dont la production commence l'année du modèle (± 1 an), sinon la plus complète
  function pick(boxes, years) {
    if (!boxes.length) return null;
    const y = y0(years);
    const near = y ? boxes.filter((b) => { const py = y0(clean(b.production)); return py && Math.abs(py - y) <= 1; }) : [];
    const list = near.length ? near : boxes.length === 1 ? boxes : y ? [] : [boxes[0]];
    return list.length ? list.reduce((a, b) => (richness(b) > richness(a) ? b : a)) : null;
  }
  const dimval = (s) => clean(s).split('\n').filter((x) => /\d/.test(x));
  function rowsFrom(p) {
    const rows = [];
    const prod = fr(clean(p.production).replace(/\n/g, ' · '));
    if (prod) rows.push(['Production', prod]);
    if (clean(p.platform)) rows.push(['Plateforme', cut(fr(clean(p.platform).replace(/\n/g, ' · ')))]);
    const NOISE = /compression|carburet|valvetrain|valves? per|bore|stroke|firing|injection system|redline|cylinder head/i;
    const E = `${clean(p.engine)}\n${clean(p.motor || p.electric_motor)}`.split('\n').filter((x) => x.trim() && !NOISE.test(x)).map(fr).slice(0, 10);
    if (E.length) rows.push(['Moteurs', E.join('\n')]);
    const pw = clean(p.power || p.power_output);
    if (pw) rows.push(['Puissance', fr(pw.replace(/\n/g, ' · '))]);
    const bat = clean(p.battery);
    if (bat) rows.push(['Batterie', fr(bat.split('\n')[0]).slice(0, 120)]);
    const rg = clean(p.range || p.electric_range);
    if (rg && /\d/.test(rg)) rows.push(['Autonomie', cut(fr(rg.replace(/\n/g, ' · ')))]);
    const tr = clean(p.transmission);
    if (tr) rows.push(['Boîte de vitesses', cut(fr(tr.replace(/\n/g, ' · ')))]);
    const dims = [];
    for (const [k, lab] of [['length', 'longueur'], ['width', 'largeur'], ['height', 'hauteur']]) {
      const v = dimval(p[k]);
      const m = v[0] && v[0].match(/(\d[\d,.]*(?:–\d[\d,.]*)?)\s*mm/);
      if (m) dims.push([lab, m[1].replace(/,/g, '')]);
    }
    const wb = dimval(p.wheelbase), wbm = wb[0] && wb[0].match(/(\d[\d,.]*)\s*mm/);
    if (dims.length) {
      let d = dims.length === 3 ? dims.map(([, v]) => num(v)).join(' × ') + ' mm' : dims.map(([l, v]) => `${l} ${num(v)} mm`).join(' · ');
      if (wbm) d += ` · empattement ${num(wbm[1].replace(/,/g, ''))} mm`;
      rows.push(['Dimensions', d]);
    }
    const wt = dimval(p.weight || p.curb_weight).join(' ').match(/(\d[\d,.]*(?:\s*[–-]\s*\d[\d,.]*)?)\s*kg/);
    if (wt) rows.push(['Poids', num(wt[1].replace(/,/g, '').replace(/\s*[–-]\s*/, '–')) + ' kg']);
    const JUNK = /text-align|padding|border|display:|style=/i;
    return rows.map(([k, v]) => [k, v.split('\n').filter((l) => !JUNK.test(l)).join('\n')]).filter(([, v]) => v.trim());
  }
  // wikitext d'un article → { r: lignes } ou null (moins de 2 champs : pas de fiche)
  function specFromWikitext(text, years) {
    const box = pick(infoboxes(text), years);
    if (!box) return null;
    const r = rowsFrom(box);
    return r.length >= 2 ? r : null;
  }

  // ---------- Chargement (article trouvé par la recherche de la photo, ou recherche directe) ----------
  const STORE = 'superspot.aispec';
  const cache = (() => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; } })();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(cache)); } catch (e) { /* plein */ } };
  const API = 'https://en.wikipedia.org/w/api.php?format=json&origin=*&formatversion=2';
  async function fetchSpec(car, title) {
    if (!title) {
      const q = `${car.brandName} ${String(car.model).replace(/\(.*?\)/g, '')}`.trim();
      const s = await fetch(`${API}&action=query&list=search&srlimit=1&srnamespace=0&srsearch=${encodeURIComponent(q)}`).then((r) => r.json());
      title = s.query && s.query.search && s.query.search[0] && s.query.search[0].title;
      if (!title) return null;
    }
    const d = await fetch(`${API}&action=parse&prop=wikitext&redirects=1&page=${encodeURIComponent(title)}`).then((r) => r.json());
    const text = d.parse && d.parse.wikitext;
    if (!text) return null;
    const r = specFromWikitext(text, car.years);
    return r ? { r, s: d.parse.title } : null;
  }
  // fiche d'une voiture IA : { r, s } (cache 30 jours, échec réessayé après 7 jours)
  async function aiSpec(car, title) {
    const c = cache[car.id];
    if (c && (c.r ? Date.now() - c.t < 30 * 864e5 : Date.now() - c.t < 7 * 864e5)) return c.r ? c : null;
    let res = null;
    try { res = await fetchSpec(car, title); } catch (e) { return null; } // hors ligne : pas de cache
    cache[car.id] = res ? { ...res, t: Date.now() } : { t: Date.now() };
    save();
    return res;
  }
  const api = { aiSpec, specFromWikitext, clean, fr };
  if (typeof module !== 'undefined') module.exports = api; else window.WIKISPEC = api;
})();
