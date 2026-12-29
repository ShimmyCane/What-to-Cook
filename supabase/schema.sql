-- ============================================================================
-- What to Make — the whole database, in one file. Family Supabase project, prefix wtc_.
-- Already applied to the live project. It is kept to show the current structure, and to
-- set up a new project: paste it whole into the SQL editor and press Run. Re-runnable,
-- but "create table if not exists" does not change a table that is already there: a
-- later change needs its own "alter table", and the same change made here.
-- A database made before the shelves needs shelves.sql first; this file alone cannot upgrade it.
-- family_members, family_role() and app_table_registry belong to other apps; they must exist first.
-- ============================================================================

-- Food list: each food and its place, with how long it keeps in the fridge.
create table if not exists public.wtc_foods (
    id              uuid primary key default gen_random_uuid(),
    name            text not null default '' check (length(name) <= 200),
    location        text not null default 'pantry' check (location in ('fridge', 'pantry', 'freezer', 'other')),
    kind            text not null default '' check (kind in ('', 'dry', 'wet', 'tool', 'space', 'supply')),
    category        text not null default '',
    fridge_days     numeric check (fridge_days is null or fridge_days >= 0),
    notes           text not null default '',
    created_by      uuid default auth.uid(),
    created_at      timestamptz not null default timezone('utc', now()),
    updated_at      timestamptz not null default timezone('utc', now())
);
alter table public.wtc_foods enable row level security;

create unique index if not exists wtc_foods_name_location_key
    on public.wtc_foods (lower(name), location)
    where name <> '';

-- Places things are kept: a fridge, a cabinet, the attic. shelves holds the shelf names, top first.
create table if not exists public.wtc_storage (
    id              uuid primary key default gen_random_uuid(),
    name            text not null check (length(name) between 1 and 60),
    type            text not null check (type in ('fridge', 'freezer', 'pantry', 'cabinet', 'closet', 'rack', 'drawer', 'box', 'attic', 'shed')),
    shelves         jsonb not null default '["Shelf"]',
    sort            integer not null default 0,
    created_by      uuid default auth.uid(),
    created_at      timestamptz not null default timezone('utc', now()),
    updated_at      timestamptz not null default timezone('utc', now())
);
alter table public.wtc_storage enable row level security;
create unique index if not exists wtc_storage_name_key on public.wtc_storage (lower(name));

-- Food, supplies, tools and space. One row per stock lot.
create table if not exists public.wtc_items (
    id              uuid primary key default gen_random_uuid(),
    name            text not null,
    kind            text not null default 'dry' check (kind in ('dry', 'wet', 'tool', 'space', 'supply')),
    category        text not null default '',
    subcategory     text not null default '',
    quality         text not null default 'unknown' check (quality in ('new', 'good', 'fair', 'poor', 'unknown')),
    quantity        numeric,
    unit            text not null default '',
    servings_left   numeric,
    expires_on      date,
    freshness       text not null default 'unknown' check (freshness in ('fresh', 'use soon', 'use now', 'past', 'unknown')),
    stored_location text not null default '',
    purchase_cost   numeric(10, 2),
    notes           text not null default '',
    status          text not null default 'in_stock' check (status in ('in_stock', 'eaten', 'tossed', 'used_up')),
    source          text not null default 'manual' check (source in ('manual', 'raw', 'apple_memo', 'photo', 'ai_review')),
    raw_text        text not null default '',
    purchased_on    date,
    counted_on      date,                                   -- day the quantity was last confirmed or changed (predictions count from here)
    daily_rate      numeric check (daily_rate is null or daily_rate >= 0),  -- units eaten per day, for the predicted index
    fav             boolean not null default false,         -- tapped as a favourite
    reviewed_on     date,                                   -- swiped right (remain) on this day; hides it from "use soon" today
    stamped_on      date,                                   -- the day the line went in
    fridge_days     numeric check (fridge_days is null or fridge_days >= 0),   -- copied from the food list when it went in
    tracking        text not null default 'priority' check (tracking in ('priority', 'low')),
    created_by      uuid default auth.uid(),
    created_at      timestamptz not null default timezone('utc', now()),
    updated_at      timestamptz not null default timezone('utc', now()),
    storage_id      uuid references public.wtc_storage (id) on delete set null,   -- blank: the default place for stored_location
    shelf           smallint not null default 0,            -- 0 is the top shelf
    position        numeric not null default 0,             -- order along the shelf
    shape           text not null default '',               -- which picture; blank: guessed
    size_label      text not null default '',               -- for example "24 oz"
    full_quantity   numeric check (full_quantity is null or full_quantity > 0),   -- what a full one holds, in unit
    keep_quantity   numeric check (keep_quantity is null or keep_quantity >= 0),  -- how much to have on hand
    decay_curve     text not null default 'linear' check (decay_curve in ('linear', 'quadratic'))
);
alter table public.wtc_items enable row level security;

-- One line per stock item, per expiry date and place. Same name + same expiry +
-- same place is a duplicate and is overwritten (on conflict do update). A new
-- expiry date is a new line, so versions of an item stay separate. A line with no
-- storage_id counts as one place (without the coalesce, blanks would never count as duplicates).
create unique index if not exists wtc_items_stock_key
    on public.wtc_items (lower(name), coalesce(expires_on, date '1900-01-01'), stored_location,
                         coalesce(storage_id, '00000000-0000-0000-0000-000000000000'::uuid))
    where status = 'in_stock';
create index if not exists wtc_items_tracking_idx on public.wtc_items (tracking, status);

-- The ledger: what happened to each line. Append-only. quantity_used is the amount eaten or tossed,
-- in the line's unit; the app learns how fast a food goes from it (js/stock.js).
create table if not exists public.wtc_checkins (
    id              uuid primary key default gen_random_uuid(),
    item_id         uuid not null references public.wtc_items (id) on delete cascade,
    action          text not null check (action in ('ate', 'tossed', 'kept', 'ate_more', 'ate_about_right', 'ate_less')),
    member_id       uuid,
    quantity_used   numeric,
    note            text not null default '',
    at              timestamptz not null default timezone('utc', now())
);
alter table public.wtc_checkins enable row level security;

-- Recipe book.
create table if not exists public.wtc_recipes (
    id              uuid primary key default gen_random_uuid(),
    name            text not null,
    photo_path      text not null default '',              -- path in the storage bucket, never a personal photo in the repo
    cook_minutes    integer check (cook_minutes is null or cook_minutes >= 0),
    servings        integer check (servings is null or servings > 0),
    favourite       boolean not null default false,
    wish            boolean not null default false,        -- on the wish list, not yet planned
    steps           text not null default '',
    notes           text not null default '',
    dish            text not null default '',              -- the dish name its versions share (for example "Pad thai")
    version_by      text not null default 'Family' check (length(version_by) between 1 and 40),   -- whose version it is
    created_by      uuid default auth.uid(),
    created_at      timestamptz not null default timezone('utc', now()),
    updated_at      timestamptz not null default timezone('utc', now())
);
create index if not exists wtc_recipes_dish_idx on public.wtc_recipes (dish);
alter table public.wtc_recipes enable row level security;

create table if not exists public.wtc_recipe_ingredients (
    id              uuid primary key default gen_random_uuid(),
    recipe_id       uuid not null references public.wtc_recipes (id) on delete cascade,
    name            text not null,
    quantity        numeric,
    unit            text not null default '',
    sort            integer not null default 0,
    food_id         uuid references public.wtc_foods (id) on delete set null
);
create index if not exists wtc_recipe_ingredients_food_idx on public.wtc_recipe_ingredients (food_id);
alter table public.wtc_recipe_ingredients enable row level security;

-- "How did it turn out?" One row per time a recipe was cooked.
create table if not exists public.wtc_recipe_trials (
    id              uuid primary key default gen_random_uuid(),
    recipe_id       uuid not null references public.wtc_recipes (id) on delete cascade,
    cooked_on       date not null default current_date,
    outcome         text not null default '' check (outcome in ('', 'great', 'good', 'ok', 'not again')),
    notes           text not null default '',
    created_at      timestamptz not null default timezone('utc', now())
);
alter table public.wtc_recipe_trials enable row level security;

-- What each family member likes. Latest vote per member and recipe counts.
create table if not exists public.wtc_taste_votes (
    id              uuid primary key default gen_random_uuid(),
    recipe_id       uuid not null references public.wtc_recipes (id) on delete cascade,
    member_id       uuid not null,
    score           smallint not null check (score between 1 and 5),
    at              timestamptz not null default timezone('utc', now())
);
alter table public.wtc_taste_votes enable row level security;

-- Food log, per family member. Calories are health data: family sign-in only, never in the repo.
create table if not exists public.wtc_food_log (
    id              uuid primary key default gen_random_uuid(),
    member_id       uuid not null,
    logged_on       date not null default current_date,
    meal            text not null default 'snack' check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
    recipe_id       uuid references public.wtc_recipes (id) on delete set null,
    description     text not null default '',
    kcal            integer check (kcal is null or kcal >= 0),
    at              timestamptz not null default timezone('utc', now())
);
alter table public.wtc_food_log enable row level security;

-- Week calendar: one slot per day (dinner to start), a recipe or a free note.
create table if not exists public.wtc_plan (
    id              uuid primary key default gen_random_uuid(),
    plan_date       date not null,
    slot            text not null default 'dinner' check (slot in ('breakfast', 'lunch', 'dinner')),
    recipe_id       uuid references public.wtc_recipes (id) on delete set null,
    note            text not null default '',
    unique (plan_date, slot)
);
alter table public.wtc_plan enable row level security;

-- Shopping list: from the Restock suggestions or by hand (manual), later from the plan and wish recipes.
-- Rows are deleted once the food is put away.
create table if not exists public.wtc_shopping (
    id              uuid primary key default gen_random_uuid(),
    name            text not null,
    quantity        numeric,
    unit            text not null default '',
    source          text not null default 'manual' check (source in ('manual', 'plan', 'wish')),
    ticked          boolean not null default false,
    created_at      timestamptz not null default timezone('utc', now())
);
alter table public.wtc_shopping enable row level security;

-- Raw observations, kept so they can be parsed again later.
create table if not exists public.wtc_transcripts (
    id              uuid primary key default gen_random_uuid(),
    text            text not null,
    method          text not null default 'raw' check (method in ('raw', 'apple_memo', 'photo', 'ai_review')),
    parsed_count    integer not null default 0,
    created_by      uuid default auth.uid(),
    at              timestamptz not null default timezone('utc', now())
);
alter table public.wtc_transcripts enable row level security;

-- Recipe photos, kept in a separate table for now (not a storage bucket).
-- Keep each photo small (resize to about 200 KB or less before saving).
create table if not exists public.wtc_photos (
    id              uuid primary key default gen_random_uuid(),
    recipe_id       uuid references public.wtc_recipes (id) on delete cascade,
    mime_type       text not null default 'image/jpeg' check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
    data_base64     text not null check (length(data_base64) <= 300000),
    created_by      uuid default auth.uid(),
    created_at      timestamptz not null default timezone('utc', now())
);
alter table public.wtc_photos enable row level security;

-- Feedback notes typed in the app. Text only; no personal data beyond what is typed.
create table if not exists public.wtc_notes (
    id              uuid primary key default gen_random_uuid(),
    text            text not null check (length(text) between 1 and 2000),
    page            text not null default '',               -- which tab or screen it was typed on
    version         text not null default '',               -- app version when it was typed
    status          text not null default 'open' check (status in ('open', 'done')),
    noted_at        timestamptz not null default timezone('utc', now()),   -- when it was typed on the device
    created_by      uuid default auth.uid(),
    created_at      timestamptz not null default timezone('utc', now())
);
alter table public.wtc_notes enable row level security;

-- A note can be about one stock item. The item_name is kept, so the note still reads
-- when the item row is gone (on delete set null clears only the link).
alter table public.wtc_notes
    add column if not exists item_id   uuid references public.wtc_items(id) on delete set null,
    add column if not exists item_name text not null default '' check (length(item_name) <= 200);
create index if not exists wtc_notes_item_id_idx on public.wtc_notes (item_id);

-- Photos of stock and storage. Each has a dated file name, a subject line, and the item or
-- place it shows. The image is kept as base64, as in wtc_photos, until moved to a bucket.
create table if not exists public.wtc_item_photos (
    id              uuid primary key default gen_random_uuid(),
    item_id         uuid references public.wtc_items (id) on delete set null,
    storage_id      uuid references public.wtc_storage (id) on delete set null,
    file_name       text not null check (length(file_name) between 1 and 200),
    subject         text not null default '' check (length(subject) <= 500),
    taken_on        date not null default current_date,
    mime_type       text not null default 'image/jpeg' check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
    data_base64     text not null check (length(data_base64) <= 300000),
    created_by      uuid default auth.uid(),
    created_at      timestamptz not null default timezone('utc', now())
);
create index if not exists wtc_item_photos_item_id_idx on public.wtc_item_photos (item_id);
create index if not exists wtc_item_photos_storage_id_idx on public.wtc_item_photos (storage_id);
alter table public.wtc_item_photos enable row level security;

-- Food journal: what we ate, where, and what we thought.
-- No addresses are stored. place_name is a name only (for example a restaurant's name).
-- cuisine is free text for now (convo v0.3, question 5 is open).
create table if not exists public.wtc_journal_entries (
    id              uuid primary key default gen_random_uuid(),
    entry_date      date not null default current_date,
    kind            text not null default 'home_meal'
                    check (kind in ('home_meal', 'restaurant', 'brand', 'favourite_meal', 'recipe_trial')),
    title           text not null check (length(title) between 1 and 200),
    cuisine         text not null default '' check (length(cuisine) <= 60),
    place_name      text not null default '' check (length(place_name) <= 120),
    recipe_id       uuid references public.wtc_recipes (id) on delete set null,
    note            text not null default '' check (length(note) <= 2000),
    created_by      uuid default auth.uid(),
    created_at      timestamptz not null default timezone('utc', now()),
    updated_at      timestamptz not null default timezone('utc', now())
);
alter table public.wtc_journal_entries enable row level security;

-- One rating per member per entry (latest save wins).
create table if not exists public.wtc_journal_ratings (
    entry_id        uuid not null references public.wtc_journal_entries (id) on delete cascade,
    member_id       uuid not null,                       -- a family_members id; no foreign key, as elsewhere
    rating          smallint not null check (rating between 1 and 5),
    would_again     boolean,                             -- "cook or go again?", blank if not asked
    updated_at      timestamptz not null default timezone('utc', now()),
    primary key (entry_id, member_id)
);
alter table public.wtc_journal_ratings enable row level security;

-- Family only: the login must be listed in family_user_roles. Being signed in is not enough, because
-- anyone may be able to create an account. anon has no access at all.
do $$
declare
    t text;
begin
    foreach t in array array['wtc_items', 'wtc_checkins', 'wtc_recipes', 'wtc_recipe_ingredients',
                             'wtc_recipe_trials', 'wtc_taste_votes', 'wtc_food_log', 'wtc_plan',
                             'wtc_shopping', 'wtc_transcripts', 'wtc_photos', 'wtc_notes', 'wtc_foods',
                             'wtc_journal_entries', 'wtc_journal_ratings', 'wtc_storage', 'wtc_item_photos']
    loop
        execute format('revoke all on public.%I from anon', t);
        execute format('drop policy if exists %I on public.%I', 'Authenticated can manage ' || t, t);
        execute format('drop policy if exists %I on public.%I', 'Family can manage ' || t, t);
        execute format('create policy %I on public.%I for all to authenticated using (public.family_role() is not null) with check (public.family_role() is not null)',
                       'Family can manage ' || t, t);
    end loop;
end $$;
grant select, insert, update, delete on public.wtc_storage to authenticated;

-- Registry: every table is owned by this app; family_members is only read.
insert into public.app_table_registry (app, object_name, object_type, access, description, repo) values
('what-to-cook', 'wtc_items',               'table', 'owner', 'Pantry, fridge, freezer, tools and space: one row per stock lot.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_storage',             'table', 'owner', 'Places things are kept (fridge, cabinets, attic) and their shelf names.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_checkins',            'table', 'owner', 'Swipe check-ins: ate, tossed or kept, per item.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_recipes',             'table', 'owner', 'Recipe book: name, photo path, cook time, favourite, wish.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_recipe_ingredients',  'table', 'owner', 'Ingredient lines for each recipe.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_recipe_trials',       'table', 'owner', 'How each cooking of a recipe turned out.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_taste_votes',         'table', 'owner', 'Each family member''s score for a recipe.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_food_log',            'table', 'owner', 'Food log per member, with calories (health data).', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_plan',                'table', 'owner', 'Week calendar: one slot per day.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_shopping',            'table', 'owner', 'Shopping list from the plan, wish recipes or by hand.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_transcripts',         'table', 'owner', 'Raw transcripts archived in full (Apple Voice Memo and typed).', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_photos',              'table', 'owner', 'Recipe photos as small base64 rows, kept until moved to a storage bucket.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_item_photos',         'table', 'owner', 'Photos of stock and storage, with the date, a subject line, and the item or place they show.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_foods',           'table', 'owner', 'Food list: each food and its place, with the fridge life estimate used when items go in.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_journal_entries', 'table', 'owner', 'Food journal: home meals, restaurants, brands and favourite meals, with date, cuisine and note. No addresses.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_journal_ratings', 'table', 'owner', 'Each family member''s rating of a journal entry, and whether they would have it again.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'wtc_notes', 'table', 'owner', 'Feedback notes typed in the app, with the page and version they were typed on.', 'ShimmyCane/What-to-Cook'),
('what-to-cook', 'family_members',          'table', 'reads', 'Family members, owned by the habits app. Read for names and colours only.', 'ShimmyCane/What-to-Cook')
on conflict (app, object_name) do nothing;

-- The places to start with. Only a name that is not there yet is added. The ids are fixed: js/stock.js
-- (STARTING_PLACES) has the same rows for a device that has not signed in.
insert into public.wtc_storage (id, name, type, shelves, sort)
select v.id::uuid, v.name, v.type, v.shelves::jsonb, v.sort
from (values
    ('5e1f0000-0000-4000-8000-000000000001', 'Fridge',           'fridge',  '["Door", "Top shelf", "Middle shelf", "Bottom shelf", "Crisper drawer"]', 10),
    ('5e1f0000-0000-4000-8000-000000000002', 'Freezer',          'freezer', '["Top drawer", "Middle drawer", "Bottom drawer"]', 20),
    ('5e1f0000-0000-4000-8000-000000000003', 'Pantry',           'pantry',  '["Snacks & breakfast", "Grains & baking", "Cans", "Oils & spreads"]', 30),
    ('5e1f0000-0000-4000-8000-000000000004', 'Under the sink',   'cabinet', '["Shelf", "Floor"]', 40),
    ('5e1f0000-0000-4000-8000-000000000005', 'Supply closet',    'closet',  '["Top shelf", "Middle shelf", "Bottom shelf"]', 50),
    ('5e1f0000-0000-4000-8000-000000000006', 'Tool shelf',       'rack',    '["Shelf", "Floor"]', 60),
    ('5e1f0000-0000-4000-8000-000000000007', 'Attic',            'attic',   '["Seasonal", "Old bedding", "Bulk supplies"]', 70),
    ('5e1f0000-0000-4000-8000-000000000008', 'Cleaning shelf',   'rack',    '["Top shelf", "Bottom shelf"]', 80),
    ('5e1f0000-0000-4000-8000-000000000009', 'Garden shed',      'shed',    '["Shelf", "Floor"]', 90),
    ('5e1f0000-0000-4000-8000-000000000010', 'Craft shelf',      'rack',    '["Top shelf", "Bottom shelf"]', 100),
    ('5e1f0000-0000-4000-8000-000000000011', 'Medicine cabinet', 'cabinet', '["Top shelf", "Middle shelf", "Bottom shelf"]', 110)
) as v (id, name, type, shelves, sort)
where not exists (select 1 from public.wtc_storage s where lower(s.name) = lower(v.name))
on conflict do nothing;

-- ----------------------------------------------------------------------------
-- Check after Run: one row per table. Expect rls_on = true, policies = 1,
-- anon_grants = 0 and registered = 1 for all 16 wtc_ tables.
-- ----------------------------------------------------------------------------
select c.relname as table_name,
       c.relrowsecurity as rls_on,
       (select count(*) from pg_policy p where p.polrelid = c.oid) as policies,
       (select count(*) from information_schema.role_table_grants g
         where g.table_schema = 'public' and g.table_name = c.relname and g.grantee = 'anon') as anon_grants,
       (select count(*) from public.app_table_registry r
         where r.app = 'what-to-cook' and r.object_name = c.relname) as registered
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'wtc\_%'
order by 1;
