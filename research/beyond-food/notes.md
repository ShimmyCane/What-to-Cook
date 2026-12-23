# More than food

My own split. It decides which reminders a thing gets.

| Kind | Examples | Runs out? | Spoils? | What the app watches |
|---|---|---|---|---|
| Food | milk, rice | yes | yes | date, amount, rate |
| Supply | toilet paper, soap, batteries | yes | mostly no | amount, rate, keep-on-hand |
| Durable | hammer, flashlight, blender | no | no | where it is, lent out, service or warranty date |

Today the code treats everything that is not a tool or a space as food (`isFood` in `js/stock.js`). Supplies need their own kind, or they would show up in Prep and Week as ingredients.

## Where each kind helps

- **Supplies** gain the most: they are boring to track and annoying to run out of. Empty outlines and "one open, one spare" need almost no typing.
- **Durables** are mostly "where is it?". Record once, move rarely. Search and a shelf picture are enough.
- **Dated non-food** (batteries, sunscreen, medicine) takes an expiry date like food. Medicine is health information: family sign-in only, never in the repo.

## Emergency kit

Public checklists suggest looking at water and food in a kit about every six months and replacing stored batteries by their shelf life ([ready.gov kit list](https://www.ready.gov/kit), [CDC checklist](https://cdc.gov/children-and-school-preparedness/resources/emergency-kit-checklist.html), [REI](https://www.rei.com/learn/expert-advice/how-to-maintain-your-emergency-kit)). A "Kit" place with a six-month shelf check covers it.
