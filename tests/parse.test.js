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

const S = require('../js/stock.js');
const kinds = (names) => names.map((n) => P.parseLine(n).kind);

test('supply and tool words are recognised, so they never become ingredients', () => {
  const supplies = ['soap', 'dish soap', 'laundry detergent', 'toilet paper', '2 packs of batteries', 'light bulbs', 'shampoo',
    'paper towels', 'trash bags', 'coffee filters', 'sponges', 'toothpaste', 'plastic wrap', 'cat food', 'motor oil'];
  assert.deepEqual(kinds(supplies), supplies.map(() => 'supply'));
  supplies.forEach((n) => assert.equal(S.isFood(P.parseLine(n)), false, n));
  const tools = ['a hammer', 'a screwdriver', 'sauce pan', 'coffee maker', 'bath towel', 'egg whisk'];
  assert.deepEqual(kinds(tools), tools.map(() => 'tool'));
  assert.equal(P.parseLine('batteries').stored_location, 'other');
  assert.equal(P.parseLine('freezer bags').stored_location, 'other');
});

test('food stays food, also when it sounds like something else', () => {
  const food = ['potatoes', 'pancake mix', 'sponge cake', 'rice paper', 'olive oil', 'cooking spray', 'tea bags', 'chicken pot pie', 'yellow onion'];
  food.forEach((n) => assert.ok(['wet', 'dry'].includes(P.parseLine(n).kind), n));
  assert.equal(P.parseLine('potatoes').stored_location, 'pantry');
  assert.equal(P.parseLine('shampoo').category, '');
  assert.equal(P.classify('something else entirely'), null);
});

test('a unit is followed by what it holds', () => {
  const read = (n) => { const d = P.parseLine(n); return [d.quantity, d.unit, d.name]; };
  assert.deepEqual(read('6 rolls of toilet paper'), [6, 'rolls', 'toilet paper']);
  assert.deepEqual(read('a bar of soap'), [1, 'bar', 'soap']);
  assert.deepEqual(read('6 rolls'), [6, '', 'rolls']);
  assert.deepEqual(read('4 granola bars'), [4, '', 'granola bars']);
});

test('"running low" is a whole word, not part of one', () => {
  for (const n of ['pillow', 'plastic wrap', 'slow cooker', 'yellow onion', 'flower seeds']) assert.equal(P.parseLine(n).notes, '', n);
  assert.match(P.parseLine('soap running low').notes, /running low/);
});

test('rows copied from a spreadsheet: tabs or commas, quotes, blanks', () => {
  const tabs = P.parseTable('Soap, unscented\t2\tbar\tUnder the sink\tShelf\r\n\t\t\tLinen closet\r\nRope\r\n\r\n').rows;
  assert.deepEqual(tabs, [
    { name: 'Soap, unscented', quantity: '2', unit: 'bar', place: 'Under the sink', shelf: 'Shelf' },
    { name: '', quantity: '', unit: '', place: 'Linen closet', shelf: '' },
    { name: 'Rope', quantity: '', unit: '', place: '', shelf: '' }]);
  const commas = P.parseTable('"Screws, long",40,,Tool shelf\nGlue,2 tubes\n"12"" ruler"').rows;
  assert.deepEqual(commas.map((r) => [r.name, r.quantity, r.unit, r.place]),
    [['Screws, long', '40', '', 'Tool shelf'], ['Glue', '2', 'tubes', ''], ['12" ruler', '', '', '']]);
  assert.deepEqual(P.parseTable('').rows, []);
});

test('a line of headings says which column is which', () => {
  const t = P.parseTable('Place\tItem\tQty\tBrand\nAttic\tFan\t1\tAcme');
  assert.equal(t.header, true);
  assert.equal(t.extra, true);
  assert.deepEqual(t.rows, [{ name: 'Fan', quantity: '1', unit: '', place: 'Attic', shelf: '' }]);
  assert.equal(P.parseTable('Shelf liner, 2').header, false);
});

test('how many, as typed', () => {
  assert.deepEqual(['', ' 3 ', '0.5', '1/2', '1 1/2', '½', '2½', '1,5', 'a', 'dozen', 'x4'].map(P.amountOf),
    [null, 3, 0.5, 0.5, 1.5, 0.5, 2.5, 1.5, 1, 12, 4]);
  for (const bad of ['some', '-1', '1/0', '3 or 4']) assert.ok(Number.isNaN(P.amountOf(bad)), bad);
});

test('a new place gets a type from its name, and a new thing a likely place', () => {
  assert.deepEqual(['Garage fridge', 'Chest freezer', 'Linen closet', 'Bathroom cabinet', 'Loft', 'Garage shelves', 'Desk drawer', 'Toy box', 'Nook'].map(P.guessType),
    ['fridge', 'freezer', 'closet', 'cabinet', 'attic', 'rack', 'drawer', 'box', 'cabinet']);
  const places = S.STARTING_PLACES;
  const where = (name, kind, location) => {
    const id = P.guessStorage(name, kind, location, places);
    return id ? places.find((p) => p.id === id).name : null;
  };
  assert.equal(where('rice', 'dry', 'pantry'), 'Pantry');
  assert.equal(where('hammer', 'tool', 'other'), 'Tool shelf');
  assert.equal(where('frying pan', 'tool', 'other'), null);
  assert.equal(where('dish soap', 'supply', 'other'), 'Under the sink');
  assert.equal(where('toilet paper', 'supply', 'other'), 'Supply closet');
  assert.equal(where('bandages', 'supply', 'other'), 'Medicine cabinet');
  assert.equal(where('potting soil', 'supply', 'other'), 'Garden shed');
});

test('bought again: the line in stock first, else the latest, and its numbers when counted the same way', () => {
  const line = (o) => Object.assign({ name: 'Soap', status: 'used_up', unit: 'bar', updated_at: '2026-01-01T00:00:00Z' }, o);
  const old = line({}), newer = line({ updated_at: '2026-02-01T00:00:00+00:00' }), here = line({ status: 'in_stock' });
  assert.equal(P.previousLine(' soap ', [old, newer]), newer);
  assert.equal(P.previousLine('Soap', [newer, here]), here);
  assert.equal(P.previousLine('Rope', [old]), null);
  const before = line({ category: 'bath', shape: 'box', decay_curve: 'quadratic', size_label: '4 oz', full_quantity: 6, keep_quantity: 4, daily_rate: 1 });
  assert.deepEqual(P.carryOver(before, ''), { unit: 'bar', category: 'bath', shape: 'box', decay_curve: 'quadratic', size_label: '4 oz',
    full_quantity: 6, keep_quantity: 4, daily_rate: 1 });
  assert.equal(P.carryOver(before, 'bars').keep_quantity, 4);
  assert.equal(P.carryOver(before, 'bottle').keep_quantity, undefined);
  assert.equal(P.carryOver(before, 'bottle').shape, 'box');
  assert.equal(P.carryOver(Object.assign({}, before, { status: 'in_stock' }), '').daily_rate, undefined);
  assert.deepEqual(P.carryOver(null, 'can'), { unit: 'can' });
});
