// node tests/duel.test.js — deux joueurs, horloge et réseau contrôlés
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(require.resolve('../game.js'), 'utf8');
const segment = (a, b) => source.slice(source.indexOf(a), source.indexOf(b, source.indexOf(a)));
function player(role) {
  const timers = new Set(), out = [], store = new Map();
  const ctx = {
    state: { shots: [], name: role, demo: true }, KEEP: 3, ROUNDS: 3, SAVE_KEY: 'test',
    localStorage: { setItem: (k,v) => store.set(k,v), removeItem: k => store.delete(k) },
    setTimeout: fn => { timers.add(fn); return fn; }, clearTimeout: fn => timers.delete(fn),
    relayPost: msg => out.push(msg), autoRule: () => false, renderDuelBar() {},
    renderDelivery() {}, maybeStartRating() {}, maybeVerdict() {},
    clamp: (x,a,b) => Math.min(b,Math.max(a,x)),
    packShot: x => ({p:x.pano}), $: () => ({classList:{contains:()=>false}}),
    nextRound() { if (live.ready && live.oppReady) ctx.started++; }, started: 0,
  };
  vm.runInNewContext(segment('function newLive(', 'function loadSaved(') +
    segment('const reliableTypes =', 'function renderDelivery(') +
    segment('function transmit(', 'function sendStatus(') +
    segment('function onDuelMessage(', 'function sendSync(') +
    segment('function readyForNextRound(', 'async function nextRound('), ctx);
  const live = ctx.newLive(role, 'ABCDE', role);
  Object.assign(live, { transport:'relay', phase:'game' });
  return { ctx, live, out, store, tick() {
    for (const fn of [...timers]) { timers.delete(fn); fn(); }
  }};
}
const host = player('host'), guest = player('guest');
host.ctx.state.shots = [{id:'s1', pano:'p1', src:'private-url'}];
host.ctx.saveDuel();
assert.equal(host.store.get('test').includes('private-url'), false);
assert.equal(JSON.parse(host.store.get('test')).draft.shots[0].p, 'p1');
guest.live.myPacked = [{p:'p1'}];
guest.live.phase = 'rating';
guest.ctx.state.rating = {notes:[8],index:0};
guest.ctx.saveDuel();
assert.deepEqual(JSON.parse(guest.store.get('test')).draft.notes,[8]);
for (const packet of [{t:'done',r:1,photos:[{p:'p2'}]}, {t:'notes',r:1,notes:[8]}]) {
  host.ctx.send(packet);
  host.out.shift(); // première transmission perdue
  host.tick();
  guest.ctx.onDuelMessage(host.out.shift());
  guest.out.shift(); // acquittement perdu
  host.tick();
  guest.ctx.onDuelMessage(host.out.shift());
  host.ctx.onDuelMessage(guest.out.shift());
  host.tick();
  assert.equal(host.out.length,0);
}
assert.equal(guest.live.oppNotes[0],8);
guest.ctx.onDuelMessage({t:'notes',r:1,notes:[1]});
assert.equal(guest.live.oppNotes[0],8);
host.live.phase = 'result';
host.ctx.readyForNextRound();
assert.equal(host.ctx.started,0);
host.ctx.onDuelMessage({t:'ready',r:1});
assert.equal(host.ctx.started,1);
host.ctx.resetRound(host.live,2);
host.ctx.onDuelMessage({t:'ready',r:1});
assert.equal(host.live.oppReady,false);
assert.equal(host.live.pending.size,0);
console.log('Duel OK');

// Une coupure permet une reprise, Annuler ne doit jamais la relancer.
const session = new Map();
const {ctx,live,store} = player('guest');
Object.assign(ctx, {
  SAVE_TTL: 1800000,
  sessionStorage: {getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)},
  leaveDuel(){ ctx.state.live=null; }, closeModal(){},
});
ctx.localStorage.getItem = k=>store.get(k);
vm.runInNewContext(segment('function loadSaved(', 'const helloMsg'),ctx);
ctx.saveDuel();
const saved = ctx.loadSaved();
assert.equal(ctx.takeAutoDuel(saved),true);
assert.equal(ctx.takeAutoDuel(saved),false);
ctx.saveDuel();
live.back=true;
ctx.cancelDuel();
assert.equal(ctx.loadSaved(),null);
assert.equal(ctx.takeAutoDuel(saved),false);
assert.equal(ctx.state.live,null);
store.set('test',JSON.stringify(saved));
assert.equal(ctx.takeAutoDuel(ctx.loadSaved()),false);
assert.equal(ctx.loadSaved().code,saved.code);
console.log('Annulation et reprise du duel OK');
