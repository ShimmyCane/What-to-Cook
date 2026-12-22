# What to Cook — Convo v1.1

**Project:** What to Cook
**Round:** 11. The owner, 2026-12-22: security is an issue; keep private things in the database and pull them from there. The app is used about once a month, as a reference: something is on sale, do we have it, is it still good?

## Done

- Family names are read from `family_members`. Kitchen to-dos moved to `wtc_notes`.
- Search answers "do we have it?": every line in stock, then what has gone and when.
- `supabase/lock_to_family.sql` written, to be pasted: only family logins reach the `wtc_` tables.

## Open

1. New sign-ups are on in the Supabase project. Turn them off.
2. The repo stays public. Names and household notes are removed from current files; git history still holds them. Rewrite history?
3. No new private-information table was needed: `family_members` and `wtc_notes` hold it.
