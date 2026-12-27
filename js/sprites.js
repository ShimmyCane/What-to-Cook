/* What to Make — the little things on the shelves, drawn as SVG at their own size.
 * Pure: strings in, strings out. No page, storage or network, so the tests run in Node (tests/sprites.test.js).
 *
 * sprite(shape, { color, level, ghost, scale, count })  returns an <svg class="sh-spr"> string
 *   level  0..1 is how full. Left out = full. null = not known (pale and hatched).
 *   ghost  true = only the dashed outline: one we like to keep and do not have.
 *   count  eggs only: how many of the 12.
 * A shape that is not known draws as the plain box, 'unknown'.
 * The markup helpers at the bottom build what shelves.css styles.
 * All art is original. To draw a new one: .claude/skills/draw-new-things/SKILL.md */
(function (root) {
  'use strict';
  var INK = '#2f2d3d', PAPER = '#fdf4e3', GLASS = '#eef7f8', METAL = '#b9c0ca', CARD = '#e8cfa4';
  var uid = 0;

  // ---- the pens ----
  function nextId() { uid += 1; return 'shc' + uid; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function line(d, fill, extra) {
    return '<path d="' + d + '" fill="' + (fill || 'none') + '" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"' + (extra || '') + '/>';
  }
  function stroke(d, color, width) {
    return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-linejoin="round" stroke-linecap="round"/>';
  }
  function rect(x, y, w, h, fill, r) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r || 0) + '" fill="' + fill + '" stroke="' + INK + '" stroke-width="2.5"/>';
  }
  function oval(cx, cy, rx, ry, fill) {
    return '<ellipse cx="' + r2(cx) + '" cy="' + r2(cy) + '" rx="' + r2(rx) + '" ry="' + r2(ry) + '" fill="' + fill + '" stroke="' + INK + '" stroke-width="2.5"/>';
  }
  function shine(x, y, h) {
    return '<path d="M' + x + ' ' + y + 'v' + h + '" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".75" fill="none"/>';
  }
  function dashed(d) {
    return '<path d="' + d + '" fill="#fff" fill-opacity=".35" stroke="' + INK + '" stroke-opacity=".45" stroke-width="2" stroke-dasharray="4 4" stroke-linejoin="round"/>';
  }
  function clip(id, inside) { return '<clipPath id="' + id + '">' + inside + '</clipPath>'; }

  // An outline filled from the bottom (or from the left) up to the level.
  function filled(d, color, level, top, bottom, empty, across) {
    var id = nextId(), body = '';
    if (level > 0) {
      body = across
        ? '<rect x="' + top + '" y="0" width="' + r2((bottom - top) * level) + '" height="200" fill="' + color + '" clip-path="url(#' + id + ')"/>'
        : '<rect x="0" y="' + r2(bottom - (bottom - top) * level) + '" width="200" height="' + r2((bottom - top) * level + 6) + '" fill="' + color + '" clip-path="url(#' + id + ')"/>';
    }
    return clip(id, '<path d="' + d + '"/>') + '<path d="' + d + '" fill="' + empty + '"/>' + body + line(d);
  }

  // A roll gets thinner as it is used, down to the card tube.
  function rolled(cx, max, core, ry, bottom, level, marks, outline) {
    var hw = core + (max - core) * level, cap = 2.5 + (ry - 2.5) * level;
    var d = 'M' + r2(cx - hw) + ' 9V' + bottom + 'C' + r2(cx - hw) + ' ' + r2(bottom + cap * 1.45) + ' ' + r2(cx + hw) + ' ' + r2(bottom + cap * 1.45) +
      ' ' + r2(cx + hw) + ' ' + bottom + 'V9Z';
    var paper = level > 0 ? '#fff' : '#c9a678';
    return (level < 1 ? dashed(outline) : '') + line(d, paper) + oval(cx, 9, hw, cap, paper) +
      oval(cx, 9, level > 0 ? core : core * 0.6, level > 0 ? 2 : 1, level > 0 ? '#c9a678' : '#8a6a45') +
      (level > 0.5 ? stroke(marks, '#c3cfe0', 2.5) : '');
  }

  function pale(c) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c), h, out = '#', i, v;
    if (!m) return c;
    h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    for (i = 0; i < 6; i += 2) {
      v = parseInt(h.substr(i, 2), 16);
      v = Math.round(v + (255 - v) * 0.6);
      out += (v < 16 ? '0' : '') + v.toString(16);
    }
    return out;
  }
  function isWhite(c) { return /^(#fff|#ffffff|white)$/i.test(c); }

  var ROLL_SIL = 'M4 9C4 2 30 2 30 9V28C30 36 4 36 4 28Z';
  var TOWEL_SIL = 'M4 9C4 2 28 2 28 9V54C28 62 4 62 4 54Z';

  // shape: [width, height, draw(color, level, count), outline for ghost and empty, how a part shows]
  // The last entry: 'own' = draw() shows the level itself; 'across' = used up from the right;
  // left out = used up from the top (draw() then only ever draws the whole thing).
  var SHAPES = {
    // ---- kitchen ----
    bottle: [40, 76, function (c, l) {
      var d = 'M15 10H25V20C25 25 34 28 34 37V68Q34 73 29 73H11Q6 73 6 68V37C6 28 15 25 15 20Z';
      return filled(d, c, l, 14, 73, GLASS) + rect(14, 3, 12, 7, INK, 2) + shine(12, 42, 22);
    }, 'M15 4H25V20C25 25 34 28 34 37V68Q34 73 29 73H11Q6 73 6 68V37C6 28 15 25 15 20Z', 'own'],
    carton: [42, 74, function (c, l) {
      var d = 'M5 22L21 9L37 22V70H5Z';
      return rect(14, 3, 14, 7, '#fff', 1) + filled(d, c, l, 20, 70, '#fff') + line('M5 22H37');
    }, 'M5 22L21 6L37 22V70H5Z', 'own'],
    jar: [44, 54, function (c, l) {
      var d = 'M9 13H35Q40 17 40 23V46Q40 51 35 51H9Q4 51 4 46V23Q4 17 9 13Z';
      return filled(d, c, l, 16, 51, GLASS) + rect(8, 4, 28, 10, '#ffd166', 3) + shine(10, 24, 18);
    }, 'M8 4H36V13Q40 17 40 23V46Q40 51 35 51H9Q4 51 4 46V23Q4 17 8 13Z', 'own'],
    can: [34, 42, function (c, l) {
      var d = 'M4 9V34C4 41 30 41 30 34V9Z';
      return filled(d, c, l, 9, 39, '#dfe3e8') + oval(17, 9, 13, 4.5, '#eef0f3') + line('M4 17C8 21 26 21 30 17M4 30C8 34 26 34 30 30');
    }, 'M4 9C4 3 30 3 30 9V34C30 41 4 41 4 34Z', 'own'],
    box: [48, 72, function (c, l) {
      return line('M4 9L13 3H44L35 9Z', c) + line('M35 9L44 3V63L35 69Z', c) + '<path d="M35 9L44 3V63L35 69Z" fill="#000" opacity=".16"/>' +
        rect(4, 9, 31, 60, c) + filled('M10 25H29V60Q29 63 26 63H13Q10 63 10 60Z', '#e8a84c', l, 25, 63, '#fff') + line('M10 17H29');
    }, 'M4 9L13 3H44V63L35 69H4Z', 'own'],
    bag: [52, 62, function (c, l) {
      var d = 'M13 13H39C37 20 48 25 48 40V54Q48 59 42 59H10Q4 59 4 54V40C4 25 15 20 13 13Z';
      return filled(d, c, l, 16, 59, PAPER) + line('M11 4L18 8L26 3L34 8L41 4L39 13H13Z', PAPER);
    }, 'M11 4L18 8L26 3L34 8L41 4L39 13C37 20 48 25 48 40V54Q48 59 42 59H10Q4 59 4 54V40C4 25 15 20 13 13Z', 'own'],
    pouch: [48, 58, function (c, l) {
      var d = 'M7 11H41L45 52Q45 55 42 55H6Q3 55 3 52Z';
      return filled(d, c, l, 11, 55, PAPER) + line('M7 11V4L12 8L18 4L24 8L30 4L36 8L41 4V11Z', '#fff') + oval(24, 34, 9, 8, '#fff');
    }, 'M7 4H41L45 52Q45 55 42 55H6Q3 55 3 52Z', 'own'],
    tub: [44, 46, function (c, l) {
      var d = 'M6 12H38L34 40Q34 43 31 43H13Q10 43 10 40Z';
      return filled(d, c, l, 12, 43, '#fff') + rect(3, 6, 38, 7, '#fff', 3) + line('M9 26H35');
    }, 'M3 6H41V13H38L34 43H10L6 13H3Z', 'own'],
    eggs: [90, 42, function (c, l, n) {
      var s = rect(2, 4, 86, 36, '#dcc9a3', 8), i, x, y, have = n == null ? Math.ceil(l * 12 - 0.01) : n;
      for (i = 0; i < 12; i++) {
        x = 12 + (i % 6) * 13.2; y = i < 6 ? 14.5 : 29.5;
        s += i < have ? oval(x, y, 5.6, 6, c) : '<circle cx="' + r2(x) + '" cy="' + y + '" r="5" fill="#8d7a5a" opacity=".5"/>';
      }
      return s;
    }, 'M10 4H80Q88 4 88 12V32Q88 40 80 40H10Q2 40 2 32V12Q2 4 10 4Z', 'own'],
    apple: [30, 32, function (c) {
      return line('M15 8C9 3 2 8 3 17C4 26 10 31 15 28C20 31 26 26 27 17C28 8 21 3 15 8Z', c) + line('M15 8Q15 4 18 2') + line('M16 5Q21 1 24 4Q20 8 16 5Z', '#8cc084') + shine(8, 14, 6);
    }, 'M15 8C9 3 2 8 3 17C4 26 10 31 15 28C20 31 26 26 27 17C28 8 21 3 15 8Z'],
    banana: [48, 34, function (c) {
      return line('M6 7Q9 27 28 29Q40 30 45 21Q45 18 42 19Q30 22 22 17Q14 12 13 5Q9 2 6 7Z', c) + line('M10 11Q15 23 29 24Q36 25 41 22') + line('M7 6L11 3');
    }, 'M6 7Q9 27 28 29Q40 30 45 21Q45 18 42 19Q30 22 22 17Q14 12 13 5Q9 2 6 7Z', 'across'],
    round: [32, 30, function (c) {
      return line('M16 6C7 3 3 9 3 16C3 24 9 28 16 28C23 28 29 24 29 16C29 9 25 3 16 6Z', c) + line('M16 6L17 2') + shine(8, 13, 6);
    }, 'M16 6C7 3 3 9 3 16C3 24 9 28 16 28C23 28 29 24 29 16C29 9 25 3 16 6Z'],
    lemon: [34, 26, function (c) {
      return line('M3 13C6 2 24 2 31 11L33 13L31 15C24 24 6 24 3 13Z', c) + shine(10, 8, 4);
    }, 'M3 13C6 2 24 2 31 11L33 13L31 15C24 24 6 24 3 13Z', 'across'],
    carrot: [20, 52, function (c) {
      return stroke('M10 16V3M10 16L4 6M10 16L16 6', '#4f8f55', 4) + line('M3 16Q10 11 17 16L11 49Q10 51 9 49Z', c) + line('M5 25H10M12 33H15');
    }, 'M3 16Q10 11 17 16L11 49Q10 51 9 49Z'],
    lettuce: [46, 36, function (c) {
      return line('M8 33Q1 30 4 22Q1 14 11 12Q13 3 23 6Q33 2 35 12Q45 13 42 22Q46 30 38 33Z', c) + line('M23 32V16M23 24L15 17M23 27L32 19');
    }, 'M8 33Q1 30 4 22Q1 14 11 12Q13 3 23 6Q33 2 35 12Q45 13 42 22Q46 30 38 33Z'],
    bread: [64, 42, function (c, l) {
      var d = 'M6 18C4 4 22 6 32 6S60 4 58 18L55 21V37Q55 39 52 39H12Q9 39 9 37V21Z';
      return filled(d, c, l, 4, 60, '#fff', true) + line('M22 10V37M34 10V37M46 10V37');
    }, 'M6 18C4 4 22 6 32 6S60 4 58 18L55 21V37Q55 39 52 39H12Q9 39 9 37V21Z', 'own'],
    butter: [46, 26, function (c, l) {
      return filled('M4 9L10 4H43V18L37 23H4Z', c, l, 4, 43, '#fff', true) + line('M4 9H37V23M37 9L43 4');
    }, 'M4 9L10 4H43V18L37 23H4Z', 'own'],
    cheese: [46, 34, function (c) {
      return line('M3 16L34 4L43 16V30H3Z', c) + line('M3 16H43') + oval(13, 23, 3, 3, '#e8a84c') + oval(29, 25, 2.5, 2.5, '#e8a84c');
    }, 'M3 16L34 4L43 16V30H3Z'],
    leftover: [52, 38, function (c, l) {
      return filled('M6 13H46L43 33Q43 35 40 35H12Q9 35 9 33Z', c, l, 13, 35, GLASS) + rect(3, 6, 46, 8, '#bfeee0', 3);
    }, 'M3 6H49V14H46L43 35H9L6 14H3Z', 'own'],

    // ---- kitchen tools ----
    pan: [62, 40, function (c) {
      return line('M40 20H56Q60 20 60 23Q60 26 56 26H40Z', INK) + line('M6 17H40V33Q40 37 36 37H10Q6 37 6 33Z', c) +
        line('M19 8V5H27V8') + line('M5 17Q23 -1 41 17Z', '#dfe3e8') + shine(11, 23, 8);
    }, 'M5 17Q11 10 19 9V5H27V9Q35 10 41 17V20H56Q60 20 60 23Q60 26 56 26H40V33Q40 37 36 37H10Q6 37 6 33V17Z'],
    whisk: [28, 62, function (c) {
      return stroke('M12 31C2 38 1 54 14 59C27 54 26 38 16 31M13 31C7 40 7 52 14 59C21 52 21 40 15 31M14 31V59', INK, 2) +
        line('M11 3Q14 1 17 3L18 27H10Z', c) + rect(9, 26, 10, 6, '#dfe3e8', 1.5);
    }, 'M11 3Q14 1 17 3L18 31C26 38 27 54 14 59C1 54 2 38 10 31Z'],
    appliance: [58, 44, function (c) {
      return line('M15 12V8Q15 4 20 4H36Q41 4 41 8V12Z', '#e0a864') + line('M10 39V42M44 39V42') + line('M50 22H54') +
        line('M4 18Q4 11 12 11H42Q50 11 50 18V36Q50 39 47 39H7Q4 39 4 36Z', c) + line('M13 16H41') + rect(51, 19, 4, 7, INK, 1) + oval(40, 29, 3.5, 3.5, '#fff') + shine(11, 22, 11);
    }, 'M15 11V8Q15 4 20 4H36Q41 4 41 8V11H42Q50 11 50 18V19H55V26H50V36Q50 39 47 39H44V42H10V39H7Q4 39 4 36V18Q4 11 12 11Z'],

    // ---- paper, cleaning, bathroom ----
    roll: [34, 36, function (c, l) {
      return rolled(17, 13, 4.5, 5.5, 28, l, 'M5 20C10 25 24 25 29 20', ROLL_SIL);
    }, ROLL_SIL, 'own'],
    rollpack: [58, 50, function (c, l) {
      var band = isWhite(c) ? '#bfeee0' : c, n = Math.ceil(l * 6 - 0.01), s, i, x, y;
      s = rect(2, 3, 54, 44, GLASS, 9) + line('M2 14V12Q2 3 11 3H47Q56 3 56 12V14Z', band);
      for (i = 0; i < 6; i++) {
        x = 11.5 + (i % 3) * 17.5; y = i < 3 ? 38 : 23;
        s += i < n ? oval(x, y, 7.6, 7.6, '#fff') + oval(x, y, 2.6, 2.6, '#c9a678')
          : '<circle cx="' + x + '" cy="' + y + '" r="6.5" fill="none" stroke="' + INK + '" stroke-opacity=".35" stroke-width="1.5" stroke-dasharray="3 3"/>';
      }
      return s;
    }, 'M2 12Q2 3 11 3H47Q56 3 56 12V38Q56 47 47 47H11Q2 47 2 38Z', 'own'],
    towel: [32, 62, function (c, l) {
      return rolled(16, 12, 4, 5, 54, l, 'M9 22V52M16 24V54M23 22V52', TOWEL_SIL);
    }, TOWEL_SIL, 'own'],
    tissue: [50, 42, function (c) {
      return line('M18 14Q22 2 27 9Q32 3 33 14', '#fff') + rect(4, 13, 42, 26, c, 5) + oval(25, 14, 11, 3, INK);
    }, 'M4 18Q4 13 9 13H41Q46 13 46 18V34Q46 39 41 39H9Q4 39 4 34Z'],
    pump: [40, 66, function (c, l) {
      return line('M20 20V8H31M31 8V12') + rect(14, 17, 12, 8, '#fff', 2) + filled('M9 25H31Q35 29 35 35V58Q35 63 30 63H10Q5 63 5 58V35Q5 29 9 25Z', c, l, 27, 63, GLASS) + shine(11, 37, 18);
    }, 'M14 8H31V25Q35 29 35 35V58Q35 63 30 63H10Q5 63 5 58V35Q5 29 14 25Z', 'own'],
    spray: [42, 74, function (c, l) {
      return line('M13 14V5H30L34 11H23V20', '#ffc9a8') + line('M28 14L31 21') + filled('M14 20H25C25 28 36 30 36 40V66Q36 71 31 71H9Q4 71 4 66V40C4 30 14 28 14 20Z', c, l, 24, 71, GLASS) + shine(10, 44, 18);
    }, 'M13 5H30L34 11H25C25 28 36 30 36 40V66Q36 71 31 71H9Q4 71 4 66V40C4 30 14 28 13 5Z', 'own'],
    jug: [54, 70, function (c, l) {
      var d = 'M8 18L16 10H30L34 16H44Q50 18 50 26V62Q50 67 45 67H11Q6 67 6 62V22Z';
      return rect(17, 3, 12, 8, '#ff8a80', 2) + filled(d, c, l, 14, 67, '#fff') + line('M37 24H42Q45 25 45 30V38H37Z', PAPER) + rect(13, 40, 24, 15, '#fff', 4);
    }, 'M8 18L16 10V4H30V10L34 16H44Q50 18 50 26V62Q50 67 45 67H11Q6 67 6 62V22Z', 'own'],
    sponge: [38, 26, function (c) {
      return rect(3, 10, 32, 13, c, 4) + rect(3, 4, 32, 7, '#8cc084', 3) + '<g fill="' + INK + '" opacity=".35"><circle cx="11" cy="16" r="1.6"/><circle cx="21" cy="19" r="1.4"/><circle cx="28" cy="15" r="1.7"/></g>';
    }, 'M3 8Q3 4 7 4H31Q35 4 35 8V19Q35 23 31 23H7Q3 23 3 19Z'],
    brush: [30, 64, function (c) {
      return line('M7 43H23L25 60Q15 63 5 60Z', CARD) + line('M11 47L10 57M15 47V58M19 47L20 57') +
        line('M12 3Q15 0 18 3L17 28Q22 30 23 34H7Q8 30 13 28Z', c) + rect(6, 34, 18, 9, '#dfe3e8', 1.5) + oval(15, 8, 1.6, 1.6, '#fff');
    }, 'M12 3Q15 0 18 3L17 28Q22 30 24 34V43H23L25 60Q15 63 5 60L7 43H6V34Q8 30 13 28Z'],
    tube: [26, 60, function (c, l) {
      return filled('M4 6H22L19 46H7Z', c, l, 8, 46, '#fff') + rect(3, 3, 20, 5, c, 1.5) + rect(8, 46, 10, 11, '#dfe3e8', 2) + line('M11 49V54M15 49V54') + shine(9, 14, 18);
    }, 'M3 3H23V8H22L19 46H18V57H8V46H7L4 8H3Z', 'own'],
    medicine: [36, 52, function (c, l) {
      return filled('M8 14H28Q31 14 31 18V46Q31 50 27 50H9Q5 50 5 46V18Q5 14 8 14Z', c, l, 16, 50, '#fff3dc') +
        rect(7, 3, 22, 11, '#fff', 2) + line('M13 5V12M18 5V12M23 5V12') + rect(9, 23, 18, 18, '#fff', 3) +
        line('M15.5 27H20.5V29.5H23V34.5H20.5V37H15.5V34.5H13V29.5H15.5Z', '#ff8a80');
    }, 'M7 3H29V14Q31 15 31 18V46Q31 50 27 50H9Q5 50 5 46V18Q5 15 7 14Z', 'own'],
    firstaid: [54, 44, function () {
      return line('M20 10V6Q20 3 23 3H31Q34 3 34 6V10') + rect(4, 10, 46, 31, '#4f9a68', 6) + line('M23 17H31V22H36V30H31V35H23V30H18V22H23Z', '#fff');
    }, 'M4 16Q4 10 10 10H44Q50 10 50 16V35Q50 41 44 41H10Q4 41 4 35Z'],

    // ---- attic, closet, storage ----
    unknown: [50, 48, function (c) {
      return line('M4 14L13 5H47L38 14Z', '#f3e2c0') + line('M38 14L47 5V35L38 44Z', '#c9a678') + rect(4, 14, 34, 30, CARD, 1.5) +
        line('M18 14L27 5H34L25 14Z', c) + line('M18 14H25V24L21.5 22L18 24Z', c) + line('M9 37H17');
    }, 'M4 14L13 5H47V35L38 44H4Z'],
    bin: [64, 50, function (c, l) {
      return filled('M7 17H57L53 44Q53 47 50 47H14Q11 47 11 44Z', c, l, 18, 47, '#f3efe6') + line('M24 8V5H40V8') +
        rect(3, 8, 58, 10, c, 4) + '<rect x="4" y="9" width="56" height="8" rx="3" fill="#000" opacity=".12"/>' + rect(22, 25, 20, 11, '#fff', 3) + line('M27 30.5H37');
    }, 'M3 11Q3 8 7 8H24V5H40V8H57Q61 8 61 11V18H57L53 44Q53 47 50 47H14Q11 47 11 44L7 18H3Z', 'own'],
    bedding: [66, 44, function (c) {
      return rect(3, 29, 60, 13, c, 5) + stroke('M9 35.5H44', '#fff', 2.5) + line('M50 29V42') +
        rect(5, 18, 56, 11, pale(c), 4) + line('M46 18V29') +
        line('M9 6Q33 11 57 6Q62 5 60 9Q58 12 61 15Q63 19 57 18Q33 14 9 18Q3 19 5 15Q8 12 6 9Q4 5 9 6Z', '#fff');
    }, 'M9 6Q33 11 57 6Q62 5 60 9Q58 12 61 18V29Q63 30 63 34V38Q63 42 58 42H8Q3 42 3 38V34Q3 30 5 29V18Q8 12 6 9Q4 5 9 6Z'],
    decor: [36, 46, function (c) {
      return line('M15 8C12 0 24 0 21 8') + rect(13, 7, 10, 8, '#ffd166', 1.5) + oval(18, 29, 15, 15, c) +
        stroke('M5 30L9.5 26L14 30L18 26L22 30L26.5 26L31 30', '#fff', 2.5) + shine(10, 20, 4);
    }, 'M14 7Q14 2 18 2Q22 2 22 7H23V15Q33 18 33 29A15 15 0 1 1 3 29Q3 18 13 15V7Z'],

    // ---- tools ----
    battery: [18, 40, function (c) {
      return rect(6, 2, 6, 5, '#dfe3e8', 1) + rect(3, 7, 12, 31, '#dfe3e8', 3) + rect(3, 20, 12, 18, c, 3);
    }, 'M6 2H12V7H15V38H3V7H6Z'],
    battery9v: [34, 42, function (c) {
      return rect(9, 4, 5, 6, '#dfe3e8', 1) + rect(18, 4, 5, 6, '#dfe3e8', 1) + rect(4, 10, 26, 30, c, 3) + stroke('M9 24H25', '#fff', 2.5);
    }, 'M9 4H14V10H18V4H23V10H30V38Q30 40 28 40H6Q4 40 4 38V10H9Z'],
    coin: [36, 24, function (c) {
      return line('M2 7V16Q2 22 18 22Q34 22 34 16V7Z', c) + oval(18, 7, 16, 5, '#dfe3e8') + stroke('M9 13Q18 16 27 13', '#fff', 2);
    }, 'M2 7A16 5 0 0 1 34 7V16Q34 22 18 22Q2 22 2 16Z'],
    bulb: [30, 44, function (c) {
      return line('M15 3C6 3 2 10 4 17C6 23 10 24 10 30H20C20 24 24 23 26 17C28 10 24 3 15 3Z', c) + rect(10, 30, 10, 10, '#dfe3e8', 2) + line('M10 35H20M12 17L15 22L18 17');
    }, 'M15 3C6 3 2 10 4 17C6 23 10 24 10 30V40H20V30C20 24 24 23 26 17C28 10 24 3 15 3Z'],
    tape: [42, 42, function (c) {
      return oval(21, 21, 17, 17, c) + oval(21, 21, 8, 8, PAPER) + line('M34 32L40 39H30', c);
    }, 'M21 4A17 17 0 1 0 21 38A17 17 0 1 0 21 4Z'],
    hammer: [46, 58, function () {
      return line('M20 18H27L29 53Q29 56 25 56H22Q18 56 18 53Z', '#c98f5a') + line('M6 8Q6 5 9 5H34Q40 6 43 15Q37 13 34 18H9Q6 18 6 15Z', METAL);
    }, 'M6 8Q6 5 9 5H34Q40 6 43 15Q37 13 34 18H27L29 56H18L20 18H9Q6 18 6 15Z'],
    wrench: [30, 62, function (c) {
      return line('M9 3Q3 6 3 13Q3 20 10 23V53Q10 59 15 59Q20 59 20 53V23Q27 20 27 13Q27 6 21 3V11L18 14H12L9 11Z', METAL) +
        rect(10, 28, 10, 18, c, 2) + oval(15, 53, 2, 2, '#fff');
    }, 'M9 3Q3 6 3 13Q3 20 10 23V53Q10 59 15 59Q20 59 20 53V23Q27 20 27 13Q27 6 21 3V11L18 14H12L9 11Z'],
    flashlight: [26, 58, function (c) {
      return line('M4 5H22V17L18 24V52Q18 55 15 55H11Q8 55 8 52V24L4 17Z', c) + line('M4 12H22') + rect(11, 28, 4, 8, '#ffd166', 2);
    }, 'M4 5H22V17L18 24V55H8V24L4 17Z'],
    toolbox: [72, 48, function (c) {
      return line('M24 15V7Q24 4 28 4H44Q48 4 48 7V15') + rect(4, 14, 64, 31, c, 5) + line('M4 25H68') + rect(30, 21, 12, 9, '#ffd166', 2);
    }, 'M4 19Q4 14 9 14H63Q68 14 68 19V40Q68 45 63 45H9Q4 45 4 40Z'],

    // ---- garden ----
    plantpot: [44, 54, function (c) {
      return stroke('M22 30V14', '#4f8f55', 3.5) + line('M22 20C13 21 8 14 9 8C18 7 23 12 22 20Z', '#8cc084') + line('M22 16C22 7 29 2 37 4C37 13 30 18 22 16Z', '#9fd08a') +
        line('M9 34H35L31 50Q31 52 29 52H15Q13 52 13 50Z', c) + rect(6, 27, 32, 8, c, 2.5) + shine(15, 40, 7);
    }, 'M9 8Q18 7 22 13Q27 2 37 4Q37 15 25 18V27H38V35H35L31 50Q31 52 29 52H15Q13 52 13 50L9 35H6V27H20V21Q9 20 9 8Z'],
    seeds: [38, 52, function (c) {
      return rect(5, 9, 28, 40, PAPER, 1.5) + line('M5 9V3L10 6L14.5 3L19 6L23.5 3L28 6L33 3V9Z', '#fff') + stroke('M19 27V38M19 36Q13 36 12 31M19 34Q25 34 26 30', '#4f8f55', 2.5) +
        oval(19, 18, 4, 4, c) + oval(13.5, 23, 4, 4, c) + oval(24.5, 23, 4, 4, c) + oval(16, 28, 4, 4, c) + oval(22, 28, 4, 4, c) + oval(19, 24, 3.2, 3.2, '#ffd166') +
        rect(5, 40, 28, 9, c, 1.5);
    }, 'M5 3L10 6L14.5 3L19 6L23.5 3L28 6L33 3V49H5Z'],
    sack: [54, 66, function (c, l) {
      return filled('M11 11C4 20 4 30 5 42L4 58Q4 63 10 63H44Q50 63 50 58L49 42C50 30 50 20 43 11Z', c, l, 12, 63, '#ead9b8') +
        line('M11 11L9 4L16 6L22 3L27 6L32 3L38 6L45 4L43 11Z', '#ead9b8') + rect(15, 30, 24, 19, '#fff', 4) +
        line('M27 34Q36 35 33 42Q28 46 22 44Q20 36 27 34Z', '#8cc084') + line('M22 45L30 38');
    }, 'M9 4L16 6L22 3L27 6L32 3L38 6L45 4L43 11C50 20 50 30 49 42L50 58Q50 63 44 63H10Q4 63 4 58L5 42C4 30 4 20 11 11Z', 'own'],
    trowel: [30, 64, function (c) {
      return rect(12.5, 24, 5, 10, METAL, 1) + line('M11 5Q11 2 15 2Q19 2 19 5L20 22Q20 26 15 26Q10 26 10 22Z', c) +
        line('M5 34Q15 30 25 34Q26 50 15 62Q4 50 5 34Z', METAL) + line('M15 36V50') + oval(15, 8, 1.6, 1.6, '#fff');
    }, 'M15 2Q19 2 19 5L20 22Q20 25 17 26V32Q21 32 25 34Q26 50 15 62Q4 50 5 34Q9 32 13 32V26Q10 25 10 22L11 5Q11 2 15 2Z'],

    // ---- craft ----
    yarn: [50, 46, function (c) {
      return stroke('M32 39Q41 47 47 38', INK, 6) + stroke('M32 39Q41 47 47 38', c, 2.5) + oval(23, 23, 20, 20, c) +
        '<g opacity=".55">' + stroke('M8 11Q28 14 38 36M14 6Q34 12 42 27M4 20Q20 24 29 42M7 34Q22 24 24 4M15 41Q30 30 34 7', INK, 1.8) + '</g>' + shine(10, 16, 5);
    }, 'M3 23A20 20 0 1 0 43 23A20 20 0 1 0 3 23Z'],
    paint: [46, 54, function (c, l) {
      return line('M8 16C8 -1 38 -1 38 16') + filled('M6 16H40V47Q40 52 23 52Q6 52 6 47Z', c, l, 18, 52, '#dfe3e8') + oval(23, 16, 17, 5, '#eef0f3') +
        line('M10 19V29Q10 33 13 33Q16 33 16 29V23Q20 25 27 21', c) + shine(33, 28, 16);
    }, 'M6 16Q6 13 11 12C14 1 32 1 35 12Q40 13 40 16V47Q40 52 23 52Q6 52 6 47Z', 'own'],
    scissors: [40, 58, function (c) {
      return line('M8 3Q14 5 16 11L24 29L28 38L22 40L18 30L10 13Q7 7 8 3Z', '#dfe3e8') + line('M32 3Q26 5 24 11L16 29L12 38L18 40L22 30L30 13Q33 7 32 3Z', '#dfe3e8') +
        oval(11, 46, 8, 9, c) + oval(11, 46, 3.5, 4.5, '#fff') + oval(29, 46, 8, 9, c) + oval(29, 46, 3.5, 4.5, '#fff') + oval(20, 26, 1.8, 1.8, INK);
    }, 'M8 3Q14 5 16 11L20 20L24 11Q26 5 32 3Q33 7 30 13L24 27L28 38Q37 39 37 46Q37 55 29 55Q21 55 21 46L22 40L20 34L18 40L19 46Q19 55 11 55Q3 55 3 46Q3 39 12 38L16 27L10 13Q7 7 8 3Z']
  };

  var NAMES = Object.keys(SHAPES);
  function has(shape) { return Object.prototype.hasOwnProperty.call(SHAPES, shape); }
  function size(shape) { var s = SHAPES[has(shape) ? shape : 'unknown']; return [s[0], s[1]]; }

  // A thing used up from the top or the side: the whole thing as a dashed outline, the part left drawn in.
  function cut(s, color, level) {
    var w = s[0], h = s[1], across = s[4] === 'across', part = nextId(), edge = nextId();
    var x = r2(w * level), y = r2(h * (1 - level));
    return dashed(s[3]) +
      clip(part, across ? '<rect x="0" y="0" width="' + x + '" height="' + h + '"/>' : '<rect x="0" y="' + y + '" width="' + w + '" height="' + r2(h - y) + '"/>') +
      '<g clip-path="url(#' + part + ')">' + s[2](color, 1) + '</g>' +
      clip(edge, '<path d="' + s[3] + '"/>') +
      '<path d="' + (across ? 'M' + x + ' 0V' + h : 'M0 ' + y + 'H' + w) + '" fill="none" stroke="' + INK + '" stroke-width="2.5" clip-path="url(#' + edge + ')"/>';
  }
  // "Not known": slanted lines over the pale picture, so it reads without colour.
  function hatch(s) {
    var id = nextId(), d = '', x;
    for (x = -s[1]; x < s[0]; x += 7) d += 'M' + x + ' ' + s[1] + 'l' + s[1] + ' -' + s[1];
    return clip(id, '<path d="' + s[3] + '"/>') + '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="1.5" opacity=".38" clip-path="url(#' + id + ')"/>';
  }

  function sprite(shape, o) {
    o = o || {};
    var name = has(shape) ? shape : 'unknown', s = SHAPES[name];
    var k = o.scale > 0 ? +o.scale : 1;
    var color = /^(#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]+)$/i.test(o.color || '') ? o.color : '#ffc9a8';
    var counted = name === 'eggs' && o.count != null && isFinite(o.count);
    var unknown = !counted && (o.level === null || (o.level !== undefined && !isFinite(o.level)));
    var level = o.level === undefined || unknown || counted ? 1 : Math.max(0, Math.min(1, +o.level));
    var body;
    if (name === 'eggs' && color === '#ffc9a8') color = '#fffaf0';
    if (o.ghost) body = dashed(s[3]);
    else if (unknown) body = s[2](pale(color), 1) + hatch(s);
    else if (s[4] === 'own') body = s[2](color, level, counted ? Math.round(o.count) : null);
    else if (level >= 1) body = s[2](color, 1);
    else if (level <= 0) body = line(s[3], '#fff');
    else body = cut(s, color, level);
    return '<svg class="sh-spr" data-shape="' + name + '" viewBox="0 0 ' + s[0] + ' ' + s[1] + '" width="' + Math.round(s[0] * k) + '" height="' + Math.round(s[1] * k) +
      '" aria-hidden="true" focusable="false">' + body + '</svg>';
  }
  // A small picture for a table row or a question, keeping big things bigger than small ones.
  function thumb(shape, o, box) {
    var dim = size(shape), opts = {}, k;
    for (k in o) opts[k] = o[k];
    opts.scale = (box || 40) / Math.max(72, dim[0], dim[1]);
    return sprite(shape, opts);
  }

  // ---- markup for shelves.css ----
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  // 'soon hit' -> ' sh-soon sh-hit'
  function mods(words) {
    return String(words || '').split(/\s+/).filter(Boolean).map(function (w) { return ' sh-' + esc(w); }).join('');
  }
  // kind: soon, past, low, out, ask ("?"), ok
  function tag(kind, text) {
    return '<b class="sh-tag sh-tag-' + esc(kind) + '">' + esc(text == null ? (kind === 'ask' ? '?' : kind) : text) + '</b>';
  }

  // How many of a shape sit side by side, and how many are drawn before "×N".
  var BLOCK = { eggs: [2, 4], roll: [6, 12], towel: [6, 6], can: [3, 6], apple: [4, 8], round: [4, 8], banana: [3, 6], tub: [3, 6], battery: [8, 8], battery9v: [3, 6], coin: [8, 8], lemon: [4, 4],
    carrot: [6, 6], bulb: [4, 4], tissue: [2, 4], sponge: [3, 6], medicine: [3, 6], tube: [4, 8], seeds: [4, 8], yarn: [3, 6], decor: [4, 8],
    bedding: [2, 4], paint: [3, 6], plantpot: [4, 8] };

  /* What a line looks like, from WTCStock.drawState(item) -> { pieces, tags (html), state (words) }.
   * unit decides what a number of eggs means: eggs in a carton, or cartons. */
  function look(d, shape, unit) {
    var list = [], i, held, room, state = [], tags = '';
    function add(n, piece) { for (i = 0; i < n && list.length < 48; i++) list.push(piece); }
    if (shape === 'eggs' && d.count != null && /^(|eggs?|each|ct|count|pcs?|pieces?)$/i.test(String(unit || '').trim())) {
      held = Math.ceil(d.count - 0.01);
      room = Math.max(held, Math.ceil(d.keep || 0));
      for (i = 0; i < room && list.length < 3; i += 12) list.push(held > i ? { count: Math.min(12, held - i) } : { ghost: true });
      if (!list.length) list.push({ ghost: true });
    } else if (d.single) {
      // a counted weight or volume with no "full" size is drawn as one plain full container
      list.push(d.ghost ? { ghost: true } : { level: d.level == null && d.counted ? 1 : d.level });
    } else {
      if (PILES[shape]) {
        // Batteries: each ten in one tight pile, the rest loose, so a count reads at a glance.
        for (i = 0; i + 10 <= d.whole; i += 10) list.push({ pile: 10 });
        add(d.whole % 10, { level: 1 });
      } else add(d.whole, { level: 1 });
      add(d.part > 0 ? 1 : 0, { level: d.part });
      add(d.ghost, { ghost: true });
    }
    list.total = d.count;
    if (d.past || d.soon) {
      state.push(d.past ? 'past' : 'soon');
      tags += tag(d.past ? 'past' : 'soon', d.past ? 'past' : d.days == null ? 'soon' : d.days === 0 ? 'today' : d.days + (d.days === 1 ? ' day' : ' days'));
    } else if (d.out) { state.push('out'); tags += tag('out'); }
    else if (d.low) { state.push('low'); tags += tag('low'); }
    if (d.check) { state.push('ask'); tags += tag('ask'); }
    return { pieces: list, tags: tags, state: state.join(' ') };
  }

  /* All the containers of one line, fitted into a shelf's height.
   * pieces: [{ level, ghost, count }], one per container, full ones first; [] draws one outline.
   * o: { color, total (the text after × when not all are drawn), scale (1), height (80) }
   * Returns { html, width }. */
  // Ten batteries in one pile. A pile is one picture; its loose neighbours are ordinary pictures.
  var PILES = {
    coin: { size: [36, 51], draw: function (c) {
      var s = '', i;
      for (i = 0; i < 10; i++) s += '<g transform="translate(2 ' + (27 - i * 3) + ')">' + SHAPES.coin[2](c, 1) + '</g>';
      return s;
    } },
    battery: { size: [82, 60], draw: function (c) {
      var s = '', i;
      for (i = 0; i < 10; i++) s += '<g transform="translate(' + (i % 5 * 14 + (i >= 5 ? 7 : 0)) + ' ' + (i >= 5 ? 20 : 0) + ')">' + SHAPES.battery[2](c, 1) + '</g>';
      return s;
    } },
    battery9v: { size: [34, 69], draw: function (c) {
      var s = '', i;
      for (i = 0; i < 10; i++) s += '<g transform="translate(0 ' + (27 - i * 3) + ')">' + SHAPES.battery9v[2](c, 1) + '</g>';
      return s;
    } }
  };
  function pileSvg(name, color, k) {
    var p = PILES[name], col = /^(#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]+)$/i.test(color || '') ? color : '#ffc9a8';
    return '<svg class="sh-spr sh-pile" data-shape="' + name + '" viewBox="0 0 ' + p.size[0] + ' ' + p.size[1] + '" width="' + Math.round(p.size[0] * k) +
      '" height="' + Math.round(p.size[1] * k) + '" aria-hidden="true" focusable="false">' + p.draw(col) + '</svg>';
  }
  function pileStack(name, list, o) {
    var shown = list.slice(0, 8), dims = [], maxH = 1, k, width = 0, html = '', i, p;
    for (i = 0; i < shown.length; i++) {
      dims.push(shown[i].pile ? PILES[name].size : size(name));
      maxH = Math.max(maxH, dims[i][1]);
    }
    k = Math.min(1, (o.height || 80) / maxH) * (o.scale || 1);
    for (i = 0; i < shown.length; i++) {
      p = shown[i];
      html += p.pile ? pileSvg(name, o.color, k) : sprite(name, { color: o.color, level: p.level, ghost: p.ghost, scale: k });
      width += Math.round(dims[i][0] * k) + 2;
    }
    return { width: width, html: '<span class="sh-stack" style="width:' + width + 'px">' + html + '</span>' +
      (list.length > shown.length ? '<i class="sh-more">×' + esc(o.total != null ? o.total : list.total != null ? list.total : list.length) + '</i>' : '') };
  }

  function stack(shape, pieces, o) {
    o = o || {};
    var name = has(shape) ? shape : 'unknown', block = BLOCK[name] || [3, 3];
    if (PILES[name] && pieces && pieces.length) return pileStack(name, pieces, o);
    var list = pieces && pieces.length ? pieces : [{ ghost: true }];
    var shown = list.slice(0, block[1]), cols = Math.min(block[0], shown.length), rows = Math.ceil(shown.length / cols), dim = size(name);
    var fit = Math.min(1, (o.height || 80) / (rows * dim[1] + (rows - 1) * 2)) * (o.scale || 1);
    var width = cols * (Math.round(dim[0] * fit) + 2);
    var svgs = shown.map(function (p) {
      return sprite(name, { color: o.color, level: p.level, ghost: p.ghost, count: p.count, scale: fit });
    }).join('');
    return { width: width, html: '<span class="sh-stack" style="width:' + width + 'px">' + svgs + '</span>' +
      (list.length > shown.length ? '<i class="sh-more">×' + esc(o.total != null ? o.total : list.total != null ? list.total : list.length) + '</i>' : '') };
  }

  /* One thing on a shelf: a button with its picture, tags, name and amount.
   * o: { id, name, amount, shape, color, pieces, total, tags (html from tag()), state ('soon hit', 'ask', ...) } */
  function cell(o) {
    var s = stack(o.shape, o.pieces, { color: o.color, total: o.total });
    return '<button type="button" class="sh-cell' + mods(o.state) + '" data-id="' + esc(o.id) + '" style="width:' + Math.max(74, s.width + 8) + 'px" aria-label="' +
      esc(o.name + (o.amount ? ', ' + o.amount : '')) + '"><span class="sh-art"><span class="sh-pic">' + s.html + (o.tags || '') +
      '</span></span><span class="sh-label"><span class="sh-n">' + esc(o.name) + '</span><span class="sh-q">' + esc(o.amount) + '</span></span></button>';
  }
  // The same thing, tiny, for the home screen. o: { shape, color, pieces, state }
  function mini(o) {
    return '<span class="sh-m' + mods(o.state) + '">' + stack(o.shape, o.pieces, { color: o.color, scale: 0.42 }).html + '</span>';
  }

  var TYPES = ['fridge', 'freezer', 'pantry', 'cabinet', 'closet', 'rack', 'drawer', 'box', 'attic', 'shed'];
  function typeOf(t) { return TYPES.indexOf(t) === -1 ? 'cabinet' : t; }

  /* One place, shelf by shelf, top first.
   * shelves: [{ name, html (cells), head (a button for the shelf's head) }]; o: { id (the place), state ('arranging') }
   * In a fridge, a shelf named "Door..." stands to the side on a wide screen and comes last on a phone. */
  function furniture(type, shelves, o) {
    o = o || {};
    var t = typeOf(type), door = -1;
    shelves.forEach(function (sh, i) { if (door < 0 && t === 'fridge' && /^\s*door\b/i.test(sh.name || '')) door = i; });
    return '<div class="sh-furniture sh-t-' + t + (door < 0 ? '' : ' sh-has-door') + mods(o.state) + '"' +
      (door < 0 ? '' : ' style="--sh-rows:' + Math.max(1, shelves.length - 1) + '"') + '>' +
      shelves.map(function (sh, i) {
        return '<section class="sh-shelf' + (i === door ? ' sh-door' : '') + '"><div class="sh-shelf-head"><h3 class="sh-shelf-name">' + esc(sh.name) + '</h3>' +
          (sh.head || '') + '</div><div class="sh-row" data-storage="' + esc(o.id) + '" data-shelf="' + i + '">' + (sh.html || '') + '</div></section>';
      }).join('') + '</div>';
  }
  /* One place in miniature, a link on the home screen.
   * o: { href, type, name, icon, shelves: [html of minis, top first], chips (html), found (html, from a search), state ('faded') } */
  function place(o) {
    return '<a class="sh-place sh-t-' + typeOf(o.type) + mods(o.state) + '" href="' + esc(o.href) + '"><span class="sh-mini">' +
      (o.shelves || []).map(function (h) { return '<span class="sh-mshelf">' + h + '</span>'; }).join('') +
      '</span><span class="sh-pname">' + esc((o.icon ? o.icon + ' ' : '') + o.name) + '</span>' +
      (o.found ? '<span class="sh-found">' + o.found + '</span>' : '<span class="sh-chiprow">' + (o.chips || '') + '</span>') + '</a>';
  }

  var api = { sprite: sprite, shapes: NAMES, has: has, size: size, thumb: thumb, types: TYPES, esc: esc, tag: tag,
    look: look, stack: stack, cell: cell, mini: mini, furniture: furniture, place: place };
  root.Sprites = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
