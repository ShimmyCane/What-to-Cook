const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/parse.js');

test('a spoken list becomes sorted draft items', () => {
  const r = P.parseTranscript('two bags of rice, 12 eggs and half a bottle of milk\nnearly out of flour');
  assert.deepEqual(r.map((d) => [d.name, d.quantity, d.unit, d.stored_location]).slice(0, 3),
    [['rice', 2, 'bags', 'pantry'], ['eggs', 12, '', 'fridge'], ['milk', 0.5, 'bottle', 'fridge']]);
  assert.match(r[3].notes, /running low/);
});
test('blank text gives nothing', () => assert.deepEqual(P.parseTranscript(' \n, '), []));
