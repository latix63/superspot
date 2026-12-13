// node tests/recognition.test.js — orchestration réelle, réseau et horloge simulés.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
require('../cars.js');
const PROGRESS = require('../progress.js');
const game = fs.readFileSync(require.resolve('../game.js'), 'utf8');
const segment = (a,b) => game.slice(game.indexOf(a), game.indexOf(b,game.indexOf(a)));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((ok,fail) => { resolve=ok; reject=fail; });
  return {promise,resolve,reject};
};
const tick = () => new Promise(resolve => setImmediate(resolve));
function setup() {
  const fast=deferred(), hd=deferred(), calls=[], events=[];
  let timer;
  const ctx = {
    PROGRESS, window:{PROGRESS}, performance, console:{info(){},debug(){},warn(){}},
    state:{key:'test',shots:[]}, GEMINI_MODELS:['hd'], GEMINI_FAST_MODELS:['fast'],
    geminiState:'ok', geminiWarned:true, visionWarned:true,
    setTimeout:fn=>{timer=fn;},clearTimeout(){},
    shotJpeg:async (_,size)=>size,
    identifyWithGemini:(size,models)=>{calls.push(size);return models[0]==='fast'?fast.promise:hd.promise;},
    identifyWithVision:async()=>({label:'Vision'}),
    refreshCarTags(){},huntMode:()=>true,modeOnCar:s=>events.push(s.id),registerKept:s=>events.push('kept'+s.id)
  };
  vm.runInNewContext(segment('const provisionalCars =','// Étiquette grise')+
    '\nthis.preview=s=>provisionalCars.get(s);',ctx);
  function shoot(id,heading=0) {
    const s={id,pano:'a',heading,pitch:1,fov:60,kept:true};
    ctx.state.shots.push(s);
    return {s,result:ctx.identifyCar(s)};
  }
  return {ctx,shoot,fast,hd,calls,events,expire:()=>timer()};
}
const quick={brand:'Peugeot',model:'308',label:'Peugeot 308',generation:'III',confidence:.95};
const precise={...quick,label:'Peugeot 308 III',value:21000};
(async()=>{
  {
    const {ctx,shoot,fast,hd,events,calls}=setup();
    const a=shoot('1'), b=shoot('2');
    fast.resolve(quick); await tick();
    assert.equal(ctx.preview(a.s).label,'Peugeot 308 (2021–)');
    assert.equal(ctx.preview(b.s).rarity,'C');
    assert.equal(a.s.car.status,'pending');
    assert.deepEqual(events,[]);
    hd.resolve(precise); await Promise.all([a.result,b.result]);
    assert.equal(ctx.preview(a.s),undefined);
    assert.equal(a.s.car.value,21000);
    assert.deepEqual(events,['kept1','1','kept2','2']);
    await shoot('3').result;
    assert.deepEqual(calls.sort(),[1024,512]);
    await shoot('4',.01).result;
    assert.equal(calls.length,4);
  }
  {
    const {shoot,fast,calls,events}=setup();
    const a=shoot('1');
    fast.resolve({...quick,value:21000,color:'rouge',body:'berline',confidence:.90});
    await a.result;
    assert.deepEqual(calls,[512]);
    assert.equal(a.s.car.value,21000);
    assert.equal(a.s.car.years,'2021–');
    assert.equal(events.length,2);
  }
  {
    const {ctx,shoot,fast,hd,calls}=setup();
    const a=shoot('1');
    fast.resolve({...quick,value:21000,color:'rouge',body:'berline',confidence:.70});
    await tick();
    assert.equal(ctx.preview(a.s).value,0);
    hd.resolve(precise);await a.result;
    assert.deepEqual(calls,[512,1024]);
  }
  {
    const {ctx,shoot,fast,hd,calls}=setup();
    const a=shoot('1');
    fast.resolve({...quick,years:'2014-2019',value:21000,color:'rouge',body:'berline'});
    await tick();
    hd.resolve(precise);await a.result;
    assert.deepEqual(calls,[512,1024]);
  }
  {
    const {ctx,shoot,fast,hd}=setup();
    const a=shoot('1'); fast.resolve({...quick,confidence:.2}); await tick();
    assert.equal(ctx.preview(a.s),undefined);
    hd.resolve(precise); await a.result; assert.equal(a.s.car.value,21000);
  }
  {
    const {shoot,fast,hd}=setup();
    const a=shoot('1'); await tick();
    fast.reject(new Error('quota')); hd.reject(new Error('timeout'));
    await a.result; assert.equal(a.s.car.src,'vision');
  }
  {
    const {shoot,fast,hd,expire,events}=setup();
    const a=shoot('1');fast.resolve(quick);await tick();expire();await a.result;
    assert.equal(a.s.car.status,'ok'); hd.resolve(precise);await tick();
    assert.equal(events.length,2);
  }
  {
    const {ctx,shoot,fast,hd,events}=setup();
    const a=shoot('1');ctx.state.shots=[];fast.resolve(null);hd.resolve(precise);await a.result;
    assert.deepEqual(events,[]);
  }
  console.log('Reconnaissance OK');
})().catch(error=>{console.error(error);process.exitCode=1;});
