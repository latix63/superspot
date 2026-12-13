// Conversion des prix neufs en euros et en dollars (affichage de la fiche technique).
// Taux de référence BCE du 10/12/2026 (unités pour 1 €) ; dong : taux de la Banque d'État du Vietnam
// (25 689 VND/USD le 11/12/2026) croisé avec l'euro. Monnaies remplacées par l'euro : taux fixes officiels.
// Montants d'époque convertis tels quels, sans correction d'inflation.
(function () {
  const RATE_DATE = '10/12/2026';
  const PER_EUR = { EUR: 1, USD: 1.0855, GBP: 0.83418, JPY: 174.98, KRW: 1435.29, CNY: 7.2427, BRL: 6.2003, MYR: 4.5016, THB: 36.766, AUD: 1.6486, INR: 100.7088, VND: 25689 * 1.0855,
    DEM: 1.95583, FRF: 6.55957, AF: 655.957, ITL: 1936.27, ESP: 166.386 };
  const LEGACY = { DEM: 1, FRF: 1, AF: 1, ITL: 1, ESP: 1 };
  const CUR = { '€': 'EUR', EUR: 'EUR', '$': 'USD', USD: 'USD', '£': 'GBP', GBP: 'GBP', '¥': 'JPY', JPY: 'JPY', DM: 'DEM', DEM: 'DEM',
    F: 'FRF', FRF: 'FRF', 'anciens francs': 'AF', ITL: 'ITL', ESP: 'ESP', KRW: 'KRW', CNY: 'CNY', BRL: 'BRL', MYR: 'MYR', RM: 'MYR', '$ AU': 'AUD', '₹': 'INR', THB: 'THB', VND: 'VND' };
  const CUR_RE = '(anciens francs|\\$ AU|RM|₹|EUR|USD|GBP|JPY|DEM|DM|FRF|ITL|ESP|KRW|CNY|BRL|MYR|THB|VND|€|\\$|£|¥|F)(?![\\p{L}\\d])';
  const NUM = '\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})*(?:,\\d+)?';
  const RE = new RegExp(`(?<![\\d,])(?:(\\d+(?:,\\d+)?)\\s*(millions?|lakh)|(${NUM})(?:\\s*(?:à|–|-)\\s*(${NUM}))?)\\s*${CUR_RE}`, 'gu');
  const num = (s) => parseFloat(s.replace(/[   ]/g, '').replace(',', '.'));
  // arrondi à 3 chiffres significatifs, format français
  const fmt = (v) => {
    const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 2));
    return (Math.round(v / p) * p).toLocaleString('fr-FR').replace(/ /g, ' ');
  };
  const conv = (a, b, from, to) => {
    const r = PER_EUR[to] / PER_EUR[from];
    return fmt(a * r) + (b ? ' – ' + fmt(b * r) : '') + (to === 'EUR' ? ' €' : ' $');
  };
  // renvoie { lines, note } : pour chaque montant (ou fourchette), « ≈ … € · ≈ … $ », et la base de calcul
  function convertPrice(text) {
    const out = [];
    let legacy = false, other = false;
    for (const m of text.matchAll(RE)) {
      const code = CUR[m[5]];
      if (!code) continue;
      let a, b = null;
      if (m[1]) a = num(m[1]) * (m[2] === 'lakh' ? 1e5 : 1e6); else { a = num(m[3]); if (m[4]) b = num(m[4]); }
      if (!a) continue;
      const prev = out[out.length - 1];
      // « de 12 000 € à 23 300 € » : une seule fourchette
      if (prev && prev.code === code && prev.b == null && b == null && /^\s*(?:à|–|-)\s*$/.test(text.slice(prev.end, m.index))) { prev.b = a; prev.end = m.index + m[0].length; continue; }
      out.push({ code, a, b, end: m.index + m[0].length });
    }
    if (!out.length) return null;
    const lines = out.map(({ code, a, b }) => {
      if (LEGACY[code]) legacy = true; else other = true;
      const parts = [];
      if (code !== 'EUR') parts.push(conv(a, b, code, 'EUR'));
      if (code !== 'USD') parts.push(conv(a, b, code, 'USD'));
      return '≈ ' + parts.join(' · ');
    });
    // phrases fixes (traduites par i18n.js)
    const note = other && legacy ? 'Conversion au taux du 10/12/2026 et au taux fixe de l’euro, sans inflation'
      : legacy ? 'Conversion au taux fixe de l’euro, sans inflation' : 'Conversion au taux du 10/12/2026, sans inflation';
    return { lines, note };
  }
  const api = { convertPrice, PER_EUR, RATE_DATE };
  if (typeof module !== 'undefined') module.exports = api; else window.PRICE_CONV = api;
})();
