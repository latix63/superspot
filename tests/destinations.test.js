// node tests/destinations.test.js — réponses Street View simulées, sans clé.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const game = fs.readFileSync(require.resolve('../game.js'), 'utf8');
const data = fs.readFileSync(require.resolve('../data.js'), 'utf8');
const segment = (a,b) => game.slice(game.indexOf(a), game.indexOf(b,game.indexOf(a)));
const ctx = {
  state: { sv:{}, spot:{id:'paris'}, origin:{pano:'previous'} },
  google:{maps:{StreetViewSource:{GOOGLE:'google'},StreetViewPreference:{NEAREST:'nearest'}}},
  r1:Math.round, rand:()=>0, setLoading(){}, closeModal(){}, toast(){}, showPano(){}, sendStatus(){}, $:()=>({})
};
vm.runInNewContext(data + '\nthis.spots=SPOTS;\n' +
  segment('async function findPanorama','// Si le joueur arrive') +
  segment('function setHudSpot','// Départ imposé'), ctx);
const { spots, state, travelTo } = ctx;
for (const id of ['riyad','koweit','bakou']) assert.ok(!spots.some(s=>s.id===id));
assert.ok(spots.every(s=>s.points.length));
assert.equal(new Set(spots.map(s=>s.id)).size,spots.length);
(async () => {
  const spot = spots[0];
  let calls = 0;
  state.sv.getPanorama = async () => { calls++; throw {code:'ZERO_RESULTS'}; };
  assert.equal(await travelTo(spot),false);
  assert.equal(calls,spot.points.length*3);
  assert.equal(state.spot.id,'paris');
  assert.equal(state.origin.pano,'previous');
  state.sv.getPanorama = async () => ({data:{location:{pano:'a'},links:[]}});
  assert.equal(await travelTo(spot),false);
  state.sv.getPanorama = async () => ({data:{location:{pano:'a'},links:[{pano:'b'}]}});
  assert.equal(await travelTo(spot),true);
  assert.equal(state.start.p,'a');
  assert.equal(state.spot,spot);
  calls = 0;
  state.sv.getPanorama = async () => { calls++; throw Error('REQUEST_DENIED'); };
  await assert.rejects(travelTo(spot,true),/REQUEST_DENIED/);
  assert.equal(calls,1);
  console.log('Destinations OK');
})().catch(err=>{console.error(err);process.exitCode=1;});
