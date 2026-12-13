const assert = require('node:assert/strict');
const q = require('../gemini-quota');
const store = new Map();
global.localStorage = {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
global.crypto ||= require('node:crypto').webcrypto;
assert.equal(q.seconds('8h44m28.493162657s'),31469);
assert.equal(q.seconds('1m5s'),65);
assert.equal(q.seconds('8.7s'),9);
assert.equal(q.seconds(''),0);
assert.equal(q.seconds('bad'),0);
for (const [from,to] of [
  ['2026-03-08T08:01Z','2026-03-09T07:00Z'],
  ['2026-11-01T07:01Z','2026-11-02T08:00Z']
]) assert.ok(Math.abs(q.midnight(Date.parse(from))-Date.parse(to)) < 1000);
(async()=>{
  let t=Date.parse('2026-12-13T23:16:00Z'),calls=0;
  Date.now=()=>t;
  const key='test-only-credential';
  const send=async()=>{calls++;return 'ok';};
  const limited=async()=>{calls++;throw Object.assign(new Error('per day'),{status:429,retryAfter:31469});};
  await assert.rejects(q.request('flash',key,limited));
  delete require.cache[require.resolve('../gemini-quota')];
  const reload=require('../gemini-quota');
  await assert.rejects(reload.request('flash',key,send),e=>e.skipped&&e.daily&&e.retryAfter===31469);
  assert.equal(calls,1);
  assert.equal(await q.request('lite',key,send),'ok');
  assert.equal(await q.request('flash','different',send),'ok');
  const rows=await q.stats(['flash','lite'],key);
  assert.deepEqual(rows.map(r=>r.count),[1,1]);
  assert.ok(!JSON.stringify([...store]).includes(key));
  t+=31469000;
  assert.equal(await q.request('flash',key,send),'ok');
  assert.equal((await q.stats(['flash'],key))[0].count,1);
  await assert.rejects(q.request('lite',key,()=>Promise.reject(Object.assign(new Error('RPM'),{status:429}))));
  await assert.rejects(q.request('lite',key,send),e=>e.skipped&&e.retryAfter===60);
  t+=60001;
  assert.equal(await q.request('lite',key,send),'ok');
  console.log('Quotas OK');
})().catch(e=>{console.error(e);process.exitCode=1;});
