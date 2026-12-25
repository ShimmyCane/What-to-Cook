/* What to Make — turn typed, spoken or pasted words into draft rows, and guess what a name is and where it
 * goes. Rule-based and offline: no AI key, no network. Pure functions, so tests can run in Node.
 * The user always reviews the draft before anything is saved. This repository is public: everyday words only. */
(function (root) {
  'use strict';
  var inNode = typeof module !== 'undefined' && module.exports;
  function stock() { return root.WTCStock || (inNode ? require('./stock.js') : null); }
  function merge() { return root.WTCMerge || (inNode ? require('./merge.js') : null); }

  var NUMBER_WORDS = {
    a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
    nine: 9, ten: 10, dozen: 12, half: 0.5, quarter: 0.25, couple: 2, few: 3
  };
  var UNITS = ['g', 'kg', 'ml', 'l', 'cup', 'cups', 'tin', 'tins', 'can', 'cans', 'bottle', 'bottles',
    'bag', 'bags', 'box', 'boxes', 'pack', 'packs', 'packet', 'packets', 'jar', 'jars', 'loaf', 'loaves',
    'pint', 'litre', 'liter', 'lb', 'lbs', 'oz', 'tbsp', 'tsp', 'bunch', 'bunches', 'head', 'heads', 'clove',
    'cloves', 'stick', 'sticks', 'slice', 'slices', 'pot', 'pots', 'tub', 'tubs', 'carton', 'cartons', 'bar', 'bars', 'roll', 'rolls', 'tube', 'tubes'];
  var DROP = ['some', 'of', 'the', 'about', 'nearly', 'almost', 'maybe', 'lots', 'more', 'extra', 'still', 'left', 'there', 'is', 'are', 'we', 'have', 'got', 'gone', 'finished', 'a', 'an'];
  var LOW_WORDS = /(^|[^a-z])(nearly|almost|low|running low|last|bit of|end of|empty)(?![a-z])/;
  var WET = ['milk', 'yogurt', 'yoghurt', 'cream', 'butter', 'cheese', 'eggs', 'egg', 'meat', 'chicken', 'beef', 'pork',
    'fish', 'salmon', 'mince', 'sausage', 'bacon', 'ham', 'tofu', 'juice', 'sauce', 'ketchup', 'mayo', 'hummus',
    'lettuce', 'spinach', 'cucumber', 'tomato', 'tomatoes', 'peppers', 'carrots', 'apples', 'bananas', 'berries',
    'grapes', 'peas', 'sweetcorn', 'fruit', 'veg', 'vegetables', 'herbs', 'cabbage', 'broccoli', 'leftovers', 'soup', 'stock'];
  var FREEZER = ['frozen', 'freezer', 'ice cream', 'peas (frozen)'];
  var SPACE = ['fridge shelf', 'freezer drawer', 'pantry shelf', 'cupboard', 'counter space', 'drawer'];
  var CATEGORY = [
    ['Dairy', ['milk', 'yogurt', 'yoghurt', 'cream', 'butter', 'cheese', 'eggs', 'egg']],
    ['Meat and fish', ['meat', 'chicken', 'beef', 'pork', 'fish', 'salmon', 'mince', 'sausage', 'bacon', 'ham']],
    ['Produce', ['lettuce', 'spinach', 'cucumber', 'tomato', 'tomatoes', 'peppers', 'carrots', 'apples', 'bananas', 'berries', 'grapes', 'peas', 'sweetcorn', 'fruit', 'veg', 'vegetables', 'herbs', 'cabbage', 'broccoli']],
    ['Grains and pasta', ['rice', 'pasta', 'flour', 'oats', 'bread', 'cereal', 'noodles', 'couscous', 'quinoa']],
    ['Tins and jars', ['beans', 'lentils', 'chickpeas', 'tomato paste', 'soup', 'stock', 'sauce', 'ketchup', 'mayo', 'hummus']],
    ['Baking and spices', ['sugar', 'salt', 'pepper', 'cinnamon', 'spice', 'baking powder', 'yeast', 'vanilla']]
  ];

  // ---- supplies, tools and food: whole words; the match that ends last names the thing ----
  // Used up and bought again, never eaten.
  var SUPPLY = 'soap|detergent|laundry|softener|bleach|cleaner|disinfectant|sanitizer|sanitiser|sponge|wipe|scourer|scouring pad|' +
    'dishwasher tab|dishwasher tablet|dishwasher pod|dishwasher salt|dishwasher powder|rinse aid|washing powder|washing up liquid|' +
    'washing-up liquid|dish liquid|dishwashing liquid|stain remover|descaler|air freshener|toilet paper|toilet roll|toilet tissue|' +
    'bath tissue|paper towel|kitchen roll|tissue|napkin|paper plate|paper cup|straw|foil|plastic wrap|cling film|clingfilm|' +
    'saran wrap|bubble wrap|baking paper|parchment|parchment paper|wax paper|waxed paper|wrapping paper|printer paper|copy paper|' +
    'tissue paper|trash bag|garbage bag|bin bag|bin liner|sandwich bag|freezer bag|storage bag|zip bag|ziplock bag|zip lock bag|' +
    'ziploc|filter|battery|batteries|light bulb|lightbulb|bulb|tea light|toothpaste|toothbrush|tooth brush|floss|mouthwash|shampoo|' +
    'conditioner|body wash|shower gel|deodorant|razor|shaving cream|shaving gel|lotion|moisturizer|moisturiser|sunscreen|sun cream|' +
    'face cream|hand cream|cotton ball|cotton swab|cotton bud|q-tip|sanitary pad|tampon|diaper|nappy|nappies|medicine|ibuprofen|' +
    'paracetamol|acetaminophen|aspirin|antacid|antihistamine|cough drop|cough syrup|vitamin|supplement|iron tablet|bandage|band-aid|band aid|' +
    'plaster|first aid|first aid kit|bug spray|insect spray|hair spray|hairspray|polish|candle|match|matches|lighter|charcoal|glue|' +
    'tape|staple|nail|screw|bolt|sandpaper|paint|soil|potting soil|compost|mulch|fertilizer|fertiliser|weed killer|grass seed|' +
    'flower seed|vegetable seed|seed packet|cat food|dog food|pet food|fish food|bird seed|cat litter|litter|motor oil|antifreeze|' +
    'washer fluid|yarn|thread|crayon|marker|pen|pencil|envelope|stamp';
  // Kept, not used up: tools, pans, machines, bedding and things that go to the attic.
  var TOOL = 'knife|knives|pan|pot|skillet|wok|saucepan|stockpot|casserole dish|dutch oven|teapot|whisk|blender|peeler|spatula|tongs|' +
    'grater|oven dish|baking tray|baking sheet|sheet pan|cake tin|muffin tin|loaf tin|cutting board|chopping board|colander|strainer|' +
    'sieve|mixing bowl|measuring cup|measuring spoon|rolling pin|can opener|tin opener|opener|corkscrew|spoon|fork|ladle|masher|' +
    'shaker|frother|water bottle|garlic press|french press|kettle|toaster|mixer|microwave|air fryer|rice cooker|slow cooker|' +
    'instant pot|pressure cooker|coffee maker|food processor|waffle maker|waffle iron|popcorn maker|bread maker|ice cream maker|' +
    'thermometer|kitchen scale|vacuum|vacuum cleaner|iron|ironing board|fan|heater|humidifier|charger|extension cord|hammer|mallet|' +
    'wrench|spanner|screwdriver|screw driver|drill|drill bit|saw|plier|pliers|clippers|ladder|step stool|tape measure|measuring tape|' +
    'level|flashlight|torch|scissors|toolbox|tool box|tool|shovel|spade|rake|trowel|pruner|secateurs|shears|hose|watering can|' +
    'mower|lawn mower|wheelbarrow|bucket|broom|mop|dustpan|brush|paintbrush|paint brush|roller|plunger|stapler|sewing machine|' +
    'glue gun|blanket|duvet|comforter|quilt|pillow|pillowcase|bed sheet|sheet set|towel|bath towel|beach towel|hand towel|tea towel|' +
    'curtain|sleeping bag|tent|suitcase|luggage|bin|tote|crate|basket|hamper|decoration|ornament|wreath|christmas light|fairy light|' +
    'costume|coat|clothes';
  // Food words, so that "sponge cake" and "rice paper" stay food.
  var FOODS = WET.concat.apply(WET, CATEGORY.map(function (c) { return c[1]; })).concat(['cake', 'sponge cake', 'sponge finger', 'pie',
    'pastry', 'noodle', 'cracker', 'biscuit', 'cookie', 'tea', 'coffee', 'chocolate', 'mix', 'water', 'oil', 'vinegar', 'honey', 'jam',
    'rice paper', 'garlic', 'garlic bulb', 'fennel bulb', 'cooking spray', 'oil spray', 'lasagne sheet', 'lasagna sheet', 'nori sheet']).join('|');

  function wordRe(list) {
    var longFirst = list.split('|').sort(function (a, b) { return b.length - a.length; }).join('|');
    return new RegExp('(^|[^a-z0-9])(' + longFirst + ')(es|s)?(?![a-z])', 'g');
  }
  function lastMatch(re, text) {
    var found = null, m, from, end;
    re.lastIndex = 0;
    while ((m = re.exec(text))) {
      from = m.index + m[1].length;
      end = m.index + m[0].length;
      if (!found || end > found.end || (end === found.end && from < found.from)) found = { from: from, end: end };
      re.lastIndex = from + 1;
    }
    return found;
  }
  var KIND_RES = [['supply', wordRe(SUPPLY)], ['tool', wordRe(TOOL)], ['food', wordRe(FOODS)]];
  // 'supply', 'tool', 'food', or null when no word in the name says.
  function classify(name) {
    var text = String(name || '').toLowerCase(), best = null;
    KIND_RES.forEach(function (row) {
      var m = lastMatch(row[1], text);
      if (m && (!best || m.end > best.end || (m.end === best.end && m.from < best.from))) best = { kind: row[0], from: m.from, end: m.end };
    });
    return best ? best.kind : null;
  }

  function words(s) { return s.toLowerCase().replace(/[^a-z0-9\s'().\/-]/g, ' ').split(/\s+/).filter(Boolean); }

  function parseQuantity(tokens) {
    var qty = null, unit = '', i = 0;
    var first = tokens[0] || '';
    if (/^\d+(\.\d+)?$/.test(first)) { qty = parseFloat(first); i = 1; }
    else if (/^\d+\/\d+$/.test(first)) { var p = first.split('/'); qty = parseInt(p[0], 10) / parseInt(p[1], 10); i = 1; }
    else if (NUMBER_WORDS.hasOwnProperty(first)) { qty = NUMBER_WORDS[first]; i = 1; }
    if (qty === null && tokens[0] === 'a' && tokens[1] === 'half') { qty = 0.5; i = 2; }
    if (qty !== null && tokens[i] === 'and' && tokens[i + 1] === 'a' && tokens[i + 2] === 'half') { qty += 0.5; i += 3; }
    // skip "a" / "an" / "of" between the number and the unit: "half a bag of rice", "one of the tins"
    var j = i;
    while (qty !== null && (tokens[j] === 'a' || tokens[j] === 'an' || tokens[j] === 'of')) j++;
    // A unit is followed by what it holds; "6 rolls" on its own are rolls.
    if (UNITS.indexOf(tokens[j]) !== -1 && tokens.length > j + 1) { unit = tokens[j]; i = j + 1; }
    var rest = tokens.slice(i);
    if (qty !== null && unit === '' && rest.length === 0) { return { qty: qty, unit: '', rest: [] }; }
    return { qty: qty, unit: unit, rest: rest };
  }

  function cleanName(tokens) {
    var out = tokens.filter(function (t) { return DROP.indexOf(t) === -1; });
    return out.join(' ').replace(/\s+/g, ' ').trim();
  }

  function guessKind(name) {
    var said = classify(name);
    if (said === 'supply' || said === 'tool') return said;
    if (SPACE.some(function (t) { return name.indexOf(t) !== -1; })) return 'space';
    if (WET.some(function (t) { return name.indexOf(t) !== -1; })) return 'wet';
    return 'dry';
  }

  function guessPlace(name, kind, lowerText) {
    if (kind !== 'wet' && kind !== 'dry') return 'other';
    if (FREEZER.some(function (t) { return lowerText.indexOf(t) !== -1; })) return 'freezer';
    return kind === 'wet' ? 'fridge' : 'pantry';
  }

  function guessCategory(name) {
    for (var i = 0; i < CATEGORY.length; i++) {
      if (CATEGORY[i][1].some(function (t) { return name.indexOf(t) !== -1; })) return CATEGORY[i][0];
    }
    return '';
  }

  // Split on new lines, commas, semicolons, full stops and the word "and" (but not inside "fish and chips" style names; the review step fixes those).
  function splitChunks(text) {
    return String(text || '')
      .split(/\n|[,;]|\.(?=\s|$)|\s+and\s+(?=(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|half|a|an|some)\b)/i)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  function parseLine(line) {
    var lower = line.toLowerCase();
    var toks = words(line);
    var q = parseQuantity(toks);
    var name = cleanName(q.rest);
    if (!name) return null;
    var kind = guessKind(name);
    var low = LOW_WORDS.test(lower);
    return {
      name: name,
      kind: kind,
      category: kind === 'wet' || kind === 'dry' ? guessCategory(name) : '',
      quantity: q.qty,
      unit: q.unit,
      stored_location: guessPlace(name, kind, lower),
      quality: low ? 'fair' : 'unknown',
      notes: low ? 'running low (from: ' + line.trim() + ')' : '',
      raw: line.trim()
    };
  }

  function parseTranscript(text) {
    return splitChunks(text).map(parseLine).filter(Boolean);
  }

  // ---- rows copied from a spreadsheet: name, how many, unit, place, shelf ----
  var COLUMNS = ['name', 'quantity', 'unit', 'place', 'shelf'];
  var HEADINGS = {
    name: /^(name|item|items|thing|things|what)$/, quantity: /^(how many|quantity|qty|count|amount|number|#)$/,
    unit: /^units?$/, place: /^(place|location|where|container)$/, shelf: /^(shelf|shelves)$/
  };
  // Tabs when there are any (a spreadsheet's own copy), commas otherwise. "Quoted, cells" stay whole.
  function splitCells(text) {
    var s = String(text || '').replace(/\r\n?/g, '\n'), sep = s.indexOf('\t') !== -1 ? '\t' : ',';
    var rows = [], row = [], cell = '', quoted = false, i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charAt(i);
      if (quoted) {
        if (c !== '"') cell += c;
        else if (s.charAt(i + 1) === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
      else if (c === sep) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    row.push(cell.trim());
    rows.push(row);
    return rows.filter(function (r) { return r.join('') !== ''; });
  }
  // A first line of headings, in any order: which column is which. null when it is not headings.
  function headingsOf(cells) {
    var map = [], named = 0, known = 0, odd = false;
    cells.forEach(function (cell, i) {
      var word = cell.toLowerCase().replace(/[?:]/g, '').trim();
      if (!word) return;
      var key = COLUMNS.filter(function (k) { return HEADINGS[k].test(word); })[0];
      if (key) { map[i] = key; known++; if (key === 'name' || key === 'place') named++; } else odd = true;
    });
    // Columns of other things beside them are fine once two headings are certain.
    return named && (!odd || known > 1) ? map : null;
  }
  // { rows: [{ name, quantity, unit, place, shelf }] (all text), header, extra: columns were left out }
  function parseTable(text) {
    var grid = splitCells(text), map = grid.length ? headingsOf(grid[0]) : null, extra = false;
    if (map) grid = grid.slice(1);
    var rows = grid.map(function (cells) {
      var row = { name: '', quantity: '', unit: '', place: '', shelf: '' };
      cells.forEach(function (cell, i) {
        var key = map ? map[i] : COLUMNS[i];
        if (key) row[key] = cell.replace(/\s+/g, ' ');
        else if (cell) extra = true;
      });
      // "2 bags" in the how-many column is 2, bags.
      var both = !row.unit && row.quantity.match(/^([\d.,\/½¼¾⅓⅔]+)\s+([a-z][a-z .]*)$/i);
      if (both && !isNaN(amountOf(both[1]))) { row.quantity = both[1]; row.unit = both[2]; }
      return row;
    });
    return { rows: rows, header: !!map, extra: extra };
  }
  var FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 0.33, '⅔': 0.67 };
  // How many, as typed: a number, null when blank, NaN when it is not a number.
  function amountOf(text) {
    var s = String(text == null ? '' : text).trim().toLowerCase(), m;
    if (!s) return null;
    if (NUMBER_WORDS.hasOwnProperty(s)) return NUMBER_WORDS[s];
    m = s.match(/^(\d*)\s*([½¼¾⅓⅔])$/);
    if (m) return (+m[1] || 0) + FRACTIONS[m[2]];
    m = s.match(/^(?:(\d+)[ -]+)?(\d+)\/(\d+)$/);
    if (m) return +m[3] ? (+m[1] || 0) + m[2] / m[3] : NaN;
    if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
    s = s.replace(/^[x×]\s*|\s*[x×]$/g, '');
    return /^(\d+(\.\d*)?|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
  }

  // ---- where things go ----
  var TYPE_WORDS = [['freezer', /freez/], ['fridge', /fridge|refrigerator/], ['pantry', /pantry|larder/], ['attic', /attic|loft/],
    ['shed', /\bshed\b|greenhouse/], ['drawer', /drawer|dresser/], ['closet', /closet|wardrobe/], ['rack', /rack|shelf|shelves|shelving|bench|workshop|garage/],
    ['box', /\b(box|boxes|bin|crate|tote|chest|trunk|basket)\b/], ['cabinet', /cabinet|cupboard|vanity|sink/]];
  // What kind of place a new name sounds like.
  function guessType(name) {
    var s = String(name || '').toLowerCase();
    var hit = TYPE_WORDS.filter(function (t) { return t[1].test(s); })[0];
    return hit ? hit[0] : 'cabinet';
  }

  // [which names, which place (by its name)]. The first that fits and has such a place wins.
  var TOOL_HOMES = [
    [/shovel|spade|\brake|trowel|pruner|secateurs|shears|\bhose|watering can|mower|wheelbarrow/, /shed|garden/],
    [/blanket|duvet|comforter|quilt|pillow|bed sheet|sheet set|decoration|ornament|wreath|costume|suitcase|luggage|christmas|fairy light|\btent|sleeping bag/, /attic|loft/],
    [/vacuum|\bmop|broom|bucket|dustpan|brush|plunger/, /clean|laundry/],
    [/hammer|mallet|wrench|spanner|screw ?driver|\bdrill|\bsaws?\b|plier|ladder|tape measure|measuring tape|\blevel|tool/, /tool|workshop|garage/]
  ];
  var SUPPLY_HOMES = [
    [/cat food|dog food|pet food|bird seed|litter|motor oil|antifreeze|washer fluid/, /garage|supply/],
    [/soil|compost|mulch|fertili|weed killer|grass seed|flower seed|vegetable seed|seed packet/, /shed|garden/],
    [/yarn|thread|crayon|marker|glue|paint|\bpens?\b|pencil/, /craft/],
    [/medicine|ibuprofen|paracetamol|acetaminophen|aspirin|antacid|antihistamine|cough|vitamin|supplement|bandage|band[- ]aid|plaster|first aid/, /medicine|first aid/],
    [/detergent|softener|bleach|cleaner|sponge|\bdish|soap|disinfectant|rinse aid|scour|wipe|descaler|trash|garbage|bin (bag|liner)|washing/, /sink|clean|laundry/],
    [/./, /supply/]
  ];
  /* The place a new thing would go when nobody has said: a place id, or null (Unsorted).
   * location is 'fridge', 'freezer', 'pantry' or other; places are wtc_storage rows in order. */
  function guessStorage(name, kind, location, places) {
    var all = places || [], n = String(name || '').toLowerCase(), i, hit;
    if (kind === 'space') return null;
    if (kind !== 'tool' && kind !== 'supply') {
      hit = all.filter(function (p) { return p.type === location; })[0];
      return hit ? hit.id : null;
    }
    var homes = kind === 'tool' ? TOOL_HOMES : SUPPLY_HOMES;
    for (i = 0; i < homes.length; i++) {
      if (!homes[i][0].test(n)) continue;
      hit = all.filter(function (p) { return homes[i][1].test(String(p.name).toLowerCase()); })[0];
      if (hit) return hit.id;
    }
    return null;
  }

  // ---- the same thing again ----
  // The last line of this name: one still in stock first, then the one changed last.
  function previousLine(name, items) {
    var S = stock(), M = merge(), key = S.norm(name);
    if (!key) return null;
    return (items || []).filter(function (it) { return S.norm(it.name) === key; }).sort(function (a, b) {
      return (b.status === 'in_stock') - (a.status === 'in_stock') || M.time(b.updated_at) - M.time(a.updated_at);
    })[0] || null;
  }
  /* What a new line takes from that one, apart from its kind and place. unit: the unit typed now ('' = none).
   * The size and the numbers only carry over when it is counted the same way. */
  function carryOver(previous, unit) {
    var out = { unit: unit || (previous && previous.unit) || '' };
    if (!previous) return out;
    function copy(keys) {
      keys.forEach(function (k) { if (previous[k] !== undefined && previous[k] !== null && previous[k] !== '') out[k] = previous[k]; });
    }
    copy(['category', 'shape', 'decay_curve', 'tracking', 'fav']);
    if (!unit || stock().sameUnit(unit, previous.unit)) copy(['size_label', 'full_quantity', 'keep_quantity']);
    // A rate set by hand runs by itself: two lines at once would both count down.
    if (previous.status !== 'in_stock') copy(['daily_rate']);
    return out;
  }

  var api = { parseTranscript: parseTranscript, parseLine: parseLine, splitChunks: splitChunks, parseQuantity: parseQuantity,
    classify: classify, parseTable: parseTable, amountOf: amountOf, guessType: guessType, guessStorage: guessStorage,
    previousLine: previousLine, carryOver: carryOver };
  root.WTCParse = api;
  if (inNode) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
