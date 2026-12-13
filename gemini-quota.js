// État local partagé par le jury et la reconnaissance. Aucune clé, photo ou URL enregistrée.
const GeminiQuota = (() => {
  const zone = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles' });
  const day = time => zone.format(time);
  function midnight(now) {
    // Recherche du changement de date, y compris les jours de changement d'heure.
    let lo = now, hi = now + 26 * 3600000;
    const today = day(now);
    while (hi - lo > 1000) {
      const mid = Math.floor((lo + hi) / 2);
      if (day(mid) === today) lo = mid; else hi = mid;
    }
    return hi;
  }
  function seconds(raw) {
    const s = String(raw || '').trim();
    if (/^\d+(?:\.\d+)?$/.test(s)) return Math.ceil(Number(s));
    const m = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/);
    return m ? Math.ceil((+m[1] || 0)*3600 + (+m[2] || 0)*60 + (+m[3] || 0)) : 0;
  }
  const memory = new Map();
  async function storageKey(key, model) {
    // Empreinte locale pour ne pas appliquer un refus à une autre configuration.
    if (!globalThis.crypto?.subtle) return null;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    return 'superspot.ai.' + Array.from(new Uint8Array(bytes, 0, 12), n => n.toString(16).padStart(2,'0')).join('') + '.' + model;
  }
  function read(k, now) {
    let v = memory.get(k);
    try { v = JSON.parse(localStorage.getItem(k)) || v; } catch {}
    return { day:day(now), count:v?.day === day(now) ? Number(v.count) || 0 : 0,
      until:v?.until > now ? Number(v.until) : 0, daily:!!v?.daily };
  }
  function write(k, v) {
    memory.set(k,v);
    if (!k.startsWith('temp.')) try { localStorage.setItem(k,JSON.stringify(v)); } catch {}
  }
  async function request(model, key, send) {
    const k = await storageKey(key,model) || 'temp.' + model;
    const now = Date.now(), v = read(k,now);
    if (v.until) throw Object.assign(new Error('Quota temporairement indisponible'), {
      status:429, daily:v.daily, retryAfter:Math.ceil((v.until-now)/1000), skipped:true
    });
    v.count++;
    write(k,v);
    try { return await send(); }
    catch (e) {
      if (e.status === 429) {
        const t = Date.now(), record = read(k,t);
        const daily = e.daily || /per[ _-]?day|daily|\bRPD\b/i.test(e.message);
        const until = e.retryAfter > 0 ? t + e.retryAfter * 1000 : daily ? midnight(t) : t + 60000;
        if (until >= record.until) write(k,{...record,until,daily});
      }
      throw e;
    }
  }
  async function stats(models,key) {
    return Promise.all(models.map(async model => {
      const k = await storageKey(key,model) || 'temp.' + model;
      return {model,...read(k,Date.now())};
    }));
  }
  return {request,stats,seconds,midnight};
})();
if (typeof module !== 'undefined') module.exports = GeminiQuota;
