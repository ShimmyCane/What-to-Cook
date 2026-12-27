/* What to Make — which picture a line gets: guess(item) -> { shape, color, sure }.
 * item: { name, unit, category, kind, shape, size_label }, all optional. A known item.shape wins.
 * sure = false means it fell back to a general picture, so someone should look at it.
 * Pure: no page, storage or network (tests/shape.test.js). Shapes are drawn in js/sprites.js.
 * This repository is public: only everyday words belong here, never names copied from the pantry. */
(function (root) {
  'use strict';
  var inNode = typeof module !== 'undefined' && module.exports;
  var nodeSprites = inNode ? require('./sprites.js') : null;
  function sprites() { return root.Sprites || nodeSprites; }

  /* NAMES: [shape, words, flag]. Words are a regular expression; a plural s or es is allowed.
   * The match that ends last in the name wins ("apple juice" is juice), then the longest ("coffee beans").
   * flag: 'own'   the picture is this thing whatever the unit says (a bag of apples is still apples)
   *       'fresh' 'own', but a pouch when frozen, and a tin, jar or bottle of it is that container
   *       'veg'   a unit still decides (a tin of beans); becomes a pouch when frozen
   *       'own-bottle'  a container unit decides, except "bottle": these are bottles with a shape of their own
   *       none    a container unit decides: "bottle" of anything is a bottle */
  var NAMES = [
    // things that look like themselves
    ['eggs', 'egg', 'own'],
    ['bread', 'bread|baguette|sourdough|focaccia|brioche|challah|loaf|loaves', 'own'],
    ['apple', 'apple', 'fresh'],
    ['banana', 'banana|plantain', 'fresh'],
    ['lemon', 'lemon|lime', 'fresh'],
    ['carrot', 'carrot|parsnip', 'fresh'],
    ['lettuce', 'lettuce|spinach|kale|cabbage|salad|greens|chard|bok choy|broccoli|cauliflower|celery|asparagus|herb|cilantro|parsley|basil|fresh mint|mint leaf|mint leaves|dill|scallion|green onion|spring onion|leek', 'fresh'],
    ['round', 'orange|onion|potato|tomato|peach|peaches|pear|avocado|garlic|ginger|mango|mangoes|kiwi|plum|nectarine|clementine|tangerine|mandarin|peppers|bell pepper|pineapple|squash|pumpkin|zucchini|cucumber|eggplant|mushroom|melon|watermelon|grapefruit|beet|yam|radish|apricot|sweet potato|red onion', 'fresh'],
    ['butter', 'butter|margarine'],
    ['cheese', 'cheese|cheddar|parmesan|mozzarella|brie|feta|gouda|provolone'],

    // cartons, cans, bottles, jars, tubs
    ['carton', 'milk|cream|half (?:and|&) half|broth|stock|creamer|juice|egg white|almond milk|oat milk|soy milk|half-and-half'],
    ['can', 'bean|chickpea|garbanzo|tuna|soup|corn|sweet corn|chili|sardine|anchov(?:y|ies)|soda|seltzer|sparkling water|beer|spray paint|cooking spray', 'veg'],
    ['can', 'coconut milk|coconut cream|tomato paste|tomato puree|pumpkin puree|condensed milk|evaporated milk|(?:diced|crushed|canned|peeled|whole) tomato(?:es)?|canned [a-z]+'],
    ['bottle', 'oil|vinegar|sauce|ketchup|mustard|dressing|syrup|water|wine|extract|kombucha|lemonade|drink|shampoo|conditioner|rubbing alcohol|peroxide|mouthwash|glue|soy sauce|hot sauce|fish sauce|salad dressing|cider|juice drink|lemon juice|lime juice|marinade'],
    ['jar', 'jam|jelly|preserves|marmalade|honey|peanut butter|almond butter|cashew butter|nut butter|cookie butter|apple butter|nutella|mayo|mayonnaise|pickle|olive|caper|salsa|pesto|pasta sauce|tomato sauce|pizza sauce|alfredo(?: sauce)?|marinara(?: sauce)?|apple ?sauce|curry paste|miso|tahini|kimchi|sauerkraut|spice|cinnamon|cumin|paprika|oregano|turmeric|nutmeg|peppercorn|pepper|black pepper|white pepper|red pepper flakes|salt (?:and|&) pepper|garlic powder|onion powder|chil[il] powder|chil[il] flakes|cream of tartar|curry powder|dried (?:basil|thyme|oregano|parsley|dill|rosemary)|seasoning|yeast|bouillon'],
    ['tub', 'yogurt|yoghurt|ice cream|sorbet|gelato|sour cream|cream cheese|cottage cheese|ricotta|hummus|tofu|guacamole|dip|frosting|protein powder|whipped cream|whipped topping|frozen yogurt'],
    ['tub', 'berry|berries|strawberry|strawberries|blueberry|blueberries|raspberry|raspberries|blackberry|blackberries|cranberry|cranberries|cherry|cherries|grape', 'veg'],
    ['leftover', 'leftover|left over|cooked|homemade'],

    // bags, boxes, frozen and fresh packets
    ['bag', 'rice|flour|sugar|coffee|coffee bean|coffee ground|lentil|oat|oatmeal|quinoa|couscous|salt|chip|pretzel|nut|almond|cashew|walnut|pecan|peanut|pistachio|raisin|noodle|egg noodle|rice noodle|shredded cheese|shredded [a-z]+ cheese|chocolate chip|marshmallow|crouton|granola|trail mix|bagel|bun|roll|muffin|croissant|jelly bean|dried [a-z]+|(?:chia|flax|sesame|sunflower|pumpkin) seed|topper|bread flour|corn ?meal|corn ?starch|brown sugar|powdered sugar|cocoa powder|bread ?crumb|dog food|cat food|pet food'],
    ['box', 'cereal|cracker|graham cracker|pasta|spaghetti|penne|macaroni|fettuccine|linguine|rigatoni|lasagn[ae]|lasagn[ae] sheet|mac(?:aroni)? ?(?:and|&|n) ?cheese|cookie|biscuit|bar|granola bar|tea|tea bag|baking soda|pancake mix|cake mix|mix|waffle|pizza|fish stick|fish finger|corn ?flake|popcorn|pop ?corn|trash bag|garbage bag|sandwich bag|freezer bag|storage bag|zip(?: |-)?lock bag|foil|plastic wrap|cling film|wax paper|parchment(?: paper)?|straw|napkin|band(?: |-)?aid|bandage|bar soap|soap bar|chocolate|chocolate egg|juice box|match|matches|crayon|marker|pencil|envelope|stamp|candy|snack|diaper|filter|pipe cleaner|nail|screw|bolt|dryer sheet|cotton (?:ball|swab)|q-tip|pie crust|puff pastry|mints|breath mint|cake|pie|donut|doughnut|pastry'],
    ['pouch', 'chicken|beef|pork|turkey|meat|meatball|burger|hamburger|patty|patties|sausage|bacon|ham|fish|salmon|shrimp|prawn|mince|steak|lamb|deli meat|pepperoni|salami|hot ?dog|ground (?:beef|turkey|pork|chicken|meat|lamb)|dumpling|potsticker|egg roll|spring roll|nugget|fries|tortilla|pita|naan|wrap|edamame|string cheese|cheese stick'],
    ['pouch', 'pea|snap pea', 'veg'],

    // paper, cleaning and bathroom
    ['roll', 'toilet paper|toilet roll|toilet tissue|bath tissue|tp', 'own'],
    ['towel', 'paper towel(?: towel)?|kitchen roll', 'own'],
    ['tissue', 'tissue|kleenex|facial tissue', 'own'],
    ['jug', 'laundry detergent|detergent|laundry soap|laundry|fabric softener|softener|bleach|antifreeze|washer fluid|windshield washer fluid', 'own-bottle'],
    ['pump', 'soap|dish soap|hand soap|dish ?washing liquid|dish liquid|sanitizer|lotion', 'own-bottle'],
    ['spray', 'spray|cleaner|windex|disinfectant|air freshener|bug spray|repellent|stain remover|oven cleaner|glass cleaner|shaving cream', 'own-bottle'],
    ['sponge', 'sponge|scrubber|scouring pad|steel wool', 'own'],
    ['tub', 'wipe|dishwasher pod|dishwasher tablet|laundry pod|detergent pod'],
    ['tube', 'toothpaste|ointment|sunscreen|glue stick|caulk|hand cream|diaper cream|face cream', 'own'],
    ['brush', 'brush|brushes|toothbrush|toothbrushes|paint ?brush|paint ?brushes|paint roller|lint roller|broom|mop|duster', 'own'],
    ['medicine', 'medicine|medication|pill|tablet|capsule|vitamin|ibuprofen|acetaminophen|tylenol|advil|aspirin|antihistamine|allergy|cough syrup|cough drop|lozenge|antacid|melatonin|supplement|painkiller|pain relief|pain reliever', 'own'],
    ['firstaid', 'first(?: |-)?aid(?: kit)?', 'own'],

    // tools and hardware
    ['battery9v', '9 ?v(?: batter(?:y|ies))?|9 ?volts?(?: batter(?:y|ies))?|nine volts?(?: batter(?:y|ies))?', 'own'],
    ['coin', 'coin cells?|coin batter(?:y|ies)|button cells?|button batter(?:y|ies)|lr ?44|ag ?13|76a|357|cr ?\\d{4}|lr ?1130|hg ?10|sr ?44|lr ?1154', 'own'],
    ['battery', 'battery|batteries|aa|aaa|18650|d alkaline|c alkaline|d cell|c cell', 'own'],
    ['bulb', 'bulb|light ?bulb', 'own'],
    ['tape', 'tape|duct tape|masking tape|packing tape', 'own'],
    ['hammer', 'hammer|mallet', 'own'],
    ['wrench', 'wrench|wrenches|spanner|pliers|screwdriver|tape measure|measuring tape|drill|drill bit|socket set|allen key|hex key|saw|clamp', 'own'],
    ['toolbox', 'tool ?box|tool ?boxes|tool ?kit|tool set', 'own'],
    ['flashlight', 'flash ?light|torch|torches|head ?lamp|lantern', 'own'],
    ['scissors', 'scissors|shears', 'own'],

    // garden
    ['trowel', 'trowel|shovel|spade|rake|hoe|pruner|garden fork|weeder|cultivator', 'own'],
    ['plantpot', 'plant ?pot|flower ?pot|planter|plant|succulent', 'own'],
    ['seeds', 'seed|seed packet|(?:flower|tulip|daffodil) bulb', 'own'],
    ['sack', 'soil|potting (?:soil|mix)|compost|mulch|fertili[sz]er|bird ?seed|bird feed|chicken feed|grass seed|gravel|sand|pellet|(?:cat )?litter|rock salt|ice melt', 'own'],

    // craft
    ['yarn', 'yarn|wool|thread|embroidery floss|twine|string|rope', 'own'],
    ['paint', 'paint|primer|varnish|wood stain', 'own'],

    // attic, closet, seasonal
    ['decor', 'ornament|bauble|decoration|decor|wreath|wreaths|garland|tinsel|christmas light|string light|fairy light|holiday light|easter egg|candle|christmas|halloween|easter|holiday|thanksgiving|valentine', 'own'],
    ['bedding', 'bedding|blanket|duvet|comforter|quilt|sheet|sheet set|pillow|pillow ?case|linen|towel|bath towel|beach towel|sleeping bag|curtain|clothes|clothing|sweater|coat|cloth|rag', 'own'],
    ['bin', 'bin|storage (?:box|boxes|bin|container|tub)|tote|crate|suitcase|luggage|basket|hamper|shoe ?box|(?:clothes|decorations?|christmas|halloween|winter|summer|seasonal|holiday) (?:box|boxes|bin|tub|tote)', 'own'],

    // kitchen tools
    ['pan', 'pan|pot|skillet|wok|sauce ?pan|stock ?pot|casserole|baking sheet|baking tray|sheet pan|tray|dutch oven|griddle|colander|bowl|mixing bowl', 'own'],
    ['whisk', 'whisk|spatula|tongs|ladle|spoon|fork|knife|knives|peeler|grater|rolling pin|utensil|can opener|opener|measuring (?:cup|spoon)', 'own'],
    ['appliance', 'blender|toaster|kettle|mixer|microwave|air fryer|rice cooker|slow cooker|instant pot|pressure cooker|coffee maker|food processor|vacuum(?: cleaner)?|iron|fan|heater|humidifier|charger|waffle maker|waffle iron|popcorn maker|bread maker|ice cream maker|printer', 'own']
  ];

  // Units that name the container.
  var CONTAINERS = {
    bottle: 'bottle', bottles: 'bottle', can: 'can', cans: 'can', tin: 'can', tins: 'can', jar: 'jar', jars: 'jar',
    box: 'box', boxes: 'box', bag: 'bag', bags: 'bag', sack: 'sack', sacks: 'sack', carton: 'carton', cartons: 'carton',
    tub: 'tub', tubs: 'tub', container: 'tub', containers: 'tub', pouch: 'pouch', pouches: 'pouch', packet: 'pouch', packets: 'pouch',
    gallon: 'jug', gallons: 'jug', gal: 'jug', jug: 'jug', jugs: 'jug', roll: 'roll', rolls: 'roll', spray: 'spray',
    loaf: 'bread', loaves: 'bread', egg: 'eggs', eggs: 'eggs', dozen: 'eggs', tube: 'tube', tubes: 'tube',
    skein: 'yarn', skeins: 'yarn', bin: 'bin', bins: 'bin', tote: 'bin', totes: 'bin'
  };
  // Units that only hint at one: used when the name says nothing, and never counted as sure.
  var HINTS = {
    pack: 'box', packs: 'box', 'package': 'box', packages: 'box', 'case': 'box', bar: 'box', bars: 'box', stick: 'box', sticks: 'box',
    lb: 'bag', lbs: 'bag', oz: 'bag', g: 'bag', kg: 'bag', pound: 'bag', pounds: 'bag',
    ml: 'bottle', l: 'bottle', liter: 'bottle', liters: 'bottle', litre: 'bottle', litres: 'bottle', quart: 'bottle', quarts: 'bottle', pint: 'bottle', pints: 'bottle',
    cup: 'tub', cups: 'tub', pot: 'tub', pots: 'tub', bunch: 'lettuce', bunches: 'lettuce', head: 'lettuce', heads: 'lettuce'
  };
  // The category, when the name says nothing.
  var CATEGORIES = [
    ['leftover', /leftover/], ['can', /\b(cans?|tins?|canned)\b/], ['pouch', /meat|fish|seafood|frozen|freezer/], ['tub', /dairy/],
    ['round', /produce|fruit|vegetable|\bveg\b/], ['bread', /bakery|bread/], ['bottle', /drink|beverage/], ['jar', /spice|condiment|sauce/],
    ['bag', /grain|pasta|snack|cereal|baking|dry goods/], ['spray', /clean/], ['jug', /laundry/], ['medicine', /medic|health|pharm/],
    ['plantpot', /garden|plant/], ['paint', /paint|\bart\b/], ['yarn', /sewing|knit/], ['decor', /season|holiday|decor/], ['bedding', /\bbed|linen|cloth/],
    ['wrench', /tool|hardware/], ['roll', /paper/], ['tube', /toiletr|bath|personal/], ['bin', /storage/]
  ];

  // Colour words in a name win; then what the thing usually looks like. No pure white: it would look empty.
  var COLORS = [
    ['#ff6f61', 'red'], ['#6f86c9', 'blue|navy'], ['#8cc084', 'green'], ['#ffe066', 'yellow'], ['#ffa24c', 'orange'], ['#f5b6cf', 'pink'],
    ['#9d86d6', 'purple|violet'], ['#6b5a7a', 'black'], ['#f1e4c8', 'white'], ['#b0805a', 'brown'], ['#9aa3b2', 'gr[ae]y|silver'], ['#f0c04a', 'gold']
  ];
  var LOOKS = [
    ['#ffffff', 'toilet paper|toilet roll|bath tissue|paper towel|kitchen roll'],
    ['#ff6f61', 'ketchup|tomato|tomatoes|strawberry|strawberries|salsa|marinara|cherry|cherries|raspberry|raspberries'],
    ['#ff8a80', 'apple|cracker'], ['#ffa24c', 'carrot|mango|pumpkin|sweet potato|juice|battery|batteries|soup|peach|peaches|apricot|clementine|tangerine|mandarin'],
    ['#ffe066', 'banana|lemon|mustard|pineapple|egg'], ['#ffd166', 'butter|cheese|cheddar|corn|sponge'],
    ['#9fd08a', 'lettuce|spinach|kale|pea|pickle|cucumber|lime|avocado|pesto|basil|herb|broccoli|pear|zucchini|watermelon'],
    ['#8a5a3b', 'soy sauce|coffee|chocolate|cocoa|vanilla|cinnamon|gravy|balsamic|soil|compost|mulch'],
    ['#b85c8a', 'jam|jelly|grape|plum|wine|eggplant|beet'], ['#9d86d6', 'berry|berries|blueberry|blueberries'],
    ['#8fc1e3', 'milk|water|glass cleaner|cereal|waffle'], ['#f5b6cf', 'yogurt|yoghurt'], ['#f0a830', 'honey|syrup'],
    ['#c3c24e', 'oil'], ['#e9d9a6', 'vinegar'], ['#e3cd8f', 'rice|oat|pasta|noodle'], ['#d9b272', 'flour|potato|bread flour'],
    ['#a9cbec', 'sugar|salt'], ['#e0a864', 'bread|bun|bagel|tortilla'], ['#e8b86a', 'onion|ginger'], ['#efe0c8', 'garlic|mushroom|tofu'],
    ['#c68a4e', 'peanut butter|almond butter|peanut'], ['#c99a75', 'ice cream'], ['#ffc9a8', 'chicken|turkey'], ['#e57f73', 'beef|pork|meat|sausage|ham|bacon|salmon|shrimp'],
    ['#8cc084', 'dish soap|fertili[sz]er'], ['#6f86c9', 'laundry|detergent'], ['#ffe08a', 'bulb'], ['#c9a678', 'tape|twine|rope'], ['#4f9a68', 'first aid']
  ];
  var PALETTE = ['#ff8a80', '#ffa24c', '#ffd166', '#8cc084', '#8fc1e3', '#6f86c9', '#9d86d6', '#f5b6cf', '#ffc9a8', '#c99a75', '#b85c8a', '#9aa3b2', '#7fcdbb'];

  // Longest word first, so "bar soap" is not cut short at "bar".
  function longestFirst(words) {
    var out = [], depth = 0, from = 0, i, c;
    for (i = 0; i <= words.length; i++) {
      c = words.charAt(i);
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (i === words.length || (c === '|' && !depth)) { out.push(words.slice(from, i)); from = i + 1; }
    }
    return out.sort(function (a, b) { return b.length - a.length; }).join('|');
  }
  function compile(words) { return new RegExp('(^|[^a-z0-9])(' + longestFirst(words) + ')(es|s)?(?![a-z])', 'g'); }
  function prepare(rows) { return rows.map(function (r) { return { to: r[0], re: compile(r[1]), flag: r[2] || '' }; }); }
  var nameRules = prepare(NAMES), colorRules = prepare(COLORS), lookRules = prepare(LOOKS);

  // The rule whose match ends last; the longest of those; the first of those.
  function best(rules, text) {
    var found = null, i, m, from, end;
    for (i = 0; i < rules.length; i++) {
      rules[i].re.lastIndex = 0;
      while ((m = rules[i].re.exec(text))) {
        from = m.index + m[1].length; end = m.index + m[0].length;
        if (!found || end > found.end || (end === found.end && from < found.from)) found = { rule: rules[i], from: from, end: end };
        rules[i].re.lastIndex = from + 1;
      }
    }
    return found && found.rule;
  }

  function clean(s) { return String(s || '').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim(); }
  // "Beans, black (15 oz)" is beans: the first part that names something decides.
  function parts(name) {
    return clean(name).split(/[,;:()\[\]]| - | – | with | for | in /).map(function (p) { return p.trim(); }).filter(Boolean);
  }
  function byName(rules, name) {
    var list = parts(name), i, hit;
    for (i = 0; i < list.length; i++) { hit = best(rules, list[i]); if (hit) return hit; }
    return null;
  }

  // "bottle (24 oz, half left)" and "oz jar" are a bottle and a jar.
  function unitWord(unit) {
    var words = clean(unit).replace(/\(.*$/, '').replace(/[^a-z ]/g, ' ').split(' ').filter(Boolean), i;
    for (i = words.length - 1; i >= 0; i--) if (CONTAINERS.hasOwnProperty(words[i])) return words[i];
    return words.length ? words[words.length - 1] : '';
  }

  function colorOf(name) {
    var hit = byName(colorRules, name) || byName(lookRules, name);
    if (hit) return hit.to;
    var key = parts(name)[0] || '', h = 0, i;
    for (i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 100003;
    return PALETTE[h % PALETTE.length];
  }

  function shapeOf(item) {
    var name = item.name, everything = clean(name) + ' ' + clean(item.size_label);
    var rule = byName(nameRules, name), u = unitWord(item.unit);
    var box = CONTAINERS.hasOwnProperty(u) ? CONTAINERS[u] : null;
    var frozen = /\b(frozen|freezer)\b/.test(clean(name) + ' ' + clean(item.category));
    var category = clean(item.category), i, shape;

    // cooked or left over is a dish, whatever it was made of
    if (/(^|[^a-z])(leftovers?|left over|cooked)(?![a-z])/.test(clean(name))) return { shape: 'leftover', sure: true };
    if (rule) {
      shape = rule.to;
      if (!rule.flag || rule.flag === 'veg' || (rule.flag === 'own-bottle' && box !== 'bottle')) {
        // a bag of meat or dumplings is drawn as a pouch, not as a paper bag
        if (box && !(shape === 'pouch' && box === 'bag')) shape = box;
      }
      if (rule.flag === 'fresh') {
        if (/^(can|jar|bottle|carton|tub|jug|tube)$/.test(box)) shape = box;
        else if (/\b(canned|tinned|diced|crushed|peeled)\b/.test(everything)) shape = 'can';
      }
      if (box === 'bin') shape = 'bin';
      // counted by the piece or the ear, it is fresh corn, not a tin
      if (shape === 'can' && /^(piece|pieces|ear|ears|cob|cobs)$/.test(u)) shape = 'round';
      if (frozen && (rule.flag === 'fresh' || rule.flag === 'veg') && shape !== 'box') shape = 'pouch';
      if (shape === 'roll' && !/^rolls?$/.test(u) && (/^(pack|packs|package|packages|case)$/.test(u) ||
        /\bpacks?\b|\d+[ -]*(pk|ct)\b|\brolls\b/.test(everything.replace(/toilet rolls?/, '')))) shape = 'rollpack';
      if (shape === 'carton' && !box && /\bgal(lon)?s?\b/.test(everything)) shape = 'jug';
      return { shape: shape, sure: true };
    }
    if (box) return { shape: box, sure: true };
    for (i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i][1].test(category)) return { shape: CATEGORIES[i][0], sure: false };
    if (HINTS.hasOwnProperty(u)) return { shape: HINTS[u], sure: false };
    return { shape: 'unknown', sure: false };
  }

  function guess(item) {
    item = item || {};
    var chosen = item.shape && sprites().has(item.shape) ? { shape: item.shape, sure: true } : shapeOf(item);
    return { shape: chosen.shape, color: colorOf(item.name), sure: chosen.sure };
  }

  // Every shape guess() can come to by itself, so a test can see that each one is drawn.
  function possible() {
    var seen = { unknown: true, rollpack: true, pouch: true, jug: true, leftover: true };
    NAMES.concat(CATEGORIES).forEach(function (r) { seen[r[0]] = true; });
    [CONTAINERS, HINTS].forEach(function (map) { Object.keys(map).forEach(function (k) { seen[map[k]] = true; }); });
    return Object.keys(seen);
  }

  var api = { guess: guess, colorOf: colorOf, possible: possible };
  root.WTCShape = api;
  if (inNode) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
