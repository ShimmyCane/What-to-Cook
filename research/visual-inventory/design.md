# Shelves: the design

Status: agreed with the owner on 2026-12-23 (`convo/convo v1.2.md`), being built. The look in the [mockup](mockup/index.html) is approved: match it.

## Screens

| Screen | What it is for |
|---|---|
| **Shelves** (start) | Every place drawn in miniature, with counts: use soon, low, out, to check. Search lights up where a thing is |
| **One place** | Shelf by shelf, each shelf with its name. Tap a thing to see it; `+` adds to that shelf |
| **Thing panel** | How full (Empty ¼ ½ ¾ Full) or how many, how many to keep, how it goes off, Used some, Add to list, Move |
| **Arrange** | Drag, or tap a thing and then a shelf. Undo. Buttons for another place |
| **List** | The same lines as a table: sort, filter, and type or paste new rows |
| **Still here?** | The things the app expects to be gone, to confirm one by one |
| **Add a place** | Type, name, shelf names |

Tabs: **Shelves, List, Add, Restock, Cook** (Recipes, Prep and Week move inside Cook). Crafts and a workshop may get tabs later, when there is something to do in them.

## Places to start with

Fridge, freezer, pantry, under the sink, supply closet, tool shelf, attic (shelves: Seasonal, Old bedding, Bulk supplies), cleaning shelf, garden shed, craft shelf, medicine cabinet. The owner adds, renames and removes places and shelves.

## Working together

The owner types what they have: places, shelves, things, and **placeholders** (a name with nothing else). The app draws them. A thing with no count gets a plain picture and a "?" tag. When a picture is wrong or too plain, Claude draws a better one (`.claude/skills/draw-new-things/`). The owner never has to deal with graphics.

## Picture rules

1. Shape says what kind of thing; colour says which; the name is on the shelf edge.
2. Height of colour is how full. A count with a part (1½) is whole shapes plus one part-full.
3. Dashed outlines go up to the number to keep. A thing that ran out keeps its outline.
4. Tags: days left (coral), low (yellow), out (dashed), "?" (to check or not counted). Every colour also has a word or mark.
5. Past the drawing limit: "×N".

"Low": a single container at ¼ or less; with a keep number, a third of it or less.

## Decay

Each thing with a date has its own curve from the day it came in (life 1) to its date (life 0). With `t` the share of that time gone:

- **linear**: `life = 1 - t` ("goes off steadily"), the default
- **quadratic**: `life = 1 - t²` ("fine for a while, then fast")

Nothing more complex. Amount left is a separate matter, learned from the ledger as before.

## Still here?

The app asks when a line is in stock and: its date has passed, or the use rate says none is left, or nobody has confirmed it for a long while (90 days for food and supplies without a date, 365 for kept things). Answers: **Yes** (a `kept` ledger row; not asked again for 7 days), **Used up**, **Tossed**. Nothing is removed without an answer.

## Database and device

The database is the record; each device keeps a copy and works without a connection.

- Every change is stamped with its time (`updated_at`, set by the device or the SQL that made it).
- **The latest change wins**, whichever side it is on. An older change never overwrites a newer one.
- A clash (both sides changed a line since the last sync) is written to a log on the device, shown in Settings: the line, when, which side won, and what the other said.
- The ledger is append-only, so it cannot clash.

## Data (one new table, a few columns)

```sql
create table if not exists public.wtc_storage (
    id uuid primary key default gen_random_uuid(),
    name text not null check (length(name) between 1 and 60),
    type text not null check (type in ('fridge','freezer','pantry','cabinet','closet','rack','drawer','box','attic','shed')),
    shelves jsonb not null default '["Shelf"]',   -- shelf names, top first
    sort integer not null default 0,
    created_by uuid default auth.uid(),
    created_at timestamptz not null default timezone('utc', now()),
    updated_at timestamptz not null default timezone('utc', now())
);
-- row-level security: public.family_role() is not null; no anon; registry row.

alter table public.wtc_items
    add column if not exists storage_id uuid references public.wtc_storage (id) on delete set null,
    add column if not exists shelf smallint not null default 0,
    add column if not exists position numeric not null default 0,
    add column if not exists shape text not null default '',
    add column if not exists size_label text not null default '',
    add column if not exists full_quantity numeric check (full_quantity is null or full_quantity > 0),
    add column if not exists keep_quantity numeric check (keep_quantity is null or keep_quantity >= 0),
    add column if not exists decay_curve text not null default 'linear' check (decay_curve in ('linear','quadratic'));
-- kind gains 'supply' (used up and restocked, not eaten). 'tool' means kept, not used up.
-- wtc_items_stock_key gains storage_id, so two cabinets may each hold the same thing.
```

## Rules that keep the record true

- **Nothing breaks before anything is filled in.** `stored_location` stays (fridge, freezer, pantry, kitchen, other). A line with no `storage_id` shows in the default place for it; a line with no `shape` gets one guessed from its unit, name and category.
- **Changing a fill level or count is a recount** (`WTC.recount`), so a lower number is logged as used.
- **Moving is not using.** No ledger row.
- **Moving changes how long things keep.** Into the freezer, a date the app guessed for the fridge is dropped; a date typed by hand stays.
- **Moving onto the same thing with the same date** adds to that line. The total does not change, so no ledger row; a test checks that usage and Restock are unaffected.
- **Supplies restock but are never ingredients.** `isFood` excludes them; restock uses a new `isConsumable`.

## Older iPads and iPhones

The owner's are old. New code must run in Safari on iOS 12: plain `var` and `function` like the rest of the app; no `?.` or `??`; no `gap` on flex boxes (use margins); no `inset`, `aspect-ratio`, `clamp()` or `:has()`; touch events as well as pointer events.

## The one-off tidy-up

Units are free text and often carry size and remarks, such as a size in brackets or "half left". The picture needs these apart: `unit` (bottle), `size_label` (the size), the number (0.5), and remarks in notes. `supabase/tidy_units.sql` does it from patterns only. Each changed line gets a `kept` ledger row holding the old amount and unit, so it can be put back; `kept` counts as no use. It runs after `shelves.sql`, on the owner's yes.
