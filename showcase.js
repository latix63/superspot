// Les huit dernières miniatures, toutes destinations confondues.
// Ne jamais transférer l'URL de capture (elle peut contenir une clé).
const Showcase = (() => {
  const guest = 'superspot.showcase';
  const key = uid => uid ? guest + '.' + uid : guest;
  function merge(...lists) {
    const photos = new Map();
    for (const list of lists) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item || typeof item.img !== 'string' || !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(item.img)) continue;
        const { img, at, city, car, addr } = item;
        if (!Number.isSafeInteger(at) || at < 0 || at > 8640000000000000) continue;
        if (photos.has(img) && photos.get(img).at >= at) continue;
        photos.set(img, { img, city: String(city || '').slice(0, 160), car: String(car || '').slice(0, 160), addr: String(addr || '').slice(0, 160), at });
      }
    }
    return [...photos.values()].sort((a,b) => b.at - a.at || (a.img < b.img ? -1 : 1)).slice(0, 8);
  }
  function read(uid) {
    try { return merge(JSON.parse(localStorage.getItem(key(uid)) || '[]')); }
    catch { return []; }
  }
  function save(uid, list) {
    const copy = list.slice();
    while (copy.length) {
      try { localStorage.setItem(key(uid), JSON.stringify(copy)); return copy.length; }
      catch { copy.pop(); }
    }
    return 0;
  }
  function migrate(uid) {
    const old = read();
    if (!uid || !old.length) return;
    const all = merge(old, read(uid));
    if (save(uid, all) === all.length) localStorage.removeItem(guest);
  }
  function pack(list, code) {
    // Réserver la place du CarDex et des champs Firestore avant les images.
    const copy = list.slice();
    while (copy.length) {
      const json = JSON.stringify(copy);
      if (new TextEncoder().encode(json).length + code.length < 1000000) return json;
      copy.pop();
    }
    return '';
  }
  return { merge, read, save, migrate, pack };
})();
if (typeof module !== 'undefined') module.exports = Showcase;
