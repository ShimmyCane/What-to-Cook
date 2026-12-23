# Getting things in

The record goes stale when adding is work. In order of effort to build:

| Way | State | Note |
|---|---|---|
| Voice memo or typed list | Built | Teach `parse.js` the new places and non-food words |
| Tap on a shelf (+), pick a picture | Proposed | Good for one or two things, and for tools |
| Put away from the shopping list | Built | Should land each thing back on its shelf |
| Photo or receipt read by Claude in a chat | Works by hand (`new-purchase` skill) | No key in the browser |
| Barcode scan | Later | See below |

## Barcodes

- The browser's [BarcodeDetector](https://developer.mozilla.org/docs/Web/API/Barcode_Detection_API) is not available by default on iPhone or iPad Safari ([caniuse](https://caniuse.com/mdn-api_barcodedetector)). A scanner would need a bundled decoder, which is a large file.
- [Open Food Facts](https://world.openfoodfacts.org/) is an open product database that can be asked by barcode. It covers food, with gaps, and little else.
- A lookup sends the barcode to an outside service. That would be the first time the app tells anyone outside the database what is in the house, so it should be a choice.

Recommendation: skip barcodes until adding by voice and by tapping a shelf has been tried for a while.
