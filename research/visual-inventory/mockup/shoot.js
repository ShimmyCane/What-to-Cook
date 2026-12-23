// Screenshots of every mockup screen, phone and tablet, at 2x. Sample data only.
//   node research/visual-inventory/mockup/shoot.js <out-folder>
// Set CHROME_PATH if Playwright's own browser is not installed. Exits non-zero on a page error.
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

const out = process.argv[2];
if (!out) { console.error('usage: node shoot.js <out-folder>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const SIZES = { phone: { width: 390, height: 844 }, tablet: { width: 768, height: 1024 } };
const SCREENS = [
  ['1-house', 'house'], ['2-fridge', 'unit/fridge'], ['3-pantry', 'unit/pantry'], ['4-closet', 'unit/closet'],
  ['5-item', 'unit/fridge?item=milk'], ['6-arrange', 'unit/pantry?arrange=coffee'], ['7-list', 'list'],
  ['8-find', 'house?q=batt'], ['9-add-place', 'house?add=1'], ['10-freezer', 'unit/freezer'], ['11-sink', 'unit/sink']
];

(async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const problems = [];
  for (const [kind, viewport] of Object.entries(SIZES)) {
    for (const [name, hash] of SCREENS) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
      page.on('pageerror', (e) => problems.push(`${kind} ${name}: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') problems.push(`${kind} ${name}: ${m.text()}`); });
      await page.goto('file://' + path.join(__dirname, 'index.html') + '#' + hash);
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (sideways > 0) problems.push(`${kind} ${name}: scrolls sideways by ${sideways}px`);
      // sheets and the list are one screenful; other screens grow the window to the whole page
      if (!/item=|add=|list/.test(hash)) {
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        await page.setViewportSize({ width: viewport.width, height: Math.max(viewport.height, height) });
      }
      await page.screenshot({ path: path.join(out, `${kind}-${name}.png`) });
      await page.close();
    }
  }
  await browser.close();
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log('ok: ' + Object.keys(SIZES).length * SCREENS.length + ' screenshots in ' + out);
})();
