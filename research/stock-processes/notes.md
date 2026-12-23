# Routines from shops, warehouses and food safety

## Keep-on-hand number (par level)

Stock is compared with a set target, and the difference is what to order ([Workday, PAR inventory](https://doc.workday.com/admin-guide/en-us/spend-management/inventory/par-inventory/tjm1534283978998.html)). Grocy does this with a minimum per product.

For us: "keep 12 rolls". It draws the empty outlines and feeds Restock, for things with no usage history yet. The learned rate still works where it exists.

## Two-bin

Split the stock in two. When the first is empty, that is the signal to buy, and the second covers the wait ([Oracle](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/24b/faims/two-bin-replenishment.html)).

For us: "one open, one spare" for soap, toothpaste, oil. Nothing to count: the spare's outline going empty is the signal.

## Oldest first

Put new things behind old ones and use the front first ([REI on emergency kits](https://www.rei.com/learn/expert-advice/how-to-maintain-your-emergency-kit)). On screen: a new purchase of the same food goes behind, and the older one, with its date, stays in front.

## Date labels

"Best if Used By" is about quality, not safety, and USDA and FDA recommend that wording ([USDA](https://www.fsis.usda.gov/news-and-events/news/usda-revises-guidance-date-labeling-reduce-food-waste), [FDA and USDA request for information, 2024](https://www.fda.gov/news-events/press-announcements/usda-fda-seek-information-about-food-date-labeling-aim-provide-further-clarity-transparency-and-cost)).

For us: a passed date says "check it", not "throw it away".

## How long food keeps

USDA's FoodKeeper data gives fridge, freezer and pantry times, as JSON, in the public domain (CC0) ([data.gov](https://catalog.data.gov/dataset/fsis-foodkeeper-data)). It could fill `wtc_foods.fridge_days`. The times are guidance.

## Cycle counting

Count a small part on a rotation instead of everything once ([NetSuite](https://www.netsuite.com/portal/resource/articles/inventory-management/cycle-count-vs-physical-count.shtml), [Oracle](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/24b/famml/cycle-counting.html)). Count what moves fast or matters more often.

For us: "Check this shelf". Each thing is tapped: still there, less, gone. Fridge weekly, pantry monthly, closets twice a year. `counted_on` already records when.
