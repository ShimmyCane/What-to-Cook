// The family's iPads and iPhones are old: every page must work in Safari on iOS 12. This reads the files that
// are served and fails on what that browser does not know. A script it cannot read stops the whole page there,
// and a style it cannot read is silently dropped, so neither shows in a newer browser.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const PAGES = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
const blank = (s) => s.replace(/[^\n]/g, ' ');       // taken out, but the line numbers stay
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, blank);
const noLineComments = (s) => noComments(s).replace(/(^|[\s;{}(),])\/\/.*$/gm, '$1');
const inner = (page, tag) => [...read(page).matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1]);

const scripts = fs.readdirSync(path.join(root, 'js')).map((f) => [`js/${f}`, read(`js/${f}`)])
  .concat(PAGES.flatMap((p) => inner(p, 'script').map((s) => [p, s])))
  .map(([name, code]) => [name, noLineComments(code)]);
const styles = fs.readdirSync(root).filter((f) => f.endsWith('.css')).map((f) => [f, read(f)])
  .concat(PAGES.flatMap((p) => inner(p, 'style').map((s) => [p, s])))
  .concat(PAGES.concat(fs.readdirSync(path.join(root, 'js')).map((f) => `js/${f}`))
    .flatMap((p) => [...read(p).matchAll(/\bstyle="([^"]*)"/g)].map((m) => [p, `x{${m[1]}}`])))
  .map(([name, css]) => [name, noComments(css)]);

function check(files, rules) {
  const found = [];
  for (const [name, text] of files) {
    for (const [what, re] of rules) {
      const m = text.match(re);
      if (m) found.push(`${name}: ${what}: ${m[0].trim().slice(0, 60)}`);
    }
  }
  assert.deepEqual(found, []);
}

test('no script syntax that iOS 12 cannot read', () => {
  check(scripts, [
    ['optional chaining', /\?\.(?!\d)/],
    ['?? or ??=', /\?\?/],
    ['||= or &&=', /\|\|=|&&=/],
    ['lookbehind in a pattern', /\(\?<[=!]/],
    ['class field', /^\s*(static\s+)?#\w+/m],
    ['number with _', /\b\d+_\d+\b/],
    // the rest of the app is plain ES5 style; keeping to it keeps newer syntax from creeping in
    ['arrow, const or let', /=>|^\s*(const|let)\s|[;({]\s*(const|let)\s+[\w$]+\s*=/m]
  ]);
});

test('no script functions that iOS 12 does not have', () => {
  check(scripts, [
    ['newer method', /\.(at|flat|flatMap|replaceAll|matchAll|allSettled|replaceChildren|toggleAttribute|requestSubmit|findLast|findLastIndex|hasOwn|fromEntries)\(/],
    ['Promise.any', /Promise\.any\(/],
    ['newer object', /\b(structuredClone|queueMicrotask|ResizeObserver|IntersectionObserver|BigInt)\b|AbortSignal\.timeout/],
    ['smooth scrolling options', /scroll(To|By)\(\{/]
  ]);
  // Touch screens before iOS 13 send no pointer events.
  for (const [name, code] of scripts) {
    if (/['"]pointer(down|move|up)['"]/.test(code)) assert.match(code, /['"]touchstart['"]/, `${name}: pointer events without touch events`);
  }
});

test('no styles that iOS 12 drops', () => {
  check(styles, [
    ['gap (use margins, or grid-gap for a grid)', /(^|[;{\s])(row-|column-)?gap\s*:/],
    ['inset', /(^|[;{\s])inset\s*:/],
    ['aspect-ratio', /aspect-ratio\s*:/],
    ['newer function', /\b(clamp|color-mix)\(|\d(dvh|svh|lvh)\b/],
    ['newer selector', /:(has|is|where|focus-visible)\b|:not\([^)]*,/],
    ['gradient stop with two positions', /(transparent|#[0-9a-f]{3,8}|\))\s+[\d.]+(px|%)\s+[\d.]+(px|%)\s*[,)]/i],
    ['translate, rotate or scale on its own', /(^|[;{]\s*)(translate|rotate|scale)\s*:/m]
  ]);
  for (const [name, css] of styles) {
    for (const rule of css.match(/\{[^{}]*\}/g) || []) {
      if (/position:\s*sticky/.test(rule)) assert.match(rule, /position:\s*-webkit-sticky/, `${name}: sticky needs -webkit-`);
    }
  }
});
