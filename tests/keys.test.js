// Deux onglets partagent le stockage. Même sans événement storage,
// un formulaire périmé ne doit ni effacer ni rétablir une ancienne clé.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const game = require('node:fs').readFileSync(require.resolve('../game.js'), 'utf8');
const segment = (a,b) => game.slice(game.indexOf(a), game.indexOf(b,game.indexOf(a)));
const store = new Map([['maps','test-maps']]);
function tab() {
  const fields = {};
  const ctx = {
    KEY_STORAGE:'maps', GEMINI_KEY_STORAGE:'gemini', NAME_STORAGE:'name',
    state:{}, recognitionCache:new Map(), pendingLaunch:null,
    localStorage:{ getItem:k=>store.get(k), setItem:(k,v)=>store.set(k,v), removeItem:k=>store.delete(k) },
    $:id=>fields[id] ||= {value:''}, closeModal(){}, toast(){}, confirm:()=>false
  };
  vm.runInNewContext(segment('const keyFields =','function goHome()') +
    segment('function saveSettings()', '// Vérifie pseudo') +
    "refreshKeys(); this.edit = v => { $('#gemini-key').value=v; editedKeys.add('#gemini-key'); };", ctx);
  return ctx;
}
const a = tab(), b = tab();
a.edit('one');
a.saveSettings();
b.readIdentity();
assert.equal(b.state.geminiKey,'one');
b.edit('');
b.saveSettings();
assert.equal(store.get('gemini'),'one');
a.edit('two');
a.saveSettings();
b.saveSettings();
assert.equal(b.state.geminiKey,'two');
b.removeGeminiKey();
assert.equal(store.get('gemini'),'two');
b.confirm = () => true;
b.removeGeminiKey();
a.saveSettings();
assert.equal(store.has('gemini'),false);
assert.equal(store.get('maps'),'test-maps');
console.log('Clés OK');
