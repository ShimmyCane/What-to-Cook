# Showing what we have

## Other apps

Read from store listings and project pages, not tried hands-on.

| App | What it does | Take |
|---|---|---|
| [Pantry Check](https://apps.apple.com/us/app/id966702368) | List-based inventory of pantry and fridge | The list is still needed for sorting and bulk edits |
| [OnShelf](https://apps.apple.com/app/id6757514077) | Photos of shelves; marks stocked, running low, likely out | Three states are enough for a glance |
| [InventAI For Home](https://apps.apple.com/app/id6762793520) | Rooms, shelves and boxes as containers | Let people make their own places |
| [Grocy](https://grocy.info/) ([source](https://github.com/grocy/grocy)) | Self-hosted; locations, minimum stock, shopping list | Minimum stock drives the shopping list |

I found none that draws the shelves and lets you move things on them. That was a short search, so treat it as "not common", not as "does not exist".

## Shadow boards

In workshops, each tool's outline is painted where it hangs, so an empty outline says at once what is missing and where it goes back ([Wikipedia](https://en.wikipedia.org/wiki/Shadow_board), [Flexpipe](https://www.flexpipeinc.com/us_en/shadow-boards)).

For us: a thing that ran out keeps its place as a dashed outline. Tapping it adds it to the shopping list.

## Reading a picture at a glance

My own rules, not from a study:

| What you want to know | Shown by |
|---|---|
| What is it? | Shape (bottle, jar, bag, box, roll) and colour, with the name on the shelf edge |
| How full? | Height of the colour inside the shape |
| How many? | Number of shapes; past a few, "×12" |
| What is missing? | Dashed outlines up to the number you keep |
| Use soon? | A coral tag with days left |
| Not counted? | A grey "?" |

Colour never carries a meaning on its own: every state also has a word or a shape.

## Moving things

- Anything done by dragging also needs a way with single taps ([WCAG 2.2, 2.5.7 Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements)). So: tap a thing, tap a shelf.
- Moving is its own mode ("Arrange"), so scrolling a phone never shifts a shelf by accident.
- Undo, always in view.
- Pointer events are enough; no drag library.

## Keep the list too

A spreadsheet answers "sort by date" and "change twenty rows" better than any drawing. Keep both over the same rows: **Shelves** to look and arrange, **List** to sort and tidy.
