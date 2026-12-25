-- ============================================================================
-- What to Make — tidy the unit box, once. Run after shelves.sql (it needs size_label).
--
-- The unit box has been holding sizes and remarks as well as the unit:
--   "bottle (24 oz, half left)"  ->  unit "bottle", size "24 oz"
-- (the half is already in the amount, so the words go). A remark moves to notes.
--
-- Each changed line gets a ledger row holding the old amount and unit, so it can be
-- put back. "kept" rows count as no use. Running it again changes nothing.
-- Rules only here: no food names belong in this file.
-- ============================================================================
begin;

create temporary table wtc_tidy on commit drop as
-- preview:start
with line as (
    select id, name, quantity, unit, notes,
           regexp_match(unit, '^\s*([^(]*?)\s*\((.*)\)\s*$') as bracket
    from public.wtc_items
    where status = 'in_stock'
), split as (
    select id, name, quantity, unit, notes,
           coalesce(bracket[1], btrim(unit)) as head,
           coalesce(bracket[2], '')          as inside
    from line
), word as (
    select s.id, btrim(w.part) as part, w.n,
           case
               when btrim(w.part) ~* '^(about )?[0-9.]+ ?(fl oz|oz|lb|kg|g|ml|l|count|ct)$' then 'size'
               when btrim(w.part) ~* '^([0-9]+-pack|[a-z]+ size|small|medium|large|[0-9]+ packs? each)$' then 'size'
               when btrim(w.part) ~* '^((about )?(half|[0-9]+/[0-9]+) (left|full))$' and s.quantity < 1 then 'gone'
               when btrim(w.part) ~* '^count not said$' and s.quantity is null then 'gone'
               else 'note'
           end as sort
    from split s
    cross join lateral unnest(string_to_array(s.inside, ',')) with ordinality as w(part, n)
    where s.inside <> ''
), words as (
    select id,
           string_agg(part, ', ' order by n) filter (where sort = 'size') as sizes,
           string_agg(part, ', ' order by n) filter (where sort = 'note') as remarks
    from word
    group by id
), shaped as (
    select s.*, w.sizes, w.remarks,
           regexp_match(s.head, '^(fl oz|oz|lb|kg|g|ml|L) (jar|bag|bottle|box|tub|can)$', 'i') as measured,
           regexp_match(s.head, '^(small|medium|large) (.+)$', 'i')                            as graded,
           regexp_match(s.head, '^(pack) (of .+)$', 'i')                                       as packed,
           s.head ~* '^(count not said|some|little left|leftover|assorted)$'                    as only_remark
    from split s
    left join words w on w.id = s.id
), result as (
    select id, name,
           quantity as old_quantity,
           unit     as old_unit,
           case when measured is not null then 1 else quantity end as quantity,
           case
               when measured is not null then measured[2]
               when graded is not null then graded[2]
               when packed is not null then packed[1]
               when only_remark then ''
               else head
           end as unit,
           concat_ws(', ',
               case when measured is not null and quantity is not null then quantity::text || ' ' || measured[1] end,
               graded[1],
               packed[2],
               sizes) as size_label,
           concat_ws('; ',
               nullif(notes, ''),
               case when only_remark and not (head ~* '^count not said$' and quantity is null) then head end,
               remarks) as notes
    from shaped
)
select * from result
where unit is distinct from old_unit
-- preview:end
;

insert into public.wtc_checkins (item_id, action, note)
select id, 'kept', 'unit tidied, was: ' || coalesce(old_quantity::text, '?') || ' ' || old_unit
from wtc_tidy;

update public.wtc_items i
set unit = t.unit, quantity = t.quantity, size_label = t.size_label, notes = t.notes,
    updated_at = timezone('utc', now())
from wtc_tidy t
where i.id = t.id;

commit;
