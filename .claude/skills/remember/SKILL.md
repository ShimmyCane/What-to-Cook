---
name: remember
description: Record or look up things the family wants to remember (returns to make, sizes, lessons learned) in the Remember tab of the app. Use when the owner says "remember", "lessons learned", "we need to return", gives a size or measurement, or asks about one.
---

# Remember

Rows of `public.wtc_notes` in the Family Supabase project (`twvqvutrcobedvuhnzxq`). This is private family data: never write any of it into this public repo, a commit message, a PR or a URL.

## Look up

```sql
select id, page, status, text, noted_at from public.wtc_notes where page like 'remember:%' order by noted_at;
```

## Record

- `page`: `remember:todo` (something to do, such as a return), `remember:fact` (a size, a preference, where something is) or `remember:lesson` (what to do differently next time).
- `text`: a short title on the first line, then the detail. At most 2000 characters. Say who said it when that matters, and the date a measurement was taken: feet and sizes change.
- `status`: `open`; set `done` when the to-do is done or the fact is no longer true. A changed size is a new row, with the old one set `done`.
- Write only what was said. A lesson you draw yourself is offered to the owner, not saved as theirs.
- Look first, so the same thing is not recorded twice.
- The app only sends a change of `status`, so to fix wording use SQL, then tell the owner to reopen the app.

```sql
insert into public.wtc_notes (text, page, version, status) values (E'Title\nDetail', 'remember:todo', '<app version from js/config.js>', 'open');
```
