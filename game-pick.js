// =====================================================================
//  Choix du jeu à l'ouverture du site : SuperSpot ou SuperSpot Monuments
//  (dépôt séparé latix63/superspot-monuments, publié sur MONUMENTS_URL).
//  Affiché une fois par onglet, sauf lien d'invitation SuperSpot ou partie à reprendre.
//  index.html#jeux le rouvre (lien « Changer de jeu » de Monuments).
// =====================================================================
(function () {
  const PICKED = 'superspot.picked';
  const MONUMENTS_URL = 'https://latix63.github.io/superspot-monuments/';
  const ss = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } return null; };
  const has = (k) => { try { return !!localStorage.getItem(k); } catch (e) { return false; } };

  const box = document.createElement('div');
  box.className = 'game-pick';
  box.id = 'game-pick';
  box.hidden = true;
  box.innerHTML = `
    <div class="gp-wrap">
      <h2 class="gp-title">Choisis ton mode</h2>
      <div class="gp-cards">
        <button class="gp-card gp-superspot" type="button" data-game="superspot">
          <img src="img/logo-superspot.webp" alt="SuperSpot" width="700" height="177" decoding="async">
          <span class="gp-sub">Photographie des supercars dans les vraies rues de Street View, garde tes 3 meilleurs clichés et complète ton CarDex.</span>
          <b class="gp-go">Jouer à SuperSpot</b>
        </button>
        <button class="gp-card gp-monuments" type="button" data-game="monuments">
          <svg class="gp-ico" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4 6 18h52L32 4Z"/><path d="M8 22h48v4H8zM12 30h6v20h-6zM24 30h6v20h-6zM34 30h6v20h-6zM46 30h6v20h-6zM6 54h52v6H6z"/></svg>
          <span class="gp-name">SuperSpot <b>Monuments</b></span>
          <span class="gp-sub">Un monument tiré au sort, son histoire et un indice : trouve-le et photographie-le avant ton adversaire.</span>
          <b class="gp-go">Jouer à Monuments</b>
        </button>
      </div>
    </div>`;

  function open() { box.hidden = false; document.body.classList.add('picking'); }
  function close() { box.hidden = true; document.body.classList.remove('picking'); ss(PICKED, '1'); }
  box.addEventListener('click', (e) => {
    const c = e.target.closest('[data-game]');
    if (!c) return;
    if (c.dataset.game === 'monuments') { ss(PICKED, '1'); location.href = MONUMENTS_URL; } else close();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) close(); });

  function init() {
    document.body.appendChild(box);
    // Créer le bouton directement hors du cadre, uniquement sur l’accueil.
    const home = document.getElementById('screen-home');
    if (home) {
      const rail = document.createElement('div');
      rail.id = 'superspot-v201-jeux-rail';
      home.prepend(rail);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn top-games';
      b.id = 'btn-games';
      b.title = 'Changer de mode';
      const icon = box.querySelector('.gp-ico').cloneNode(true);
      icon.removeAttribute('class');
      icon.setAttribute('width', '18');
      icon.setAttribute('height', '18');
      icon.setAttribute('fill', 'currentColor');
      const label = document.createElement('span');
      label.textContent = 'Modes';
      b.append(icon, label);
      b.addEventListener('click', open);
      rail.appendChild(b);
    }
    const forced = location.hash === '#jeux';
    if (forced) history.replaceState(null, '', location.pathname + location.search);
    const busy = /^#salle=/.test(location.hash) || has('superspot.solo') || has('superspot.duel');
    if (forced || (!busy && !ss(PICKED))) open();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
