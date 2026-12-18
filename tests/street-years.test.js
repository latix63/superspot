// Suivi des dates avec réponses Street View simulées, sans clé Google.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const game = require('node:fs').readFileSync(require.resolve('../game.js'), 'utf8');
const fields = {};
let id = 'start', task, calls = 0;
const captured = new Date(2018, 5, 1);
const ctx = {
  Date, LOC: 'fr-FR', stepKeys: { held: [] }, toast() { assert.fail('Message pendant le déplacement'); },
  setTimeout(fn) { task = fn; }, clearTimeout() { task = null; },
  $: k => fields[k] ||= { classList: { contains: () => true, add() {}, remove() {} }, setAttribute() {} },
  state: {
    pano: { getPano: () => id, setPano(x) { id = x; ctx.yearsOnPano(); } },
    sv: { async getPanorama({pano}) {
      calls++;
      return { data: { imageDate:'2026-03', time:pano === 'gap' ? [] : [
        ...(pano === 'same' ? [{pano, date:new Date(2018,2,1)}] : []),
        {pano:pano+'-jan', date:new Date(2018,0,1)}, {pano:pano+'-jun', date:captured},
        {pano:'other', date:new Date(2020,0,1)}] } };
    } }
  }
};
vm.runInNewContext(game.slice(game.indexOf('function panoYears('),game.indexOf('async function openYears(')),ctx);
(async () => {
  ctx.yearsOnPano();
  assert.equal(task,null);
  vm.runInNewContext('preferredDate = new Date(2018,5,1)',ctx);
  const move = async x => { id = x; ctx.yearsOnPano(); await task(); };
  await move('a');
  assert.equal(id,'a-jun');
  assert.equal(task,null);
  id = 'mid';
  ctx.yearsOnPano();
  assert.equal(fields['#year-cur'].textContent,'2018');
  ctx.stepKeys.held.push('ArrowUp');
  await task();
  assert.equal(calls,1);
  ctx.stepKeys.held.length = 0;
  await move('same');
  assert.equal(id,'same');
  await move('gap');
  assert.equal(id,'gap');
  assert.equal(fields['#year-cur'].textContent,'2018');
  assert.match(fields['#btn-year'].title,/2026.*2018 indisponible/);
  await move('b');
  assert.equal(id,'b-jun');
  const stale = move('slow');
  id = 'next';
  ctx.yearsOnPano();
  await stale;
  assert.equal(id,'next');
  ctx.state.noMove = true;
  ctx.yearsOnPano();
  assert.equal(task,null);
  assert.equal(calls,5);
  console.log('Dates Street View OK');
})().catch(e => { console.error(e); process.exitCode = 1; });
