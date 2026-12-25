-- ============================================================================
-- What to Make — shelves: the places things are kept, and where each line sits in them.
-- Paste the whole file into the Family project's SQL editor and press Run. Re-runnable.
-- Adds one table and a few columns; no row is changed or deleted. Run it before the app that
-- uses it is published, then tidy_units.sql. The same change is in schema.sql.
-- ============================================================================
begin;

-- Places: a fridge, a cabinet, the attic. shelves holds the shelf names, top first.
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

-- Family only, as for every other wtc_ table.
revoke all on public.wtc_storage from anon;
grant select, insert, update, delete on public.wtc_storage to authenticated;
drop policy if exists "Family can manage wtc_storage" on public.wtc_storage;
create policy "Family can manage wtc_storage" on public.wtc_storage for all to authenticated
    using (public.family_role() is not null) with check (public.family_role() is not null);

insert into public.app_table_registry (app, object_name, object_type, access, description, repo) values
('what-to-cook', 'wtc_storage', 'table', 'owner', 'Places things are kept (fridge, cabinets, attic) and their shelf names.', 'ShimmyCane/What-to-Cook')
on conflict (app, object_name) do nothing;

-- Where a line sits, how it is drawn, how much is full and how much to keep, and how it goes off.
alter table public.wtc_items
    add column if not exists storage_id uuid references public.wtc_storage (id) on delete set null,
    add column if not exists shelf smallint not null default 0,
    add column if not exists position numeric not null default 0,
    add column if not exists shape text not null default '',
    add column if not exists size_label text not null default '',
    add column if not exists full_quantity numeric check (full_quantity is null or full_quantity > 0),
    add column if not exists keep_quantity numeric check (keep_quantity is null or keep_quantity >= 0),
    add column if not exists decay_curve text not null default 'linear' check (decay_curve in ('linear', 'quadratic'));

-- kind gains 'supply': used up and restocked, never eaten. The old check is replaced, whatever its name.
do $$
declare
    r record;
begin
    for r in
        select c.conname, c.conrelid::regclass as tbl
        from pg_constraint c
        join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
        where c.contype = 'c' and a.attname = 'kind'
          and c.conrelid in ('public.wtc_items'::regclass, 'public.wtc_foods'::regclass)
    loop
        execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    end loop;
end $$;
alter table public.wtc_items add constraint wtc_items_kind_check check (kind in ('dry', 'wet', 'tool', 'space', 'supply'));
alter table public.wtc_foods add constraint wtc_foods_kind_check check (kind in ('', 'dry', 'wet', 'tool', 'space', 'supply'));

-- One line per name, expiry date and place, so two cabinets may each hold the same thing. A line with
-- no place counts as one place (without the coalesce, blanks would never count as duplicates).
drop index if exists public.wtc_items_stock_key;
create unique index wtc_items_stock_key
    on public.wtc_items (lower(name), coalesce(expires_on, date '1900-01-01'), stored_location,
                         coalesce(storage_id, '00000000-0000-0000-0000-000000000000'::uuid))
    where status = 'in_stock';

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

commit;

-- Check after Run: expect rls_on = true, policies = 1, anon_grants = 0, registered = 1.
select c.relname as table_name,
       c.relrowsecurity as rls_on,
       (select count(*) from pg_policy p where p.polrelid = c.oid) as policies,
       (select count(*) from information_schema.role_table_grants g
         where g.table_schema = 'public' and g.table_name = c.relname and g.grantee = 'anon') as anon_grants,
       (select count(*) from public.app_table_registry r
         where r.app = 'what-to-cook' and r.object_name = c.relname) as registered,
       (select count(*) from public.wtc_storage) as places
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'wtc_storage';
