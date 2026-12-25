---
name: draw-new-things
description: Keep the pictures on the shelves good, so the owner never has to deal with graphics. Finds lines that draw as a plain box or as the wrong thing, then sets a shape on the line or draws a new one. Use when the user says "draw new things", "that picture is wrong", or has added places, things or placeholders in the app.
---

# Draw new things

The owner types places, things and placeholders into the app. This makes their pictures right. What they own is private: names stay in the database, the scratchpad and this chat. Never put them in a file in this public repo, a test, a comment, a version line, a commit, a PR or a URL.

## Steps

1. **Read the stock** from the Family Supabase project (`twvqvutrcobedvuhnzxq`) with `mcp__Supabase__execute_sql`, and save the rows as JSON in the scratchpad.
   ```sql
   select id, name, unit, category, kind, shape, size_label, quantity
   from public.wtc_items where status = 'in_stock' order by name;
   ```
   If the `shape` column is missing, `supabase/shelves.sql` has not been applied: say so.
2. **Make the sheet** (below) and look at it. `??` means `guess()` is not sure. A sure one can still be wrong, and the user may name one.
3. **Fix each, the first way that works:**
   - A shape already drawn fits: set it on the line. This is the way for an odd or personal name.
   - An everyday word is missing, one any home might use (never a brand): add it to `NAMES` in `js/shape.js`, with a made-up example in `tests/shape.test.js`.
   - Nothing fits: draw a new shape.
4. **Show the owner the picture**, made again after the changes, before publishing.
5. **Publish** (below), then set the lines' shapes.
6. **Report** what changed and what still draws as a plain box.

## The sheet

Run from the repo root, with full paths for the two scratchpad files.

```bash
node -e '
const S = require("./js/sprites.js"), G = require("./js/shape.js"), { chromium } = require("playwright");
const cells = require(process.argv[1]).map(r => {
  const g = G.guess(r);
  if (!g.sure) console.log("??", r.name, "|", r.unit);
  return `<figure style="display:inline-block;width:120px;margin:8px;text-align:center;vertical-align:bottom">${S.sprite(g.shape, { color: g.color })}<figcaption>${S.esc(r.name)}<br><small>${g.shape}${g.sure ? "" : " ??"}</small></figcaption></figure>`;
});
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.setContent(cells.join("")); await p.screenshot({ path: process.argv[2], fullPage: true }); await b.close();
})();
' /full/path/rows.json /full/path/sheet.png
```

## Drawing a shape

Add one line to `SHAPES` in `js/sprites.js`: `name: [width, height, draw(color, level), outline, how it empties]`.

- Original art, kept simple: ink outlines (`line`, `rect`, `oval`), one main colour, up to about 76 high and 90 wide. It must still read at 40% size on the home screen.
- `outline` is one closed path round the whole thing. It is the dashed "ran out" picture and the edge of "not known".
- How it empties: leave out (used up from the top), `'across'` (from the right), or `'own'` when `draw` shows the level itself, as containers do with `filled`.
- More than three side by side: add it to `BLOCK`.
- `var` and `function` only (old iPads).
- `node --test` draws every shape full, part, empty, not known and outlined. Look at those five too.

## Setting a line's shape

```sql
update public.wtc_items set shape = 'jar', updated_at = now() where id in ('…');
```

`updated_at = now()` makes it the latest change, so devices take it. Change only `shape`: amounts belong to the ledger. Follow the database rule in `CLAUDE.md`. A shape the published app cannot draw yet is ignored and guessed, so publish a new drawing first.

## Publishing

A change under `js/` needs a new version: `js/config.js`, the `?v=` links in `index.html` and `foods.html`, and a line in `js/content.js` (`node --test` checks). Commit and publish the way the user asks. The version line and messages say "new pictures", not what is in the house.
