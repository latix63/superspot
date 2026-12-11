// =====================================================================
//  SUPERSPOT — Interface du Car Bingo (règles dans modes.js)
//  Une partie de Bingo = une partie solo chronométrée + une grille d'objectifs.
//  Chaque photo reconnue par Gemini remplit les cases qu'elle valide.
// =====================================================================
const MX = window.MODES;
const BINGO_PREFS = 'superspot.bingoPrefs';

function bingoPrefs() {
  try { return { variant: 'classic', size: 3, goal: 'line', ms: 300000, ...JSON.parse(localStorage.getItem(BINGO_PREFS) || '{}') }; } catch (e) { return { variant: 'classic', size: 3, goal: 'line', ms: 300000 }; }
}

function initBingoUi() {
  const pr = bingoPrefs();
  const fill = (id, entries, cur) => { const s = $(id); s.innerHTML = ''; for (const [v, t] of entries) s.appendChild(new Option(t, v)); s.value = String(cur); };
  fill('#bingo-variant', Object.entries(MX.BINGO_VARIANTS).map(([k, v]) => [k, v.name]), pr.variant);
  fill('#bingo-goal', Object.entries(MX.BINGO_GOALS).map(([k, v]) => [k, v.name]), pr.goal);
  fill('#bingo-size', [['3', '3 × 3'], ['4', '4 × 4']], pr.size);
  fill('#bingo-time', [['180000', '3 minutes'], ['300000', '5 minutes'], ['600000', '10 minutes']], pr.ms);
  const desc = () => { $('#bingo-variant-desc').textContent = MX.BINGO_VARIANTS[$('#bingo-variant').value].desc; };
  $('#bingo-variant').addEventListener('change', desc);
  desc();
  $('#btn-start-bingo').addEventListener('click', () => {
    $('#home-error').textContent = '';
    const d = $('#dest');
    $('#bingo-dest').textContent = d.value === 'random' ? 'Aléatoire' : d.options[d.selectedIndex].text;
    $('#bingo-error').textContent = '';
    openModal('#modal-bingo');
  });
  $('#btn-bingo-cancel').addEventListener('click', () => closeModal('#modal-bingo'));
  $('#btn-bingo-go').addEventListener('click', startBingo);
  $('#duel-bar').addEventListener('click', (e) => { if (e.target.closest('#bingo-chip')) bingoPanel(!bingoPanelOpen()); });
  $('#bingo-panel').addEventListener('click', (e) => { if (e.target.closest('.bingo-close')) bingoPanel(false); });
}

async function startBingo() {
  readIdentity();
  if (state.demo) { $('#bingo-error').textContent = 'Le Car Bingo a besoin de la reconnaissance Gemini : il ne marche pas en mode démo.'; return; }
  if (!state.geminiKey) { $('#bingo-error').textContent = 'Ajoute ta clé Gemini sur l\'accueil : c\'est elle qui valide les cases.'; return; }
  const pr = { variant: $('#bingo-variant').value, size: +$('#bingo-size').value, goal: $('#bingo-goal').value, ms: +$('#bingo-time').value };
  try { localStorage.setItem(BINGO_PREFS, JSON.stringify(pr)); } catch (e) { /* rien */ }
  closeModal('#modal-bingo');
  const seed = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  await startGame(pr.ms, { bingo: { grid: MX.bingoGrid(pr.variant, pr.size, seed), goal: pr.goal, ms: pr.ms, won: false } });
}

// Appelé quand la séance démarre (ou reprend après F5)
function bingoStarted(resumed) {
  renderBingoPanel();
  renderTimedBar();
  // sur grand écran la grille reste ouverte ; sur téléphone elle s'ouvre au début puis se range
  bingoPanel(true);
  if (!resumed) {
    const g = MX.BINGO_GOALS[state.bingo.goal];
    toast(`🎯 Car Bingo : ${g.name.toLowerCase()} en ${fmtClock(state.bingo.ms)}. Chaque voiture reconnue coche ses cases !`, 4000);
  }
  if (window.innerWidth < 760) { clearTimeout(bingoStarted.t); bingoStarted.t = setTimeout(() => bingoPanel(false), 3500); }
}

function bingoChipHtml() {
  const b = state.bingo;
  if (!b) return '';
  const s = MX.bingoState(b.grid);
  const pending = state.shots.filter((x) => x.car && x.car.status === 'pending').length;
  return `<button class="bingo-chip${bingoPanelOpen() ? ' on' : ''}" id="bingo-chip" type="button" title="Voir la grille">🎯 <b>${s.filled}/${s.total}</b>${s.lines ? ` · ${s.lines} ligne${s.lines > 1 ? 's' : ''}` : ''}${pending ? ` · <span class="bingo-pending">⏳ ${pending}</span>` : ''}</button>`;
}

function bingoPanelOpen() { const p = $('#bingo-panel'); return !!p && !p.hidden; }
function bingoPanel(on) {
  const p = $('#bingo-panel');
  if (!p) return;
  p.hidden = !(on && state.bingo && $('#screen-game').classList.contains('active'));
  if (!p.hidden) renderBingoPanel();
}

function bingoCellsHtml(b, flash = []) {
  const s = MX.bingoState(b.grid);
  return b.grid.cells.map((c, i) => {
    const cr = MX.criterion(c.id);
    const shot = c.shot && state.shots.find((x) => x.id === c.shot);
    const by = shot && shot.car ? shot.car.label : '';
    return `<div class="bingo-cell${c.shot ? ' done' : ''}${s.lineCells.includes(i) ? ' line' : ''}${flash.includes(i) ? ' flash' : ''}" title="${esc(cr ? cr.label : c.id)}${by ? ` · ${esc(by)}` : ''}">
      <span class="bc-icon">${cr ? cr.icon : '❔'}</span><span class="bc-label">${esc(cr ? cr.label : c.id)}</span>${c.shot ? '<span class="bc-check">✓</span>' : ''}</div>`;
  }).join('');
}

function renderBingoPanel(flash) {
  const b = state.bingo;
  const p = $('#bingo-panel');
  if (!b || !p) return;
  const s = MX.bingoState(b.grid);
  const g = MX.BINGO_GOALS[b.goal];
  p.innerHTML = `<div class="bingo-head"><b>🎯 ${esc(MX.BINGO_VARIANTS[b.grid.variant].name)}</b><span class="muted small">Objectif : ${esc(g.name.toLowerCase())} · ${s.filled}/${s.total}</span><button class="bingo-close" type="button" aria-label="Ranger la grille">✕</button></div>
    <div class="bingo-grid s${b.grid.size}">${bingoCellsHtml(b, flash)}</div>
    <p class="bingo-foot muted small">Photographie une voiture : Gemini la reconnaît et coche toutes les cases qu'elle remplit. Supprime une photo ratée pour en reprendre une.</p>`;
}

// Une photo vient d'être identifiée
function bingoOnCar(shot) {
  const b = state.bingo;
  if (!b || !shot.car || shot.car.status !== 'ok' || shot.car.src !== 'gemini') { renderTimedBar(); return; }
  if (!state.shots.includes(shot)) return; // photo supprimée entre-temps
  const hits = MX.bingoApply(b.grid, shot.id, shot.car, true);
  renderTimedBar();
  if (!hits.length) { if (bingoPanelOpen()) renderBingoPanel(); return; }
  const labels = hits.map((i) => MX.criterion(b.grid.cells[i].id).label);
  toast(`✅ ${labels.join(' · ')}`, 2600);
  if (bingoPanelOpen() || window.innerWidth >= 760) { bingoPanel(true); renderBingoPanel(hits); }
  saveSolo();
  if (!b.won && MX.bingoWon(b.grid, b.goal)) bingoWin();
}

function bingoWin() {
  const b = state.bingo;
  b.won = true;
  const full = MX.bingoState(b.grid).full;
  const box = $('#bingo-burst');
  box.innerHTML = `<div class="bingo-burst-card"><div class="reveal-flash"></div><p>${full ? 'Carton plein !' : 'Objectif atteint'}</p><h1>BINGO !</h1></div>`;
  box.hidden = false;
  setTimeout(() => { box.hidden = true; }, reducedMotion() ? 1500 : 2600);
  // l'objectif est atteint : on arrête le chrono et on passe à la sélection
  if (b.goal !== 'max' || full) {
    if (state.timed) { state.timed.over = true; renderTimedBar(); }
    setTimeout(() => { if ($('#screen-game').classList.contains('active') && state.bingo === b) { hidePreview(); bingoPanel(false); goToSelection(); } }, 2700);
  }
}

// Résultats : grille finale + XP (une fois par partie)
function bingoResults() {
  const box = $('#results-bingo');
  const b = state.bingo;
  box.hidden = !b;
  if (!b) return;
  bingoPanel(false);
  const s = MX.bingoState(b.grid);
  const won = b.won || MX.bingoWon(b.grid, b.goal);
  box.innerHTML = `<div class="bingo-result${won ? ' won' : ''}"><h2>${won ? (s.full ? '🎯 Carton plein !' : '🎯 BINGO !') : '🎯 Car Bingo'}</h2>
    <p class="muted">${s.filled}/${s.total} cases · ${s.lines} ligne${s.lines > 1 ? 's' : ''} · objectif « ${esc(MX.BINGO_GOALS[b.goal].name.toLowerCase())} » ${won ? 'atteint' : 'non atteint'}</p>
    <div class="bingo-grid s${b.grid.size}">${bingoCellsHtml(b)}</div></div>`;
  if (state.demo) return;
  const r = P.rewardBingo(profile, b.grid.seed, { filled: s.filled, won, full: s.full });
  if (r) { queueReveal({ type: 'bingo', xp: r.xp, won, full: s.full, filled: s.filled, total: s.total, levelUp: r.levelUp }); afterProgress(); }
}

initBingoUi();
// partie de Bingo reprise après F5 avant le chargement de ce fichier
if (state.bingo && document.body.dataset.screen === 'screen-game') bingoStarted(true);
