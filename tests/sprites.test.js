// Run: node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../js/sprites.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const STATES = { full: { level: 1 }, part: { level: 0.5 }, empty: { level: 0 }, unknown: { level: null }, ghost: { ghost: true } };

// One clean <svg>: tags nest, numbers are numbers, and every clip it points at is its own.
function wellFormed(svg, what) {
  assert.ok(svg.startsWith('<svg class="sh-spr"') && svg.endsWith('</svg>'), what);
  assert.doesNotMatch(svg, /undefined|NaN|null|Infinity/, what);
  const open = [];
  for (const [, close, name, self] of svg.matchAll(/<(\/?)([a-zA-Z]+)\b[^<>]*?(\/?)>/g)) {
    if (close) assert.equal(open.pop(), name, what);
    else if (!self) open.push(name);
  }
  assert.deepEqual(open, [], what);
  const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(id), what + ': no clip ' + id);
}
const plain = (svg) => svg.replace(/shc\d+/g, 'shc');

test('every shape draws full, part, empty, not known and as an outline, each looking different', () => {
  for (const shape of P.shapes) {
    const drawn = Object.entries(STATES).map(([state, o]) => {
      const svg = P.sprite(shape, Object.assign({ color: '#8fc1e3' }, o));
      wellFormed(svg, shape + ' ' + state);
      const [w, h] = P.size(shape);
      assert.ok(svg.includes(`viewBox="0 0 ${w} ${h}"`), shape);
      return plain(svg);
    });
    assert.equal(new Set(drawn).size, drawn.length, shape);
  }
});

test('the shapes of the mockup and of the new places are all there', () => {
  const need = 'bottle carton jar can box bag pouch tub eggs apple lemon carrot lettuce bread butter cheese leftover roll towel pump spray jug tissue sponge battery battery9v coin bulb tape hammer flashlight toolbox firstaid ' +
    'bin bedding decor rollpack plantpot seeds sack trowel wrench yarn paint scissors medicine unknown';
  for (const shape of need.split(' ')) assert.ok(P.has(shape), shape);
});

test('level left out is full; out of range is held in; nonsense is not known', () => {
  const at = (level) => plain(P.sprite('jar', { level }));
  assert.equal(plain(P.sprite('jar')), at(1));
  assert.equal(at(7), at(1));
  assert.equal(at(-2), at(0));
  assert.equal(at('lots'), at(null));
});

test('a shape that is not known is the plain box, and a colour cannot break out of the drawing', () => {
  assert.equal(plain(P.sprite('spaceship', {})), plain(P.sprite('unknown', {})));
  assert.equal(plain(P.sprite('constructor', {})), plain(P.sprite('unknown', {})));
  assert.doesNotMatch(P.sprite('jar', { color: '"><script>' }), /script/);
});

test('scale sizes the picture; clips never share a name', () => {
  assert.match(P.sprite('jar', { scale: 2 }), /width="88" height="108"/);
  const ids = [P.sprite('jar'), P.sprite('jar')].map((s) => s.match(/ id="([^"]+)"/)[1]);
  assert.notEqual(ids[0], ids[1]);
  assert.match(P.thumb('jug', {}, 40), /height="39"/);
});

test('eggs show how many of the twelve', () => {
  const eggs = (o) => (P.sprite('eggs', o).match(/<ellipse/g) || []).length;
  assert.equal(eggs({ count: 7 }), 7);
  assert.equal(eggs({ level: 0.5 }), 6);
  assert.equal(eggs({ count: 0 }), 0);
});

// The fields of WTCStock.drawState that the picture reads.
const state = (o) => Object.assign({ single: false, count: 1, keep: null, whole: 0, part: 0, level: null, ghost: 0,
  counted: true, out: false, low: false, check: false, days: null, soon: false, past: false }, o);

test('look: counted things are whole ones, a part one and outlines up to the number to keep', () => {
  const l = P.look(state({ count: 1.5, keep: 4, whole: 1, part: 0.5, ghost: 2, low: true }), 'can', 'can');
  assert.deepEqual([...l.pieces], [{ level: 1 }, { level: 0.5 }, { ghost: true }, { ghost: true }]);
  assert.equal(l.state, 'low');
  assert.match(l.tags, /sh-tag-low/);
});

test('look: one container, one that ran out, one not counted, one weighed', () => {
  const pieces = (o) => [...P.look(state(Object.assign({ single: true }, o)), 'bag', 'lb').pieces];
  assert.deepEqual(pieces({ level: 0.3 }), [{ level: 0.3 }]);
  assert.deepEqual(pieces({ count: 0, level: 0, ghost: 1, out: true }), [{ ghost: true }]);
  assert.deepEqual(pieces({ count: null, counted: false, whole: 1 }), [{ level: null }]);
  assert.deepEqual(pieces({ count: 2, whole: 1 }), [{ level: 1 }]);          // 2 lb, no "full" size: not a mystery
});

test('look: a number of eggs goes into cartons; cartons of eggs stay cartons', () => {
  const eggs = (d, unit) => [...P.look(state(d), 'eggs', unit).pieces];
  assert.deepEqual(eggs({ count: 7, keep: 12, whole: 7, ghost: 5 }, 'egg'), [{ count: 7 }]);
  assert.deepEqual(eggs({ count: 1, single: true, level: 1, whole: 1 }, ''), [{ count: 1 }]);
  assert.deepEqual(eggs({ count: 15, whole: 15 }, ''), [{ count: 12 }, { count: 3 }]);
  assert.deepEqual(eggs({ count: 2, whole: 2 }, 'dozen'), [{ level: 1 }, { level: 1 }]);
});

test('look: tags say the date first, and "?" beside it', () => {
  const tags = (o) => P.look(state(o), 'jar', '').tags.replace(/<[^>]+>/g, ' ').trim().replace(/\s+/g, ' ');
  assert.equal(tags({ soon: true, days: 1, low: true }), '1 day');
  assert.equal(tags({ soon: true, days: 0 }), 'today');
  assert.equal(tags({ soon: true }), 'soon');
  assert.equal(tags({ past: true, soon: true, days: -2, check: true }), 'past ?');
  assert.equal(tags({ out: true }), 'out');
  assert.equal(P.look(state({ past: true, soon: true, check: true }), 'jar', '').state, 'past ask');
});

test('a line with very many is drawn a few times and counted after ×', () => {
  const l = P.look(state({ count: 5000, whole: 5000 }), 'can', 'can');
  assert.ok(l.pieces.length <= 48);
  const s = P.stack('can', l.pieces, {});
  assert.equal((s.html.match(/<svg/g) || []).length, 6);
  assert.match(s.html, /×5000/);
  assert.match(P.stack('jar', [], {}).html, /stroke-dasharray/);            // nothing left keeps its outline
});

test('markup helpers escape what people type', () => {
  const nasty = '<img src=x onerror="1">';
  const html = P.cell({ id: nasty, name: nasty, amount: nasty, shape: 'jar', pieces: [{ level: 1 }], state: 'soon hit' }) +
    P.furniture('pantry', [{ name: nasty }], { id: nasty }) + P.place({ href: nasty, name: nasty, type: nasty }) + P.tag('ok', nasty);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /class="sh-cell sh-soon sh-hit"/);
  assert.match(html, /sh-place sh-t-cabinet/);                              // a type that is not known
});

test('a fridge puts a shelf named Door to the side; other places do not', () => {
  const shelves = [{ name: 'Door shelf' }, { name: 'Top' }, { name: 'Bottom' }];
  assert.match(P.furniture('fridge', shelves), /sh-has-door" style="--sh-rows:2".*sh-shelf sh-door/);
  assert.doesNotMatch(P.furniture('cabinet', shelves), /door"/);
  assert.match(P.furniture('fridge', shelves, { id: 'p1', state: 'arranging' }), /sh-arranging.*data-storage="p1" data-shelf="2"/);
});

test('shelves.css: every rule hangs from an sh- class, and every place type has its colours', () => {
  const css = read('shelves.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)/g, 'url()');
  for (const [, prelude] of css.matchAll(/([^{}]+)\{/g)) {
    if (prelude.trim().startsWith('@')) continue;
    for (const selector of prelude.trim().split(/,(?![^(]*\))/)) {
      assert.match(selector, /\.sh-/, selector);
      for (const [, name] of selector.matchAll(/\.([a-zA-Z_][\w-]*)/g)) assert.ok(name.startsWith('sh-'), selector);
    }
  }
  for (const type of P.types) assert.match(css, new RegExp('\\.sh-t-' + type + ' \\{ --sh-frame'), type);
});

test('old Safari (iOS 12): nothing newer in the art', () => {
  const css = read('shelves.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)/g, 'url()');
  assert.doesNotMatch(css, /(^|[;{\s])(row-|column-)?gap\s*:/, 'flex gap (grids use grid-gap)');
  assert.doesNotMatch(css, /inset\s*:|aspect-ratio|:has\(|\b(clamp|min|max)\(|color-mix|:focus-visible|overflow-wrap:\s*anywhere/);
  for (const line of css.split('\n').filter((l) => l.includes('gradient('))) {
    assert.doesNotMatch(line, /(transparent|\))\s+-?[\d.]+(px|%)?\s+-?[\d.]+(px|%)\s*[,)]/, 'two positions on one stop');
  }
  for (const file of ['js/sprites.js', 'js/shape.js']) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    assert.doesNotMatch(code, /=>|\?\?|\?\.[a-zA-Z_$[(]|`|(^|[;{(\s])(let|const)\s+[\w$[{]/m, file);
  }
});

test('ten batteries of one kind are one pile; the rest lie loose beside it', () => {
  const d = { single: false, count: 16, keep: null, whole: 16, part: 0, level: null, ghost: 0, counted: true, out: false, low: false, check: false, ask: null, days: null, soon: false, past: false };
  const pieces = P.look(d, 'coin', 'battery').pieces;
  assert.deepEqual(pieces.slice(0, 1), [{ pile: 10 }]);
  assert.equal(pieces.length, 7);
  const html = P.stack('coin', pieces, { color: '#8fc1e3' }).html;
  assert.equal(html.split('sh-pile').length - 1, 1);
  assert.equal(html.split('<svg').length - 1, 7);
});
