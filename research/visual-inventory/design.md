# Shelves: the design

Status: proposed. See the [mockup](mockup/index.html) (open the file; sample data). Nothing here is in the app yet.

## Screens

| Screen | What it is for |
|---|---|
| **Shelves** (start) | Every place drawn in miniature, with counts: use soon, low, out. Search lights up where a thing is |
| **One place** | Shelf by shelf. Tap a thing to see it; `+` adds to that shelf |
| **Thing panel** | How full (Empty ¼ ½ ¾ Full) or how many, how many to keep, Used some, Add to list, Move |
| **Arrange** | Drag, or tap a thing and then a shelf. Undo. Buttons for another place |
| **List** | The same lines as a table: sort, filter by use soon, low, food, supplies, tools |
| **Add a place** | Type, name, number of shelves |

Proposed tabs: Shelves, List, Add, Restock, Cook (Recipes, Prep and Week move inside Cook).

## Picture rules

1. Shape says what kind of thing; colour says which; the name is on the shelf edge.
2. Height of colour is how full. A count with a part (1½) is whole shapes plus one part-full.
3. Dashed outlines go up to the number to keep. A thing that ran out keeps its outline.
4. Tags: days left (coral), low (yellow), out (dashed). Every colour also has a word.
5. A line with no number gets a "?" tag, which invites a count. *(Not in the mockup.)*
6. Past the drawing limit: "×N".

"Low": a single container at ¼ or less; with a keep number, a third of it or less.

## Data (one new table, a few columns)

```sql
create table if not exists public.wtc_storage (
    id uuid primary key default gen_random_uuid(),
    name text not null check (length(name) between 1 and 60),
    type text not null check (type in ('fridge','freezer','pantry','cabinet','closet','rack','drawer','box')),
    shelves jsonb not null default '["Shelf"]',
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
    add column if not exists keep_quantity numeric check (keep_quantity is null or keep_quantity >= 0);
-- kind gains 'supply'. 'tool' means durable.
-- wtc_items_stock_key gains storage_id, so two cabinets may each hold the same thing.
```

## Rules that keep the record true

- **Nothing breaks before anything is filled in.** `stored_location` stays (fridge, freezer, pantry, kitchen, other). A line with no `storage_id` shows in the default place for it; a line with no `shape` gets one guessed from its unit, name and category.
- **Changing a fill level or count is a recount** (`WTC.recount`), so a lower number is logged as used.
- **Moving is not using.** No ledger row.
- **Moving changes how long things keep.** Into the freezer, a date the app guessed for the fridge is dropped; a date typed by hand stays.
- **Moving onto the same thing with the same date** adds to that line. The total does not change, so no ledger row; a test checks that usage and Restock are unaffected.
- **Supplies restock but are never ingredients.** `isFood` excludes them; restock uses a new `isConsumable`.

## The one-off tidy-up

Units are free text and often carry size and fill in words, such as a size in brackets or "half left". The picture needs these apart: `unit` (bottle), `size_label` (the size) and the number (0.5). This is a correction, not use, so no ledger rows. The SQL is written from unit patterns only, shown to the owner first and pasted by hand; no item names go in this repo.
