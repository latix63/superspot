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

// ---------- Fenêtres de lancement (Car Bingo et Wanted, même présentation) ----------
// Boutons segmentés : [[valeur, libellé], …]
function fillSeg(sel, entries, cur) {
  $(sel).innerHTML = entries.map(([v, t]) => `<button class="seg-btn${String(v) === String(cur) ? ' on' : ''}" type="button" data-v="${esc(String(v))}">${esc(t)}</button>`).join('');
}
const segValue = (sel) => { const b = $(`${sel} .seg-btn.on`); return b ? b.dataset.v : ''; };
function onSeg(sel, fn) {
  $(sel).addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (!b) return;
    $(sel).querySelectorAll('.seg-btn').forEach((x) => x.classList.toggle('on', x === b));
    fn(b.dataset.v ?? b.dataset.diff);
  });
}
// Destination : villes conseillées d'abord ; sauf si elles sont imposées, celle de l'accueil, l'aléatoire puis toutes les villes
function fillDest(sel, recommended = [], imposed = false) {
  const box = $(sel);
  box.innerHTML = '';
  for (const id of recommended) { const sp = spotById(id); if (sp) box.appendChild(new Option(`⭐ ${imposed ? '' : 'Conseillé : '}${sp.name}`, id)); }
  if (imposed) { box.value = recommended[0] || ''; return; }
  const home = $('#dest');
  const homeTxt = home.value === 'random' ? 'aléatoire' : home.value === 'world' ? 'aléatoire' : home.options[home.selectedIndex].text;
  box.appendChild(new Option(`🏠 Destination de l'accueil (${homeTxt})`, 'home'));
  box.appendChild(new Option('🎲 Aléatoire', 'random'));
  appendSpotGroups(box);
  box.value = 'home';
}
function destSpot(v) {
  if (v === 'home') { const h = $('#dest').value; return h === 'random' || h === 'world' ? null : spotById(h); }
  if (v === 'random') return null;
  return spotById(v);
}
const newSeed = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

let bingoDraft = null;
// Panneau de grille déplaçable (glisser l'en-tête) et réductible ; position gardée en localStorage
const PANEL_POS = 'superspot.bingoPos', PANEL_MIN = 'superspot.bingoMin';
function placePanel(p, x, y) {
  const r = p.getBoundingClientRect();
  x = Math.max(4, Math.min(window.innerWidth - r.width - 4, x));
  y = Math.max(4, Math.min(window.innerHeight - 40, y));
  Object.assign(p.style, { left: `${x}px`, top: `${y}px`, right: 'auto', transform: 'none' });
}
function initPanelDrag() {
  const p = $('#bingo-panel');
  try { if (localStorage.getItem(PANEL_MIN)) p.classList.add('min'); } catch (e) { /* rien */ }
  let drag = null;
  p.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.bingo-head') || e.target.closest('button')) return;
    const r = p.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    p.setPointerCapture(e.pointerId); p.classList.add('dragging'); e.preventDefault();
  });
  p.addEventListener('pointermove', (e) => { if (drag) placePanel(p, e.clientX - drag.dx, e.clientY - drag.dy); });
  const end = () => {
    if (!drag) return; drag = null; p.classList.remove('dragging');
    try { localStorage.setItem(PANEL_POS, JSON.stringify({ x: parseFloat(p.style.left), y: parseFloat(p.style.top) })); } catch (e) { /* rien */ }
  };
  p.addEventListener('pointerup', end); p.addEventListener('pointercancel', end);
}
function restorePanelPos() {
  const p = $('#bingo-panel');
  try { const o = JSON.parse(localStorage.getItem(PANEL_POS) || 'null'); if (o && Number.isFinite(o.x)) placePanel(p, o.x, o.y); } catch (e) { /* rien */ }
}
function initBingoUi() {
  const pr = bingoPrefs();
  bingoDraft = { variant: MX.BINGO_VARIANTS[pr.variant] ? pr.variant : 'classic', size: +pr.size === 4 ? 4 : 3, goal: MX.BINGO_GOALS[pr.goal] ? pr.goal : 'line', ms: [0, 180000, 300000, 600000].includes(+pr.ms) ? +pr.ms : 300000, seed: newSeed() };
  const v = $('#bingo-variant');
  v.innerHTML = '';
  for (const [k, x] of Object.entries(MX.BINGO_VARIANTS)) v.appendChild(new Option(x.name, k));
  v.value = bingoDraft.variant;
  v.addEventListener('change', () => { bingoDraft.variant = v.value; renderBingoDraft(); });
  fillSeg('#bingo-size', [[3, '3 × 3'], [4, '4 × 4']], bingoDraft.size);
  fillSeg('#bingo-goal', Object.entries(MX.BINGO_GOALS).map(([k, x]) => [k, x.name]), bingoDraft.goal);
  fillSeg('#bingo-time', [[180000, '3 min'], [300000, '5 min'], [600000, '10 min'], [0, '∞ Illimité']], bingoDraft.ms);
  onSeg('#bingo-size', (x) => { bingoDraft.size = +x; renderBingoDraft(); });
  onSeg('#bingo-goal', (x) => { bingoDraft.goal = x; renderBingoDraft(); });
  onSeg('#bingo-time', (x) => { bingoDraft.ms = +x; renderBingoDraft(); });
  $('#btn-bingo-reroll').addEventListener('click', () => { bingoDraft.seed = newSeed(); bingoDraft.rand = null; renderBingoDraft(); });
  $('#bingo-dest').addEventListener('change', () => { bingoDraft.rand = null; renderBingoDraft(); });
  $('#btn-start-bingo').addEventListener('click', () => {
    $('#home-error').textContent = '';
    $('#bingo-error').textContent = '';
    bingoDraft.seed = newSeed();
    bingoDraft.rand = null;
    fillDest('#bingo-dest');
    renderBingoDraft();
    openModal('#modal-bingo');
  });
  $('#btn-bingo-cancel').addEventListener('click', () => closeModal('#modal-bingo'));
  $('#btn-bingo-go').addEventListener('click', startBingo);
  $('#duel-bar').addEventListener('click', (e) => { if (e.target.closest('#bingo-chip')) bingoPanel(!bingoPanelOpen()); });
  $('#bingo-panel').addEventListener('click', (e) => {
    const cell = e.target.closest('.bingo-cell[data-i]');
    if (cell && state.bingo && !cell.classList.contains('done') && bingoJokers()) { useJoker(+cell.dataset.i); return; }
    if (e.target.closest('.bingo-close')) bingoPanel(false);
    else if (e.target.closest('.bingo-min')) { const p = $('#bingo-panel'); p.classList.toggle('min'); try { localStorage.setItem(PANEL_MIN, p.classList.contains('min') ? '1' : ''); } catch (er) { /* rien */ } }
  });
  initPanelDrag();
  initWantedUi();
  initDailyUi();
  initContractsUi();
}
function renderBingoDraft() {
  const d = bingoDraft;
  const spot = bingoSpot();
  d.grid = MX.bingoGrid(d.variant, d.size, d.seed, spot && spot.country);
  $('#bingo-variant-desc').textContent = MX.BINGO_VARIANTS[d.variant].desc;
  const card = $('#bingo-card');
  card.className = `bingo-grid s${d.size}`;
  $('#modal-bingo .bingo-wide').classList.toggle('s4', d.size === 4); // 4×4 : Destination remonte sous « Pour gagner »
  card.innerHTML = bingoCellsHtml({ grid: d.grid });
  const X = P.CONFIG.xp;
  $('#bingo-meta').textContent = `${spot ? `📍 ${spot.name} · ` : ''}⏱ ${d.ms ? fmtClock(d.ms) : 'sans chrono'} · ${MX.BINGO_GOALS[d.goal].desc} · ${X.bingoCell} XP par case, +${X.bingoWin} XP au Bingo`;
}

// ---------- Aiguillage commun (appelé par game.js) ----------
function modeStarted(resumed) { if (state.bingo) bingoStarted(resumed); else if (state.wanted) wantedStarted(resumed); else if (state.daily) dailyStarted(resumed); }
function modeChipHtml() { return state.bingo ? bingoChipHtml() : state.wanted ? wantedChipHtml() : state.daily ? dailyChipHtml() : ''; }
function modeOnCar(shot) { if (state.bingo) bingoOnCar(shot); else if (state.wanted) wantedOnCar(shot); else if (state.daily) dailyOnCar(shot); }
function modeResults() { bingoResults(); wantedResults(); dailyResults(); }
const pendingShots = () => state.shots.filter((x) => x.car && x.car.status === 'pending').length;
function needGemini(errSel) {
  readIdentity();
  if (state.demo) { $(errSel).textContent = 'Ce mode a besoin de la reconnaissance Gemini : il ne marche pas en mode démo.'; return false; }
  if (!state.geminiKey) { $(errSel).textContent = 'Ajoute ta clé Gemini sur l\'accueil : c\'est elle qui reconnaît les voitures.'; return false; }
  return true;
}
let bingoCelebration = null;
function bingoCelebrating(){return !!bingoCelebration&&bingoCelebration.token===state.bingo;}
function waitBingoCelebration(){return bingoCelebrating()?bingoCelebration.done:Promise.resolve();}
function burst(kicker, title, duration, onEnd) {
  const box = $('#bingo-burst');
  box.innerHTML = `<div class="bingo-burst-card"><div class="reveal-flash"></div><p>${esc(kicker)}</p><h1>${esc(title)}</h1></div>`;
  box.hidden = false;
  clearTimeout(burst.t);
  const finish=()=>{box.hidden=true;onEnd?.();};
  // Start the full viewing interval after the browser has painted the victory.
  if(onEnd){requestAnimationFrame(()=>requestAnimationFrame(()=>{burst.t=setTimeout(finish,duration);}));}
  else burst.t=setTimeout(finish,duration??(reducedMotion()?1500:2600));
}
// Objectif atteint : on arrête le chrono, puis on passe au choix des photos
function endHunt(token, delay = 2700) {
  if (state.live) return; // en duel, la manche continue jusqu'au chrono
  if (state.timed) { state.timed.over = true; renderTimedBar(); }
  setTimeout(() => { if ($('#screen-game').classList.contains('active') && (state.bingo === token || state.wanted === token)) { hidePreview(); bingoPanel(false); goToSelection(); } }, delay);
}

// Destination du Bingo : en « aléatoire », la ville est tirée dès la préparation pour adapter la grille au lieu
function bingoSpot() {
  const v = $('#bingo-dest').value;
  const s = destSpot(v);
  if (s) return s;
  if (v === 'random' || (v === 'home' && $('#dest').value === 'random')) {
    if (!bingoDraft.rand) bingoDraft.rand = SPOTS[Math.floor(Math.random() * SPOTS.length)];
    return bingoDraft.rand;
  }
  return null;
}
async function startBingo() {
  if (!needGemini('#bingo-error')) return;
  const d = bingoDraft;
  try { localStorage.setItem(BINGO_PREFS, JSON.stringify({ variant: d.variant, size: d.size, goal: d.goal, ms: d.ms })); } catch (e) { /* rien */ }
  closeModal('#modal-bingo');
  const spot = bingoSpot();
  await startGame(d.ms, { spot, bingo: { grid: MX.bingoGrid(d.variant, d.size, d.seed, spot && spot.country), goal: d.goal, ms: d.ms, won: false, known: typeof profile === 'object' && profile ? Object.keys(profile.discoveries || {}) : [] } });
}

// Appelé quand la séance démarre (ou reprend après F5)
function bingoStarted(resumed) {
  renderBingoPanel();
  renderTimedBar();
  // sur grand écran la grille reste ouverte ; sur téléphone elle s'ouvre au début puis se range
  bingoPanel(true);
  if (!resumed) {
    const g = MX.BINGO_GOALS[state.bingo.goal];
    toast(`🎯 Car Bingo : ${g.name.toLowerCase()} ${state.bingo.ms ? `en ${fmtClock(state.bingo.ms)}` : 'sans chrono'}. Chaque voiture reconnue coche ses cases !`, 4000);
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
  p.hidden = !(on && (state.bingo || state.wanted || state.daily) && $('#screen-game').classList.contains('active'));
  if (!p.hidden) { if (state.bingo) renderBingoPanel(); else if (state.wanted) renderWantedPanel(); else renderDailyPanel(); restorePanelPos(); }
  const chip = $('#bingo-chip');
  if (chip) chip.classList.toggle('on', !p.hidden);
}

// Drapeaux en image (Windows n'affiche pas les émojis drapeaux) : fichier local si présent, sinon flagcdn
const LOCAL_FLAGS = ['cn', 'cz', 'de', 'es', 'fr', 'gb', 'it', 'jp', 'ro', 'ru', 'se', 'us'];
function bingoFlag(cc) { return LOCAL_FLAGS.includes(cc) ? `<img class="flag" src="img/flags/${cc}.svg" alt="${cc.toUpperCase()}" width="26" height="17">` : flagHtml(cc); }
const bingoTentative = new WeakMap(); // uncertain previews never count towards a victory
function bingoCellsHtml(b, flash = []) {
  const s = MX.bingoState(b.grid);
  const tentative=bingoTentative.get(b);
  return b.grid.cells.map((c, i) => {
    const cr = MX.criterion(c.id);
    const shot = c.shot && state.shots.find((x) => x.id === c.shot);
    const by = shot && (shot.car?.label || shot.bingoEvidence?.label) || '';
    const pending=!c.shot&&tentative&&[...tentative.values()].some(xs=>xs.includes(i));
    return `<div data-i="${i}" class="bingo-cell${c.shot ? ' done' : pending ? ' bingo-checking' : ''}${s.lineCells.includes(i) ? ' line' : ''}${flash.includes(i) ? ' flash' : ''}" title="${esc(cr ? cr.label : c.id)}${by ? ` · ${esc(by)}` : ''}">
      <span class="bc-icon">${cr ? (cr.type === 'country' ? bingoFlag(c.id.split(':')[1]) : cr.icon) : '❔'}</span><span class="bc-label">${esc(cr ? cr.label : c.id)}</span>${c.shot ? '<span class="bc-check">✓</span>' : pending ? '<span class="bc-check" title="Vérification Gemini en cours">⏳</span>' : ''}</div>`;
  }).join('');
}

function renderBingoPanel(flash) {
  const b = state.bingo;
  const p = $('#bingo-panel');
  if (!b || !p) return;
  const s = MX.bingoState(b.grid);
  const g = MX.BINGO_GOALS[b.goal];
  p.innerHTML = `<div class="bingo-head"><b>🎯 ${esc(MX.BINGO_VARIANTS[b.grid.variant].name)}</b><span class="muted small">Objectif : ${esc(g.name.toLowerCase())} · ${s.filled}/${s.total}</span><button class="bingo-min" type="button" aria-label="Réduire / agrandir" title="Réduire / agrandir"></button></div>
    <div class="bingo-grid s${b.grid.size}">${bingoCellsHtml(b, flash)}</div>
    <p class="bingo-foot muted small">${bingoJokers() ? `🎲 <b>Joker</b> (${bingoJokers()}) : clique sur une case non cochée pour la changer. ` : ''}Photographie une voiture : Gemini la reconnaît et coche toutes les cases qu'elle remplit.</p>`;
  p.classList.toggle('jokers', !!bingoJokers());
}
// Jokers : 1 en 3×3, 2 en 4×4, pour changer une case trop difficile
function bingoJokers() {
  const b = state.bingo;
  if (!b || state.live || b.won) return 0;
  if (b.jokers == null) b.jokers = b.grid.size === 4 ? 2 : 1;
  return b.jokers;
}
function useJoker(i) {
  const b = state.bingo;
  if (!bingoJokers()) return;
  const id = MX.bingoSwap(b.grid, i, b.jokers);
  if (!id) return;
  b.jokers--;
  bingoTentative.delete(b);
  if (typeof saveSolo === 'function') saveSolo();
  renderBingoPanel([i]);
  renderTimedBar();
  toast(`🎲 Nouvelle case : ${MX.criterion(id).label}`, 2500);
}

// Une photo vient d'être identifiée
// En solo, la grille ne compte que les reconnaissances définitives (Flash-Lite fiable ou analyse détaillée).
// En duel, le comportement d'aperçu précédent reste conservé.
function bingoOnCar(shot, provisional) {
  const b=state.bingo;
  if(!b||!state.shots.includes(shot)||(!state.live&&b.won))return;
  const early=!!provisional&&!state.live;
  const car=provisional||shot.car;
  const ok=car?.status==='ok'&&car.src==='gemini';
  let pending=bingoTentative.get(b);
  if(!pending)bingoTentative.set(b,pending=new Map());
  pending.delete(shot.id);
  if(early){
    const hits=MX.bingoFastHits(b.grid,shot.id,car,b.known);
    if(!hits.length){
      const possible=MX.bingoFastHits(b.grid,shot.id,car,b.known,.70);
      if(possible.length)pending.set(shot.id,possible);
      if(bingoPanelOpen())renderBingoPanel();
      return;
    }
    // A high-confidence visible criterion is accepted independently of price/rarity.
    shot.bingoEvidence={...car,bingoFast:true};
  }
  const prev=[];
  b.grid.cells.forEach((c,i)=>{if(c.shot===shot.id){prev.push(i);c.shot=null;}});
  const all=ok?MX.bingoApply(b.grid,shot.id,early?shot.bingoEvidence:car,true,b.known):[];
  const hits=all.filter(i=>!prev.includes(i));
  renderTimedBar();
  if(hits.length){
    toast('✅ '+hits.map(i=>MX.criterion(b.grid.cells[i].id).label).join(' · '),2600);
    if(bingoPanelOpen()||window.innerWidth>=760){bingoPanel(true);renderBingoPanel(hits);}
  }else if(bingoPanelOpen())renderBingoPanel();
  if((!provisional||early)&&!b.won&&MX.bingoWon(b.grid,b.goal))bingoWin();
  if(!provisional||early||state.live)saveSolo();
}

function bingoPhotoRemoved(id){
  const b=state.bingo;
  if(!b||b.won)return;
  bingoTentative.get(b)?.delete(id);
  for(const c of b.grid.cells)if(c.shot===id)c.shot=null;
  // Another already-recognised photo can fulfil the freed criteria.
  for(const shot of state.shots){
    const car=shot.car?.status==='ok'?shot.car:shot.bingoEvidence;
    if(car?.src==='gemini'){
      for(const c of b.grid.cells)if(c.shot===shot.id)c.shot=null;
      MX.bingoApply(b.grid,shot.id,car,true,b.known);
    }
  }
  if(bingoPanelOpen())renderBingoPanel();
  renderTimedBar();
  saveSolo();
}

function bingoWin() {
  const b = state.bingo;
  if (!b || b.won) return;
  b.won = true;
  const full = MX.bingoState(b.grid).full;
  const screen=document.body.dataset.screen;
  if(!['screen-game','screen-select','screen-edit'].includes(screen))return;
  const duration=3500;
  if(state.live){burst(full?'Carton plein !':'Objectif atteint','BINGO !',duration);return;}
  clearTimeout(shoot._done); // the 10th-photo timer must never cut off a victory
  if(state.timed){state.timed.over=true;renderTimedBar();}
  let resolve;
  const celebration={token:b,done:new Promise(r=>{resolve=r;})};
  bingoCelebration=celebration;
  $('#bingo-burst').classList.add('bingo-celebrating');
  burst(full?'Carton plein !':'Objectif atteint','BINGO !',duration,()=>{
    $('#bingo-burst').classList.remove('bingo-celebrating');
    if(bingoCelebration===celebration)bingoCelebration=null;
    if(state.bingo===b&&$('#screen-game').classList.contains('active'))goToSelection();
    resolve();
  });
}

// Résultats : grille finale + XP (une fois par partie)
function bingoResults() {
  const box = $('#results-bingo');
  const b = state.bingo;
  if (!b) { if (!state.wanted && !state.daily) box.hidden = true; return; }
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
  const seed = newSeed();
  let w = MX.wantedPick(diff, seed);
  for (let i = 0; i < 5 && wantedDraft && w.target === wantedDraft.target; i++) w = MX.wantedPick(diff, seed + i); // « Autre cible » change vraiment
  wantedDraft = w;
  document.querySelectorAll('#wanted-diff [data-diff]').forEach((b) => b.classList.toggle('on', b.dataset.diff === diff));
  const D = MX.WANTED[diff];
  const c = MX.criterion(w.target);
  const hints = MX.wantedHints(w);
  $('#wanted-desc').textContent = D.desc;
  $('#wanted-card').innerHTML = `<h3>${esc(c.label)}</h3>
    ${hints.length ? `<ul class="wanted-hints">${hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : '<p class="wanted-hints">Aucun indice.</p>'}
    <p class="wanted-meta">⏱ ${fmtClock(w.ms)} · +${D.xp} XP si tu la trouves</p>`;
  // destination : imposée en Facile, conseillée sinon
  fillDest('#wanted-dest', w.spots, diff === 'easy');
  if (diff !== 'easy') $('#wanted-dest').value = w.spots[0] || 'home';
}
async function startWanted() {
  if (!needGemini('#wanted-error')) return;
  const w = wantedDraft;
  const spot = destSpot($('#wanted-dest').value);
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
  $('#bingo-panel').innerHTML = `<div class="bingo-head"><b>🔎 Wanted · ${w.duel ? 'Duel' : esc(MX.WANTED[w.diff].name)}</b><span class="muted small"></span><button class="bingo-min" type="button" aria-label="Réduire / agrandir" title="Réduire / agrandir"></button></div>
    <div class="wanted-card${w.found ? ' found' : ''}"><p class="wanted-kicker">${w.found ? 'Trouvée !' : 'Avis de recherche'}</p><h3>${esc(c ? c.label : '?')}</h3>
    ${(w.hints || []).length ? `<ul class="wanted-hints">${w.hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}</div>
    <p class="bingo-foot muted small">${w.duel ? (w.found ? 'Trouvée ! Ton score de manche est fixé. Continue tes photos jusqu\'à la fin du chrono.' : 'Le plus rapide marque le plus : 100 points + 1 point par seconde restante quand Gemini la reconnaît.') : w.found ? 'Bien joué ! Choisis maintenant tes 3 meilleures photos.' : 'Photographie-la : dès que Gemini la reconnaît, la traque est gagnée. Supprime une photo ratée pour en reprendre une.'}</p>`;
}
function wantedOnCar(shot, provisional) {
  const w = state.wanted;
  const car = provisional || shot.car;
  renderTimedBar();
  if (!w || w.found || !car || car.status !== 'ok' || car.src !== 'gemini' || !state.shots.includes(shot)) return;
  if (!MX.wantedMatch(w, car)) return;
  w.found = { shot: shot.id, label: car.label || `${car.brand} ${car.model || ''}`.trim(), t: Date.now() };
  if (state.live) w.found.left = Math.max(0, state.live.endsAt - Date.now()); // duel : le temps restant compte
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

// =====================================================================
//  Défi du jour : même destination, même départ, même thème pour tous
// =====================================================================
const todayKey = () => MX.dayKey(Date.now());
function dailyToday() { return MX.dailyChallenge(todayKey(), SPOTS); }
function dailyThemeLabel(theme) { const c = MX.criterion(theme); return c ? `${c.icon} ${c.label}` : theme; }
function fmtDay(day) { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long' }); }
function initDailyUi() {
  $('#btn-start-daily').addEventListener('click', () => { $('#home-error').textContent = ''; $('#daily-error').textContent = ''; renderDailyModal(); openModal('#modal-daily'); });
  $('#btn-daily-cancel').addEventListener('click', () => closeModal('#modal-daily'));
  $('#btn-daily-go').addEventListener('click', startDaily);
  renderDailyButton();
}
function renderDailyButton() {
  const b = $('#btn-start-daily');
  if (!b) return;
  const e = profile.daily && profile.daily.days && profile.daily.days[todayKey()];
  b.classList.toggle('done', !!e);
  const st = $('#daily-state') || b;
  st.innerHTML = e && e.score != null ? `<span class="daily-badge">${e.score} pts</span>` : e ? '<span class="daily-badge">joué</span>' : '<span class="daily-badge new">nouveau</span>';
}
function renderDailyModal() {
  const ch = dailyToday();
  const spot = spotById(ch.spot);
  const d = profile.daily || {};
  const e = d.days && d.days[ch.day];
  const P1 = MX.DAILY_POINTS;
  $('#daily-body').innerHTML = `<p class="daily-date">${esc(fmtDay(ch.day))}</p>
    <div class="daily-card">
      <div class="daily-row"><span>Destination</span><b>${flagHtml((spot.country || '').toLowerCase())} ${esc(spot.name)}</b></div>
      <div class="daily-row"><span>Durée</span><b>⏱ ${fmtClock(ch.ms)}</b></div>
      <div class="daily-row"><span>Thème du jour</span><b>${esc(dailyThemeLabel(ch.theme))} · points ×2</b></div>
    </div>
    <p class="muted small">Tout le monde part du même endroit, dans la même direction. Seules tes 3 photos gardées comptent : points selon la rareté du modèle reconnu (${Object.entries(P1).map(([k, v]) => `${esc(P.CONFIG.rarity[k].name)} ${v}`).join(', ')}), doublés si la voiture colle au thème. Un même modèle ne compte qu'une fois.</p>
    <p class="daily-status">${e && e.score != null ? `✅ Défi du jour terminé : <b>${e.score} pts</b>. Tu peux rejouer pour t'entraîner, sans changer ton score.` : e ? '⚠️ Tentative officielle déjà commencée aujourd\'hui. Tu peux rejouer pour t\'entraîner.' : '🎯 Ta première partie d\'aujourd\'hui est la tentative officielle. Si tu l\'abandonnes, elle compte quand même.'}</p>
    <p class="muted small">Record : <b>${d.best || 0} pts</b> · série en cours : <b>${d.last === ch.day || d.last === MX.dayBefore(ch.day) ? d.streak || 0 : 0} jour(s)</b> · meilleure série : <b>${d.bestStreak || 0}</b></p>`;
  $('#btn-daily-go').textContent = e ? 'Rejouer (entraînement)' : 'Relever le défi';
}
async function startDaily() {
  if (!needGemini('#daily-error')) return;
  const ch = dailyToday();
  const base = spotById(ch.spot);
  const spot = { ...base, points: [base.points[ch.point]], fixedHeading: ch.heading };
  closeModal('#modal-daily');
  const ok = await startGame(ch.ms, { spot, daily: { ...ch, official: false } });
  renderDailyButton();
  return ok;
}
function dailyStarted(resumed) {
  if (!resumed) {
    state.daily.official = MX.dailyBegin(profile, state.daily.day);
    if (state.daily.official) saveProfile();
  }
  applyMoveMode();
  renderTimedBar();
  if (!resumed) toast(`📅 Défi du jour${state.daily.official ? '' : ' (entraînement)'} : ${fmtClock(state.daily.ms)}. Thème : ${MX.criterion(state.daily.theme).label.toLowerCase()} (points ×2) !`, 4000);
}
function dailyChipHtml() {
  const pending = pendingShots();
  return `<button class="bingo-chip${bingoPanelOpen() ? ' on' : ''}" id="bingo-chip" type="button" title="Voir le défi du jour">📅 <b>${esc(MX.criterion(state.daily.theme).label)}</b> ×2${state.daily.official ? '' : ' · entraînement'}${pending ? ` · <span class="bingo-pending">⏳ ${pending}</span>` : ''}</button>`;
}
function dailyLive() {
  return MX.dailyScore(state.shots.filter((x) => x.car && x.car.status === 'ok').map((x) => x.car), state.daily.theme);
}
function renderDailyPanel() {
  const dl = state.daily;
  const rows = dailyLive().rows.filter((r) => r.pts).sort((a, b) => b.pts - a.pts);
  $('#bingo-panel').innerHTML = `<div class="bingo-head"><b>📅 Défi du jour${dl.official ? '' : ' · entraînement'}</b><span class="muted small"></span><button class="bingo-min" type="button" aria-label="Réduire / agrandir" title="Réduire / agrandir"></button></div>
    <div class="wanted-card"><p class="wanted-kicker">Thème · points ×2</p><h3>${esc(dailyThemeLabel(dl.theme))}</h3></div>
    ${rows.length ? `<ul class="daily-list">${rows.slice(0, 6).map((r) => `<li><span>${r.bonus ? '⭐ ' : ''}${esc(r.label)}</span><b>${r.pts}</b></li>`).join('')}</ul>` : ''}
    <p class="bingo-foot muted small">Ce sont tes 3 photos gardées qui comptent à la fin. Garde les voitures les plus rares, et celles qui collent au thème.</p>`;
}
function dailyOnCar() {
  renderTimedBar();
  if (bingoPanelOpen()) renderDailyPanel();
}
// Résultats : on attend (20 s max) la reconnaissance des photos gardées encore en cours
async function dailyResults() {
  const dl = state.daily;
  if (!dl) return;
  const box = $('#results-bingo');
  box.hidden = false;
  const shots = (state.mine || []).slice();
  const waitUntil = Date.now() + 20000;
  box.innerHTML = '<div class="bingo-result"><h2>📅 Défi du jour</h2><p class="muted">Calcul du score…</p></div>';
  while (shots.some((x) => x.car && x.car.status === 'pending') && Date.now() < waitUntil && state.daily === dl) await new Promise((r) => setTimeout(r, 500));
  if (state.daily !== dl) return;
  const sc = MX.dailyScore(shots.map((x) => x.car), dl.theme);
  const r = !state.demo && dl.official ? MX.dailyFinish(profile, dl.day, sc.total) : null;
  const d = profile.daily || {};
  box.innerHTML = `<div class="bingo-result won"><h2>📅 Défi du jour : ${sc.total} pts</h2>
    <p class="muted">${esc(fmtDay(dl.day))} · thème ${esc(MX.criterion(dl.theme).label.toLowerCase())} ×2 · ${dl.official ? (r ? `tentative officielle${r.record ? ' · nouveau record !' : ''} · série : ${r.streak} jour${r.streak > 1 ? 's' : ''}` : 'tentative officielle') : 'entraînement (score non enregistré)'}</p>
    <ul class="daily-list">${sc.rows.map((x) => `<li><span>${x.bonus ? '⭐ ' : ''}${esc(x.label || 'Photo')}${x.why ? ` <i class="muted">(${esc(x.why)})</i>` : x.rarity ? ` <i class="muted">${esc(P.CONFIG.rarity[x.rarity].name)}</i>` : ''}</span><b>${x.pts}</b></li>`).join('')}</ul>
    <p class="muted small">Record : ${d.best || 0} pts · meilleure série : ${d.bestStreak || 0} jour(s). Nouveau défi demain à minuit.</p></div>`;
  renderDailyButton();
  if (r) { queueReveal({ type: 'daily', xp: r.xp, score: r.score, record: r.record, streak: r.streak, levelUp: r.levelUp }); afterProgress(); }
}

// =====================================================================
//  Contrats : commandes de clients, une photo précise à livrer
// =====================================================================
function initContractsUi() {
  $('#contracts-strip').addEventListener('click', () => { renderContracts(); openModal('#modal-contracts'); });
  $('#btn-contracts-close').addEventListener('click', () => closeModal('#modal-contracts'));
  $('#contracts-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-accept],[data-drop]');
    if (!b) return;
    if (b.dataset.accept) MX.contractAccept(profile, b.dataset.accept);
    else MX.contractDrop(profile, b.dataset.drop);
    saveProfile();
    renderContracts();
    renderContractStrip();
  });
  renderContractStrip();
}
function contractConditions(o) {
  const out = o.req.map((x) => { const c = MX.criterion(x); return c ? `${c.icon} ${c.label}` : x; });
  if (o.spot) { const sp = spotById(o.spot); out.push(`📍 À ${sp.name}`); }
  if (o.jury) out.push(`🤖 Note du jury IA d'au moins ${o.jury}/100`);
  return out;
}
const CONTRACT_KIND = { model: 'Commande précise', combo: 'Shooting thématique', report: 'Reportage', cover: 'Couverture' };
function renderContracts() {
  const st = MX.contractState(profile);
  $('#contracts-end').textContent = `Nouvelles offres dans ${fmtLeft(st.end - Date.now())} · ${st.active}/${st.max} contrat${st.max > 1 ? 's' : ''} en cours`;
  $('#contracts-list').innerHTML = st.offers.map((o) => `<div class="contract-card ${o.status}">
      <div class="contract-head"><span class="contract-icon">${esc(o.icon)}</span><div><p class="wanted-kicker">${esc(CONTRACT_KIND[o.kind] || 'Contrat')}</p><b>${esc(o.client)}</b></div><span class="contract-xp">+${o.xp} XP</span></div>
      <ul class="contract-req">${contractConditions(o).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      ${o.status === 'done' ? '<p class="contract-done">✅ Livré</p>'
        : o.status === 'active' ? `<div class="contract-actions"><span class="contract-on">En cours</span><button class="btn small ghost" type="button" data-drop="${o.id}">Abandonner</button></div>`
        : `<button class="btn small primary" type="button" data-accept="${o.id}"${st.active >= st.max ? ' disabled' : ''}>Accepter</button>`}
    </div>`).join('');
}
function renderContractStrip() {
  const box = $('#contracts-strip');
  if (!box) return;
  const st = MX.contractState(profile);
  const done = st.offers.filter((o) => o.status === 'done').length;
  box.innerHTML = `<span><svg class="ico"><use href="#i-contracts"/></svg>Contrats</span><b>En cours ${st.active}/${st.max}</b><b>Livrés ${done}/${st.offers.length}</b><span class="ms-go">›</span>`;
}

// =====================================================================
//  Car Bingo et Wanted en duel : même grille / même cible pour les deux joueurs
// =====================================================================
function duelModeStart(live, resumed) {
  const seed = `${live.code}|${live.round}`;
  if (live.rule === 'bingo') {
    if (!state.bingo || state.bingo.grid.seed !== seed) state.bingo = { grid: MX.bingoGrid('classic', 3, seed), goal: 'max', ms: DUEL_MS, won: false, duel: true };
    state.wanted = null;
  } else if (live.rule === 'wanted') {
    if (!state.wanted || state.wanted.seed !== seed) {
      const target = MX.duelWantedPick(live.spotId, seed);
      const w = { diff: 'normal', target, spots: [], spot: live.spotId, ms: DUEL_MS, seed, found: null, duel: true };
      state.wanted = { ...w, hints: MX.wantedHints(w) };
    }
    state.bingo = null;
  }
  modeStarted(resumed);
  renderDuelBar();
}
// Score de la manche, envoyé à l'adversaire avec les photos
function duelModeScore() {
  if (state.bingo) return MX.duelBingoScore(state.bingo.grid);
  if (state.wanted) return MX.duelWantedScore(state.wanted.found ? state.wanted.found.left : null);
  return 0;
}

initBingoUi();
renderMissionStrip();
// partie de Bingo reprise après F5 avant le chargement de ce fichier
if ((state.bingo || state.wanted || state.daily) && document.body.dataset.screen === 'screen-game') modeStarted(true);
