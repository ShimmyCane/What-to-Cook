// The version sits in config.js and in every ?v= link, so a stale script cannot mix with a new page.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('one version everywhere, and every linked file exists', () => {
  const version = read('js/config.js').match(/version: '([\d.]+)'/)[1];
  assert.match(read('js/content.js'), new RegExp(`v: '${version.replace(/\./g, '\\.')}'`), 'add a line to the version log');
  for (const page of ['index.html', 'foods.html']) {
    const links = [...read(page).matchAll(/(?:src|href)="((?:js\/|style)[^"?]+)(?:\?v=([^"]*))?"/g)];
    assert.ok(links.length > 3);
    for (const [, file, v] of links) { read(file); assert.equal(v, version, `${page}: ${file}`); }
  }
});
