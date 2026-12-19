// =====================================================================
//  SUPERSPOT — Compte Google et synchronisation du CarDex (PC ⇄ mobile)
//  Connexion : Firebase Authentication (Google), chargée seulement quand on en a besoin.
//  Stockage : un document Firestore par joueur (users/{uid}), lu et écrit par l'API REST
//  avec le jeton de connexion (pas de SDK Firestore : 700 ko de moins).
//  La config ci-dessous est publique par conception : la sécurité vient de la connexion Google
//  et des règles Firestore (chaque joueur ne lit et n'écrit que son propre document).
// =====================================================================
(function () {
  const FB_VER = '13.5.0';
  const FB_CONFIG = {
    apiKey: 'AIzaSyAXcJ2_w9yZ0KAmM3SHOL6GwDECbidsvKo',
    authDomain: 'superspot-a47e3.firebaseapp.com',
    projectId: 'superspot-a47e3',
    appId: '1:539975498435:web:61ae4c0f96c2fc0156c076',
  };
  const DOC_URL = (uid) => `https://firestore.googleapis.com/v1/projects/${FB_CONFIG.projectId}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;
  const ON_KEY = 'superspot.cloud';        // '1' si le joueur s'est connecté sur cet appareil
  const BASE_KEY = 'superspot.cloudBase';  // XP et stats du dernier état synchronisé (pour additionner les progrès des deux côtés)

  let auth = null, user = null, fb = null, pushTimer = null, busy = null, lastSync = 0, lastErr = '';

  async function loadFirebase() {
    if (fb) return fb;
    const [app, au] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-auth.js`),
    ]);
    const a = app.initializeApp(FB_CONFIG);
    auth = au.getAuth(a);
    try { auth.languageCode = window.LANG || 'fr'; } catch (e) { /* rien */ }
    fb = au;
    au.onAuthStateChanged(auth, (u) => {
      user = u;
      if (u) Showcase.migrate(u.uid);
      renderShowcase();
      if (u) { localStorage.setItem(ON_KEY, '1'); syncNow(); } else render();
    });
    try { await au.getRedirectResult(auth); } catch (e) { lastErr = errText(e); render(); }
    return fb;
  }
  const errText = (e) => {
    const c = (e && (e.code || e.message)) || '';
    if (/popup-closed|cancelled-popup/.test(c)) return '';
    if (/unauthorized-domain/.test(c)) return 'Domaine non autorisé : ajoute latix63.github.io dans Firebase › Authentication › Paramètres › Domaines autorisés.';
    if (/operation-not-allowed/.test(c)) return 'Active la connexion Google dans Firebase › Authentication › Sign-in method.';
    if (/network/.test(c)) return 'Pas de connexion Internet.';
    return 'Connexion impossible pour le moment.';
  };

  async function signIn() {
    lastErr = ''; render('Connexion…');
    try {
      await loadFirebase();
      const prov = new fb.GoogleAuthProvider();
      prov.setCustomParameters({ prompt: 'select_account' });
      try { await fb.signInWithPopup(auth, prov); }
      catch (e) { if (/popup-blocked|operation-not-supported/.test(e.code || '')) await fb.signInWithRedirect(auth, prov); else throw e; }
    } catch (e) { lastErr = errText(e); render(); }
  }
  async function signOut() {
    if (!confirm('Te déconnecter ? Ton CarDex reste sur cet appareil.')) return;
    localStorage.removeItem(ON_KEY); localStorage.removeItem(BASE_KEY);
    try { await loadFirebase(); await fb.signOut(auth); } catch (e) { /* rien */ }
    user = null; renderShowcase(); render();
  }

  // ---------- Lecture / écriture du document Firestore ----------
  async function req(account, method, body, query = '') {
    const token = await account.getIdToken();
    if (account !== user) throw new Error('Compte modifié.');
    const r = await fetch(DOC_URL(account.uid) + query, {
      method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 404 && method === 'GET') return null;
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      throw new Error(/PERMISSION_DENIED/.test(t) ? 'Accès refusé par Firestore : vérifie les règles de la base.' : /NOT_FOUND|database.*does not exist/i.test(t) ? 'Base Firestore introuvable : crée-la dans Firebase.' : `Firestore ${r.status}`);
    }
    return r.json();
  }
  async function pull(account) {
    const d = await req(account, 'GET', null, '?mask.fieldPaths=data');
    const s = d && d.fields && d.fields.data && d.fields.data.stringValue;
    return s ? readTransferCode(s) : null;
  }

  // La réponse du PATCH CarDex contient la galerie actuelle. Son écriture
  // reste indépendante pour ne jamais bloquer la progression du joueur.
  async function syncPhotos(account, doc, code) {
    if (user !== account) return;
    const remote = doc.fields?.showcase?.stringValue || '';
    const local = Showcase.read(account.uid);
    const list = Showcase.merge(local, JSON.parse(remote || '[]'));
    if (JSON.stringify(local) !== JSON.stringify(list)) {
      const count = Showcase.save(account.uid, list);
      renderShowcase();
      if (count < list.length) throw new Error('Espace insuffisant pour les clichés sur cet appareil.');
    }
    const packed = Showcase.pack(list, code);
    if (!packed || packed === remote) return;
    await req(account, 'PATCH', { fields: { showcase: { stringValue: packed } } },
      '?updateMask.fieldPaths=showcase&mask.fieldPaths=updated&currentDocument.updateTime=' + encodeURIComponent(doc.updateTime));
  }

  // Fusion avec le compte : voitures réunies ; XP et compteurs = valeur du compte + progrès faits ici depuis la dernière synchro
  function combine(local, cloud) {
    let base = null;
    try { base = JSON.parse(localStorage.getItem(BASE_KEY) || 'null'); } catch (e) { base = null; }
    const { profile: m, added } = P.mergeProfiles(local, cloud);
    if (base) {
      m.xp = cloud.xp + Math.max(0, local.xp - (base.xp || 0));
      for (const [k, v] of Object.entries(m.stats)) {
        if (typeof v !== 'number' || typeof cloud.stats[k] !== 'number' || typeof local.stats[k] !== 'number') continue;
        if (/^best/.test(k) || k === 'duelStreak') continue; // records et séries : le maximum
        m.stats[k] = cloud.stats[k] + Math.max(0, local.stats[k] - (base.stats && base.stats[k] || 0));
      }
    }
    return { profile: m, added };
  }

  async function syncNow() {
    if (!user) return;
    if (busy) { schedulePush(); return busy; }
    const account = user;
    render('Synchronisation…');
    busy = (async () => {
      try {
        const cloud = await pull(account);
        if (user !== account) return;
        let added = [];
        if (cloud) {
          const r = combine(profile, cloud);
          added = r.added;
          try { localStorage.setItem(PROFILE_STORAGE + '.backup', JSON.stringify(profile)); } catch (e) { /* rien */ }
          profile = r.profile;
          P.adoptCustom(profile);
          if (!state.demo) P.checkTrophies(profile);
          localStorage.setItem(PROFILE_STORAGE, JSON.stringify(profile));
          if (typeof renderProfileStrip === 'function') renderProfileStrip();
          if (typeof fillDexSelects === 'function') fillDexSelects();
          if ($('#screen-cardex').classList.contains('active') && typeof renderCardex === 'function') renderCardex();
        }
        const baseline = JSON.stringify({ xp: profile.xp, stats: profile.stats });
        const code = await transferCode();
        const doc = await req(account, 'PATCH', { fields: { data: { stringValue: code }, updated: { timestampValue: new Date().toISOString() }, v: { integerValue: '1' } } },
          '?updateMask.fieldPaths=data&updateMask.fieldPaths=updated&updateMask.fieldPaths=v&mask.fieldPaths=showcase');
        if (user !== account) return;
        localStorage.setItem(BASE_KEY, baseline);
        await syncPhotos(account, doc, code);
        if (user !== account) return;
        lastSync = Date.now(); lastErr = '';
        if (added.length) toast(`Synchronisé : ${added.length} modèle${added.length > 1 ? 's' : ''} venu${added.length > 1 ? 's' : ''} de ton autre appareil.`, 4000);
      } catch (e) {
        if (user === account) {
          console.warn('Synchro', e);
          lastErr = e.message || 'Synchronisation impossible.';
          if (/Firestore (409|412)/.test(lastErr)) schedulePush();
        }
      } finally { busy = null; render(); }
    })();
    return busy;
  }
  // Après chaque sauvegarde du profil : envoi au compte quelques secondes plus tard (regroupé)
  function schedulePush() {
    if (!user) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(syncNow, 4000);
  }

  // ---------- Interface (Réglages) ----------
  function render(msg) {
    const box = document.getElementById('cloud-box');
    if (!box) return;
    const st = document.getElementById('cloud-status');
    const inB = document.getElementById('btn-cloud-in'), outB = document.getElementById('btn-cloud-out'), nowB = document.getElementById('btn-cloud-now');
    inB.hidden = !!user; outB.hidden = nowB.hidden = !user;
    const codeBox = document.getElementById('sync-code-box'); if (codeBox) codeBox.hidden = !!user; // compte Google : code SSP1 inutile
    let t = msg || '';
    if (!t && user) t = `Connecté : ${user.email || user.displayName || 'compte Google'}` + (lastSync ? ` · synchronisé à ${new Date(lastSync).toLocaleTimeString(window.LOC || 'fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '');
    if (!t && !user) t = 'Connecte-toi avec Google sur ton PC et ton mobile : ton CarDex se synchronise tout seul.';
    st.textContent = t;
    const er = document.getElementById('cloud-error');
    er.textContent = lastErr; er.hidden = !lastErr;
  }

  window.CLOUD = { signIn, signOut, syncNow, schedulePush, get user() { return user; } };
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btn-cloud-in').addEventListener('click', signIn);
    document.getElementById('btn-cloud-out').addEventListener('click', signOut);
    document.getElementById('btn-cloud-now').addEventListener('click', () => syncNow());
    render();
    // déjà connecté sur cet appareil : on recharge Firebase en arrière-plan, la synchro suit
    if (localStorage.getItem(ON_KEY) === '1') loadFirebase().catch((e) => { lastErr = 'Synchro indisponible (connexion).'; render(); console.warn(e); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && user && Date.now() - lastSync > 60000) syncNow(); });
  });
})();
