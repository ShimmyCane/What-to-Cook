/* Mockup: invented sample data. Nothing here comes from the family database.
 * q = how much there is, in containers unless "full" is set (then q of full). keep = how many to keep.
 * d = days to the date. Items are drawn in the order listed. */
(function (root) {
  'use strict';
  var PLACES = [
    { id: 'fridge', icon: '🧊', name: 'Fridge', type: 'fridge', shelves: ['Door', 'Top shelf', 'Middle shelf', 'Bottom shelf', 'Crisper drawer'] },
    { id: 'freezer', icon: '❄️', name: 'Freezer', type: 'freezer', shelves: ['Top drawer', 'Middle drawer', 'Bottom drawer'] },
    { id: 'pantry', icon: '🥫', name: 'Pantry', type: 'pantry', shelves: ['Snacks & breakfast', 'Grains & baking', 'Cans', 'Oils & spreads'] },
    { id: 'sink', icon: '🧽', name: 'Under the sink', type: 'cabinet', shelves: ['Shelf', 'Floor'] },
    { id: 'closet', icon: '🧻', name: 'Supply closet', type: 'closet', shelves: ['Top shelf', 'Middle shelf', 'Bottom shelf'] },
    { id: 'tools', icon: '🔧', name: 'Tool shelf', type: 'rack', shelves: ['Shelf', 'Floor'] }
  ];

  function item(id, n, s, c, st, sh, q, more) {
    return Object.assign({ id: id, n: n, s: s, c: c, st: st, sh: sh, q: q, kind: 'food', full: null, keep: null, d: null }, more);
  }
  var supply = { kind: 'supply' }, durable = { kind: 'durable' };
  function sup(more) { return Object.assign({}, supply, more); }

  var ITEMS = [
    item('oj', 'Orange juice', 'carton', '#ffa24c', 'fridge', 0, 0.4, { d: 6 }),
    item('ketchup', 'Ketchup', 'bottle', '#ff6f61', 'fridge', 0, 0.5),
    item('soy', 'Soy sauce', 'bottle', '#6b4431', 'fridge', 0, 0.25),
    item('jam', 'Jam', 'jar', '#b85c8a', 'fridge', 0, 0.35),
    item('pickles', 'Pickles', 'jar', '#9cc26b', 'fridge', 0, 0.9),
    item('milk', 'Milk', 'carton', '#8fc1e3', 'fridge', 1, 1.5, { keep: 2, d: 5 }),
    item('yogurt', 'Yogurt', 'tub', '#f5b6cf', 'fridge', 1, 4, { keep: 6, d: 9 }),
    item('eggs', 'Eggs', 'eggs', '#fff6e2', 'fridge', 2, 7, { keep: 12, d: 14 }),
    item('butter', 'Butter', 'butter', '#ffd166', 'fridge', 2, 0.5),
    item('cheese', 'Cheese', 'cheese', '#ffd166', 'fridge', 2, 1, { d: 12 }),
    item('tofu', 'Tofu', 'tub', '#fff0c9', 'fridge', 2, 0, { keep: 1 }),
    item('soup', 'Leftover soup', 'leftover', '#ffa24c', 'fridge', 3, 0.5, { d: 1 }),
    item('crice', 'Cooked rice', 'leftover', '#e3cd8f', 'fridge', 3, 0.8, { d: 2 }),
    item('apples', 'Apples', 'apple', '#ff8a80', 'fridge', 4, 5, { keep: 8 }),
    item('carrots', 'Carrots', 'carrot', '#ffa24c', 'fridge', 4, 4),
    item('lemons', 'Lemons', 'lemon', '#ffe066', 'fridge', 4, 1, { keep: 4 }),
    item('lettuce', 'Lettuce', 'lettuce', '#9fd08a', 'fridge', 4, 1, { d: 2 }),

    item('dumpl', 'Dumplings', 'pouch', '#ff8a80', 'freezer', 0, 1.5, { keep: 2 }),
    item('peas', 'Peas', 'pouch', '#8cc084', 'freezer', 0, 0.3),
    item('corn', 'Corn', 'pouch', '#ffd166', 'freezer', 0, 1),
    item('berries', 'Berries', 'pouch', '#9d86d6', 'freezer', 1, 0.5),
    item('chicken', 'Chicken', 'pouch', '#ffc9a8', 'freezer', 1, 2),
    item('icecream', 'Ice cream', 'tub', '#c99a75', 'freezer', 1, 0.45),
    item('bread', 'Bread', 'bread', '#e0a864', 'freezer', 2, 0.7),
    item('waffles', 'Waffles', 'box', '#8fc1e3', 'freezer', 2, 0.25),

    item('cereal', 'Cereal', 'box', '#8fc1e3', 'pantry', 0, 0.4),
    item('crackers', 'Crackers', 'box', '#ff8a80', 'pantry', 0, 0.9),
    item('pasta', 'Pasta', 'box', '#6f86c9', 'pantry', 0, 3, { keep: 3 }),
    item('rice', 'Rice', 'bag', '#e3cd8f', 'pantry', 1, 3.5, { full: 5, unit: 'lb' }),
    item('flour', 'Flour', 'bag', '#d9b272', 'pantry', 1, 0.3),
    item('sugar', 'Sugar', 'bag', '#a9cbec', 'pantry', 1, 0.85),
    item('coffee', 'Coffee', 'bag', '#8a5a3b', 'pantry', 1, 0.2, { keep: 1 }),
    item('tomato', 'Tomatoes', 'can', '#ff8a80', 'pantry', 2, 4, { keep: 6 }),
    item('beans', 'Black beans', 'can', '#6b5a7a', 'pantry', 2, 2, { keep: 4 }),
    item('tuna', 'Tuna', 'can', '#8fc1e3', 'pantry', 2, 5),
    item('coco', 'Coconut milk', 'can', '#bfeee0', 'pantry', 2, 0, { keep: 2 }),
    item('oil', 'Olive oil', 'bottle', '#c3c24e', 'pantry', 3, 0.65),
    item('vinegar', 'Vinegar', 'bottle', '#e9d9a6', 'pantry', 3, 0.9),
    item('honey', 'Honey', 'jar', '#f0a830', 'pantry', 3, 0.5),
    item('pb', 'Peanut butter', 'jar', '#c68a4e', 'pantry', 3, 0.15),

    item('dish', 'Dish soap', 'pump', '#8cc084', 'sink', 0, 0.25, sup()),
    item('spray', 'Glass cleaner', 'spray', '#8fc1e3', 'sink', 0, 0.7, sup()),
    item('sponge', 'Sponges', 'sponge', '#ffd166', 'sink', 0, 2, sup({ keep: 6 })),
    item('laundry', 'Laundry soap', 'jug', '#6f86c9', 'sink', 1, 0.7, sup()),
    item('bags', 'Trash bags', 'box', '#9aa3b2', 'sink', 1, 0.4, sup()),

    item('tp', 'Toilet paper', 'roll', '#ffffff', 'closet', 0, 5, sup({ keep: 12 })),
    item('towels', 'Paper towels', 'towel', '#ffffff', 'closet', 0, 2, sup({ keep: 6 })),
    item('tissues', 'Tissues', 'tissue', '#bfeee0', 'closet', 1, 3, sup({ keep: 4 })),
    item('aa', 'AA batteries', 'battery', '#ffa24c', 'closet', 1, 6, sup({ keep: 8 })),
    item('bulbs', 'Light bulbs', 'bulb', '#ffe08a', 'closet', 1, 1, sup({ keep: 4 })),
    item('aid', 'First aid kit', 'firstaid', '#4f9a68', 'closet', 2, 1, durable),
    item('torch', 'Flashlight', 'flashlight', '#ff8a80', 'closet', 2, 2, durable),

    item('hammer', 'Hammer', 'hammer', '#c98f5a', 'tools', 0, 1, durable),
    item('tape', 'Tape', 'tape', '#c9a678', 'tools', 0, 2, sup()),
    item('glue', 'Wood glue', 'spray', '#ffd166', 'tools', 0, 0.6, sup()),
    item('toolbox', 'Toolbox', 'toolbox', '#ff8a80', 'tools', 1, 1, durable)
  ];

  root.MOCK = { places: PLACES, items: ITEMS };
})(window);
