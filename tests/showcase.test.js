const assert = require('node:assert/strict');
const S = require('../showcase');
const mem = new Map();
global.localStorage = {
  getItem: k => mem.get(k), setItem: (k,v) => mem.set(k,v), removeItem: k => mem.delete(k)
};
const shot = at => ({
  at, city: at % 2 ? 'Maranello' : 'Paris', car: 'Huracán',
  img: 'data:image/jpeg;base64,' + Buffer.from('photo' + at).toString('base64'),
  src: 'private'
});
S.save(null, [shot(1), shot(2)]);
S.migrate('a');
assert.equal(S.read(null).length, 0);
assert.equal(S.read('b').length, 0);
const both = S.merge(S.read('a'), [shot(2), shot(3), { at:4, img:'https://example.com' }]);
assert.deepEqual(both.map(x => x.city), ['Maranello', 'Paris', 'Maranello']);
assert.deepEqual(S.merge(both, both), both);
assert.deepEqual(S.merge([], both), both);
assert.ok(!S.pack(both, 'SSP1.data').includes('private'));
assert.equal(S.pack(both, 'x'.repeat(999999)), '');
const recent = S.merge(both, Array.from({length:10}, (_,i) => shot(i)));
assert.deepEqual(recent.map(x => x.at), [9,8,7,6,5,4,3,2]);
console.log('Vitrine OK');
