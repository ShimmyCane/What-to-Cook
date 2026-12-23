# What to Make — Convo v1.2

**Project:** What to Make
**Round:** 12. The owner, 2026-12-23: the aim is to track what is in the house, not only food; "more like what to make" than what to cook. Food moves fastest, other things last much longer. A visual version: shelves, pantry, fridge, freezer and cabinets filled with little things, showing at a glance how full and how many, that can be moved between shelves, with a spreadsheet behind to organise. It need not copy the real storage. Add processes worth taking up to a research folder (none existed; made here), show screenshots, then agents build it.

## Done

- `research/`: notes on showing, restocking, adding and non-food things; a design; a build plan for agents.
- A clickable mockup with sample data in `research/visual-inventory/mockup/`. The app itself is unchanged.

## Decisions I made (say if you want them changed)

- Shelves and List are two views of the same lines, not two records.
- A count and its fill are one number (1½ = one full, one half).
- Moving has its own mode, so scrolling never moves anything.
- No barcode scanning yet.

## Open

1. Name: **What to Make** (used in the mockup), What We Have, Home Shelves, or keep What to Cook? The repo and web address can stay either way.
2. Which places should exist on day one? The mockup shows fridge, freezer, pantry, under the sink, supply closet and tool shelf.
3. Should Recipes, Prep and Week move under one **Cook** tab?
4. May the unit text be tidied once (size and fill moved into their own fields), with the SQL shown to you first?
5. What should change in the look before the build?

## Answers

1. **What to Make**, everywhere, including the home-page shortcut.
2. The six places are right, with more over time: an attic with named shelves (seasonal things, old bedding, bulk supplies), a cleaning shelf, a garden shed, a craft shelf. The owner adds containers and placeholders in a table; Claude takes care of the pictures.
3. Yes to a **Cook** tab. Crafts and a workshop may get tabs too.
4. The unit tidy-up was not clear: show it with examples. Test it; the owner would rather not paste SQL.
5. The look is right. The owner's iPad and iPhone are too old for the private preview page, so the preview goes on the site.

Also asked:
- The database holds the records, each device keeps a copy. Every change is time-stamped; the latest wins; keep a log of clashes.
- Ask "do you still have this?" when the app expects something to be gone.
- Each item has its own decay curve: linear or quadratic, nothing more.
- Repos talk to each other through the notes table in the family database.
