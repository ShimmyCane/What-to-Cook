// Run: node --test
// The names here are made up: everyday words, nothing from anyone's pantry.
const test = require('node:test');
const assert = require('node:assert');
const G = require('../js/shape.js');
const P = require('../js/sprites.js');

function lands(rows) {
  for (const [name, unit, shape, more] of rows) {
    const got = G.guess(Object.assign({ name, unit }, more));
    assert.equal(got.shape, shape, `${name} [${unit}]`);
    assert.ok(P.has(got.shape), shape);
  }
}

test('the kitchen: the last thing named decides, and a container unit decides the container', () => {
  lands([
    ['Oat milk, 1 L', '', 'carton'], ['Milk', 'gallon', 'jug'], ['Milk, 1 gallon', '', 'jug'], ['Milk', 'bottle', 'bottle'],
    ['Coconut milk', '', 'can'], ['Apple juice', '', 'carton'], ['Apple juice', 'bottle', 'bottle'], ['Apple sauce', '', 'jar'],
    ['Bread, sliced (variety to confirm)', '', 'bread'], ['Banana bread', 'loaf', 'bread'], ['Bread flour', 'lb', 'bag'],
    ['Eggs', 'egg', 'eggs'], ['Eggs', 'box', 'eggs'], ['Egg noodles', '', 'bag'], ['Egg rolls', 'box', 'box'], ['Chocolate eggs', '', 'box'],
    ['Apples', 'bag', 'apple'], ['Bananas', 'bunch', 'banana'], ['Red onions', '', 'round'], ['Green peppers', '', 'round'], ['Black pepper', '', 'jar'],
    ['Peanut butter', '', 'jar'], ['Butter', 'stick', 'butter'], ['Cheese crackers', '', 'box'], ['Cream cheese', '', 'tub'], ['Ice cream', '', 'tub'],
    ['Coffee beans', '', 'bag'], ['Coffee', 'can', 'can'], ['Green beans', '', 'can'], ['Beans, black, 15 oz', '', 'can'], ['Soup, tomato', '', 'can'],
    ['Tomatoes', '', 'round'], ['Tomatoes', 'can', 'can'], ['Diced tomatoes', '', 'can'], ['Tomatoes, crushed', '', 'can'], ['Tomato paste', 'tube', 'tube'],
    ['Olive oil', 'oz bottle', 'bottle'], ['Soy sauce', 'bottle (24 oz, half left)', 'bottle'], ['Pasta sauce', '', 'jar'], ['Rice vinegar', '', 'bottle'],
    ['Rice', 'lb', 'bag'], ['Cereal', 'box', 'box'], ['Cereal', 'bag', 'bag'], ['Frozen peas', 'bag', 'pouch'], ['Sweet corn, frozen', '', 'pouch'],
    ['Strawberries', '', 'tub'], ['Strawberries', 'bag', 'bag'], ['Frozen berries', 'bag', 'pouch'], ['Frozen pizza', '', 'box'],
    ['Chicken', 'lb', 'pouch'], ['Dumplings', 'bag', 'pouch'], ['Chicken broth', '', 'carton'], ['Chicken soup', '', 'can'], ['Chicken feed', 'bag', 'sack'],
    ['Leftover soup', '', 'leftover'], ['Cooked rice', '', 'leftover'], ['Spinach', '', 'lettuce'], ['Carrot cake', '', 'box'], ['Apple pie', '', 'box'], ['Pancake mix', '', 'box'], ['Vitamins', 'bottle', 'medicine'], ['Cough syrup', '', 'medicine']
  ]);
});

test('paper, cleaning and bathroom', () => {
  lands([
    ['Toilet paper', '', 'roll'], ['Toilet paper', 'roll', 'roll'], ['Toilet paper', 'pack', 'rollpack'], ['Toilet paper, 12 rolls', '', 'rollpack'],
    ['Toilet paper', '', 'rollpack', { size_label: '6-pack' }], ['Paper towels', 'roll', 'towel'], ['Bath towels', '', 'bedding'], ['Tissues', 'box', 'tissue'],
    ['Dish soap', 'bottle', 'pump'], ['Bar soap', '', 'box'], ['Glass cleaner', 'bottle', 'spray'], ['Vacuum cleaner', '', 'appliance'],
    ['Laundry detergent', '', 'jug'], ['Laundry basket', '', 'bin'], ['Sponges', 'pack', 'sponge'], ['Trash bags', '', 'box'],
    ['Disinfecting wipes', '', 'tub'], ['Toothpaste', '', 'tube'], ['Toothbrushes', '', 'brush'], ['First aid kit', '', 'firstaid']
  ]);
});

test('batteries: cylinders, the 9 V block and button cells', () => {
  lands([
    ['Batteries, D size', '', 'battery'], ['AA rechargeable', '', 'battery'], ['AAA rechargeable', '', 'battery'], ['Alkaline D batteries', '', 'battery'],
    ['18650 rechargeable', '', 'battery'], ['9 V, new', '', 'battery9v'], ['Nine volt battery', '', 'battery9v'],
    ['Button cell, LR44', '', 'coin'], ['CR2032', '', 'coin'], ['LR1130 / HG10', '', 'coin'], ['Coin battery', 'pack', 'coin']
  ]);
});

test('attic, tools, garden and craft', () => {
  lands([
    ['Halloween decorations', '', 'decor'], ['Christmas ornaments', 'box', 'decor'], ['Winter clothes box', 'box', 'bin'], ['Camping gear', 'bin', 'bin'],
    ['Old blankets', '', 'bedding'], ['Sheet set', '', 'bedding'], ['Baking sheet', '', 'pan'], ['Storage bin', '', 'bin'],
    ['AA batteries', 'pack', 'battery'], ['Light bulbs', '', 'bulb'], ['Tulip bulbs', '', 'seeds'], ['Duct tape', 'roll', 'tape'], ['Tape measure', '', 'wrench'],
    ['Hammer', '', 'hammer'], ['Screwdriver', '', 'wrench'], ['Screws', 'box', 'box'], ['Toolbox', '', 'toolbox'], ['Flashlight', '', 'flashlight'], ['Scissors', '', 'scissors'],
    ['Potting soil', 'bag', 'sack'], ['Bird seed', '', 'sack'], ['Tomato seeds', 'packet', 'seeds'], ['Sunflower seeds', '', 'bag'], ['Plant pots', '', 'plantpot'],
    ['Cooking pot', '', 'pan'], ['Trowel', '', 'trowel'], ['Yarn, blue', 'skein', 'yarn'], ['Steel wool', '', 'sponge'], ['String cheese', '', 'pouch'],
    ['Acrylic paint', '', 'paint'], ['Spray paint', 'can', 'can'], ['Paint brushes', '', 'brush'], ['Whisk', '', 'whisk'], ['Rice cooker', '', 'appliance']
  ]);
});

test('sure only when the name or the unit says what it is', () => {
  const sure = (item) => G.guess(item).sure;
  assert.equal(sure({ name: 'Oats' }), true);
  assert.equal(sure({ name: 'Zorble', unit: 'jar' }), true);
  for (const item of [{ name: 'Zorble' }, { name: 'Zorble', unit: 'lb' }, { name: 'Zorble', category: 'Dairy' }, { name: 'Zorble', kind: 'tool' }, {}]) {
    assert.equal(sure(item), false, JSON.stringify(item));
  }
  assert.equal(G.guess({ name: 'Zorble' }).shape, 'unknown');
  assert.equal(G.guess({ name: 'Zorble', unit: 'lb' }).shape, 'bag');
  assert.equal(G.guess({ name: 'Zorble', category: 'Dairy' }).shape, 'tub');
  assert.equal(G.guess({ name: 'Zorble', category: 'Tins and jars', unit: 'oz' }).shape, 'can');
});

test('a shape set on the line wins, unless this version cannot draw it', () => {
  assert.deepEqual(G.guess({ name: 'Zorble', shape: 'yarn' }).shape, 'yarn');
  assert.equal(G.guess({ name: 'Zorble', shape: 'yarn' }).sure, true);
  assert.equal(G.guess({ name: 'Jam', shape: 'not-drawn-yet' }).shape, 'jar');
});

test('the colour stays with the name, whatever else changes', () => {
  const colour = (name, more) => G.guess(Object.assign({ name }, more)).color;
  assert.equal(colour('Zorble'), colour('  zorble ', { unit: 'jar', kind: 'wet', shape: 'bin' }));
  assert.equal(colour('Zorble, 12 oz'), colour('Zorble'));
  assert.equal(colour('Blue paint'), '#6f86c9');
  assert.equal(colour('Yarn, red'), '#ff6f61');
  for (const name of ['Zorble', 'Milk', 'White vinegar', 'Flour', '']) {
    assert.match(colour(name), /^#[0-9a-f]{6}$/, name);
    assert.notEqual(colour(name), '#ffffff', name);       // white would look empty
  }
});

test('every shape guess() can return is drawn', () => {
  for (const shape of G.possible()) assert.ok(P.has(shape), shape);
});

test('missing or odd input does not throw', () => {
  for (const item of [undefined, {}, { name: null, unit: null }, { name: '(((', unit: '()' }, { name: '12', unit: 'constructor' }, { name: 'toString', category: '__proto__' }]) {
    assert.ok(P.has(G.guess(item).shape), JSON.stringify(item));
  }
});

test('words that once drew the wrong thing', () => {
  [['Paper towel towel refill', '', 'towel'], ['Chicken marinade', 'bottle', 'bottle'], ['Garlic marinade', 'oz', 'bottle'],
    ['Salad topper', 'oz', 'bag'], ['Corn', 'piece', 'round'], ['Corn', 'can', 'can'], ['Pineapple', 'whole', 'round']].forEach(([name, unit, shape]) => {
    assert.equal(require('../js/shape.js').guess({ name, unit }).shape, shape, name + ' [' + unit + ']');
  });
});
