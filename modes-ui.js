// =====================================================================
//  SUPERSPOT — Interface des modes Car Bingo et Wanted (règles dans modes.js)
//  Une partie de Bingo ou de Wanted = une partie solo chronométrée + des objectifs.
//  Chaque photo reconnue par Gemini est comparée aux objectifs.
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
  initWantedUi();
}

// ---------- Aiguillage commun (appelé par game.js) ----------
function modeStarted(resumed) { if (state.bingo) bingoStarted(resumed); else if (state.wanted) wantedStarted(resumed); }
function modeChipHtml() { return state.bingo ? bingoChipHtml() : state.wanted ? wantedChipHtml() : ''; }
function modeOnCar(shot) { if (state.bingo) bingoOnCar(shot); else if (state.wanted) wantedOnCar(shot); }
function modeResults() { bingoResults(); wantedResults(); }
const pendingShots = () => state.shots.filter((x) => x.car && x.car.status === 'pending').length;
function needGemini(errSel) {
  readIdentity();
  if (state.demo) { $(errSel).textContent = 'Ce mode a besoin de la reconnaissance Gemini : il ne marche pas en mode démo.'; return false; }
  if (!state.geminiKey) { $(errSel).textContent = 'Ajoute ta clé Gemini sur l\'accueil : c\'est elle qui reconnaît les voitures.'; return false; }
  return true;
}
function burst(kicker, title) {
  const box = $('#bingo-burst');
  box.innerHTML = `<div class="bingo-burst-card"><div class="reveal-flash"></div><p>${esc(kicker)}</p><h1>${esc(title)}</h1></div>`;
  box.hidden = false;
  clearTimeout(burst.t);
  burst.t = setTimeout(() => { box.hidden = true; }, reducedMotion() ? 1500 : 2600);
}
// Objectif atteint : on arrête le chrono, puis on passe au choix des photos
function endHunt(token) {
  if (state.timed) { state.timed.over = true; renderTimedBar(); }
  setTimeout(() => { if ($('#screen-game').classList.contains('active') && (state.bingo === token || state.wanted === token)) { hidePreview(); bingoPanel(false); goToSelection(); } }, 2700);
}

async function startBingo() {
  if (!needGemini('#bingo-error')) return;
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
  const pending = pendingShots();
  return `<button class="bingo-chip${bingoPanelOpen() ? ' on' : ''}" id="bingo-chip" type="button" title="Voir la grille">🎯 <b>${s.filled}/${s.total}</b>${s.lines ? ` · ${s.lines} ligne${s.lines > 1 ? 's' : ''}` : ''}${pending ? ` · <span class="bingo-pending">⏳ ${pending}</span>` : ''}</button>`;
}

function bingoPanelOpen() { const p = $('#bingo-panel'); return !!p && !p.hidden; }
function bingoPanel(on) {
  const p = $('#bingo-panel');
  if (!p) return;
  p.hidden = !(on && (state.bingo || state.wanted) && $('#screen-game').classList.contains('active'));
  if (!p.hidden) { if (state.bingo) renderBingoPanel(); else renderWantedPanel(); }
  const chip = $('#bingo-chip');
  if (chip) chip.classList.toggle('on', !p.hidden);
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
  burst(full ? 'Carton plein !' : 'Objectif atteint', 'BINGO !');
  if (b.goal !== 'max' || full) endHunt(b);
}

// Résultats : grille finale + XP (une fois par partie)
function bingoResults() {
  const box = $('#results-bingo');
  const b = state.bingo;
  if (!b) { if (!state.wanted) box.hidden = true; return; }
  box.hidden = false;
  bingoPanel(false);
  const s = MX.bingoState(b.grid);
  const won = b.won || MX.bingoWon(b.grid, b.goal);
  box.innerHTML = `<div class="bingo-result${won ? ' won' : ''}"><h2>${won ? (s.full ? '🎯 Carton plein !' : '🎯 BINGO !') : '🎯 Car Bingo'}</h2>
    <p class="muted">${s.filled}/${s.total} cases · ${s.lines} ligne${s.lines > 1 ? 's' : ''} · objectif « ${esc(MX.BINGO_GOALS[b.goal].name.toLowerCase())} » ${won ? 'atteint' : 'non atteint'}</p>
    <div class="bingo-grid s${b.grid.size}">${bingoCellsHtml(b)}</div></div>`;
  if (state.demo) return;
  const r = P.rewardBingo(profile, b.grid.seed, { filled: s.filled, won, full: s.full });
  if (r) { queueReveal({ type: 'bingo', xp: r.xp, won, full: s.full, filled: s.filled, total: s.total, levelUp: r.levelUp }); missionsOn({ type: 'bingo', won }); afterProgress(); }
}

// =====================================================================
//  Wanted : retrouver un véhicule précis
// =====================================================================
let wantedDraft = null;
function initWantedUi() {
  $('#btn-start-wanted').addEventListener('click', () => { $('#home-error').textContent = ''; $('#wanted-error').textContent = ''; drawWanted($('#wanted-diff .on') ? $('#wanted-diff .on').dataset.diff : 'easy'); openModal('#modal-wanted'); });
  $('#wanted-diff').addEventListener('click', (e) => { const b = e.target.closest('[data-diff]'); if (b) drawWanted(b.dataset.diff); });
  $('#btn-wanted-reroll').addEventListener('click', () => drawWanted(wantedDraft.diff));
  $('#btn-wanted-cancel').addEventListener('click', () => closeModal('#modal-wanted'));
  $('#btn-wanted-go').addEventListener('click', startWanted);
}
function drawWanted(diff) {
  const seed = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  let w = MX.wantedPick(diff, seed);
  for (let i = 0; i < 5 && wantedDraft && w.target === wantedDraft.target; i++) w = MX.wantedPick(diff, seed + i); // « Autre cible » change vraiment
  wantedDraft = w;
  document.querySelectorAll('#wanted-diff [data-diff]').forEach((b) => b.classList.toggle('on', b.dataset.diff === diff));
  const D = MX.WANTED[diff];
  const c = MX.criterion(w.target);
  const hints = MX.wantedHints(w);
  $('#wanted-desc').textContent = D.desc;
  $('#wanted-card').innerHTML = `<p class="wanted-kicker">Avis de recherche</p><h3>${esc(c.label)}</h3>
    ${hints.length ? `<ul class="wanted-hints">${hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : '<p class="muted small">Aucun indice.</p>'}
    <p class="wanted-meta">⏱ ${fmtClock(w.ms)} · +${D.xp} XP si tu la trouves</p>`;
  // destination : imposée en Facile, au choix sinon (conseils + celle de l'accueil)
  const sel = $('#wanted-dest');
  sel.innerHTML = '';
  const home = $('#dest');
  for (const id of w.spots) { const sp = spotById(id); if (sp) sel.appendChild(new Option(`${diff === 'easy' ? '' : 'Conseil : '}${sp.name} — ${sp.place}`, id)); }
  if (diff !== 'easy') sel.appendChild(new Option(`Destination de l'accueil (${home.value === 'random' ? 'aléatoire' : home.options[home.selectedIndex].text})`, 'home'));
  sel.value = diff === 'easy' ? w.spot : 'home';
}
async function startWanted() {
  if (!needGemini('#wanted-error')) return;
  const w = wantedDraft;
  const v = $('#wanted-dest').value;
  const home = $('#dest').value;
  const spot = v === 'home' ? (home === 'random' ? pick(SPOTS) : spotById(home)) : spotById(v);
  closeModal('#modal-wanted');
  await startGame(w.ms, { spot, wanted: { ...w, hints: MX.wantedHints(w) } });
}
function wantedStarted(resumed) {
  renderTimedBar();
  bingoPanel(true);
  if (!resumed) toast(`🔎 Wanted : trouve ${MX.criterion(state.wanted.target).label} en ${fmtClock(state.wanted.ms)} !`, 4000);
  if (window.innerWidth < 760) { clearTimeout(wantedStarted.t); wantedStarted.t = setTimeout(() => bingoPanel(false), 3500); }
}
function wantedChipHtml() {
  const w = state.wanted;
  const c = MX.criterion(w.target);
  const pending = pendingShots();
  return `<button class="bingo-chip${bingoPanelOpen() ? ' on' : ''}" id="bingo-chip" type="button" title="Voir l'avis de recherche">${w.found ? '✅' : '🔎'} <b>${esc(c ? c.label : '?')}</b>${pending ? ` · <span class="bingo-pending">⏳ ${pending}</span>` : ''}</button>`;
}
function renderWantedPanel() {
  const w = state.wanted;
  const c = MX.criterion(w.target);
  $('#bingo-panel').innerHTML = `<div class="bingo-head"><b>🔎 Wanted · ${esc(MX.WANTED[w.diff].name)}</b><span class="muted small"></span><button class="bingo-close" type="button" aria-label="Ranger l'avis">✕</button></div>
    <div class="wanted-card${w.found ? ' found' : ''}"><p class="wanted-kicker">${w.found ? 'Trouvée !' : 'Avis de recherche'}</p><h3>${esc(c ? c.label : '?')}</h3>
    ${(w.hints || []).length ? `<ul class="wanted-hints">${w.hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}</div>
    <p class="bingo-foot muted small">${w.found ? 'Bien joué ! Choisis maintenant tes 3 meilleures photos.' : 'Photographie-la : dès que Gemini la reconnaît, la traque est gagnée. Supprime une photo ratée pour en reprendre une.'}</p>`;
}
function wantedOnCar(shot) {
  const w = state.wanted;
  renderTimedBar();
  if (!w || w.found || !shot.car || shot.car.status !== 'ok' || shot.car.src !== 'gemini' || !state.shots.includes(shot)) return;
  if (!MX.wantedMatch(w, shot.car)) return;
  w.found = { shot: shot.id, label: shot.car.label, t: Date.now() };
  if (!state.selected.includes(shot.id)) state.selected.unshift(shot.id); // la photo de la cible est déjà choisie
  state.selected = state.selected.slice(0, KEEP);
  saveSolo();
  renderTimedBar();
  if (bingoPanelOpen()) renderWantedPanel();
  burst('Cible trouvée', 'WANTED !');
  endHunt(w);
}
function wantedResults() {
  const w = state.wanted;
  if (!w) return;
  const box = $('#results-bingo');
  box.hidden = false;
  const c = MX.criterion(w.target);
  const D = MX.WANTED[w.diff];
  box.innerHTML = `<div class="bingo-result${w.found ? ' won' : ''}"><h2>🔎 ${w.found ? 'Cible trouvée !' : 'Cible introuvable'}</h2>
    <p class="muted">Wanted ${esc(D.name)} · ${esc(c ? c.label : '?')}${w.found ? ` · photographiée : ${esc(w.found.label || '')}` : ' · elle t\'a échappé cette fois'}</p></div>`;
  if (state.demo) return;
  const r = P.rewardWanted(profile, w.seed, { found: !!w.found, diff: w.diff, xp: D.xp });
  if (r) { queueReveal({ type: 'wanted', xp: r.xp, found: !!w.found, label: c ? c.label : '', levelUp: r.levelUp }); missionsOn({ type: 'wanted', found: !!w.found }); afterProgress(); }
}

initBingoUi();
renderMissionStrip();
// partie de Bingo reprise après F5 avant le chargement de ce fichier
if ((state.bingo || state.wanted) && document.body.dataset.screen === 'screen-game') modeStarted(true);
