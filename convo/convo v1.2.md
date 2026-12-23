# What to Cook — Convo v1.2

**Project:** What to Cook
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

