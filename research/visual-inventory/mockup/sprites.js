/* Mockup: the little things on the shelves, drawn as SVG at their own size.
 * sprite(shape, { color, level (0..1), ghost, scale, count }) returns an SVG string. Pure: no page needed. */
(function (root) {
  'use strict';
  var INK = '#2f2d3d', PAPER = '#fdf4e3', GLASS = '#eef7f8';
  var uid = 0;

  function line(d, fill, extra) {
    return '<path d="' + d + '" fill="' + (fill || 'none') + '" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"' + (extra || '') + '/>';
  }
  function rect(x, y, w, h, fill, r) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r || 0) + '" fill="' + fill + '" stroke="' + INK + '" stroke-width="2.5"/>';
  }
  function oval(cx, cy, rx, ry, fill) {
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '" stroke="' + INK + '" stroke-width="2.5"/>';
  }
  function shine(x, y, h) {
    return '<path d="M' + x + ' ' + y + 'v' + h + '" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".75" fill="none"/>';
  }
  // An outline filled from the bottom (or from the left) up to the level.
  function fill(d, color, level, top, bottom, empty, across) {
    var id = 'clip' + (++uid), lv = Math.max(0, Math.min(1, level)), body = '';
    if (lv > 0) {
      body = across
        ? '<rect x="' + top + '" y="0" width="' + (bottom - top) * lv + '" height="200" fill="' + color + '" clip-path="url(#' + id + ')"/>'
        : '<rect x="0" y="' + (bottom - (bottom - top) * lv) + '" width="200" height="' + ((bottom - top) * lv + 6) + '" fill="' + color + '" clip-path="url(#' + id + ')"/>';
    }
    return '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath><path d="' + d + '" fill="' + empty + '"/>' + body + line(d);
  }

  // shape: [width, height, draw(color, level, count), outline for the empty (ghost) picture]
  var SHAPES = {
    bottle: [40, 76, function (c, l) {
      var d = 'M15 10H25V20C25 25 34 28 34 37V68Q34 73 29 73H11Q6 73 6 68V37C6 28 15 25 15 20Z';
      return fill(d, c, l, 14, 73, GLASS) + rect(14, 3, 12, 7, INK, 2) + shine(12, 42, 22);
    }, 'M15 4H25V20C25 25 34 28 34 37V68Q34 73 29 73H11Q6 73 6 68V37C6 28 15 25 15 20Z'],
    carton: [42, 74, function (c, l) {
      var d = 'M5 22L21 9L37 22V70H5Z';
      return rect(14, 3, 14, 7, '#fff', 1) + fill(d, c, l, 20, 70, '#fff') + line('M5 22H37');
    }, 'M5 22L21 6L37 22V70H5Z'],
    jar: [44, 54, function (c, l) {
      var d = 'M9 13H35Q40 17 40 23V46Q40 51 35 51H9Q4 51 4 46V23Q4 17 9 13Z';
      return fill(d, c, l, 16, 51, GLASS) + rect(8, 4, 28, 10, '#ffd166', 3) + shine(10, 24, 18);
    }, 'M8 4H36V13Q40 17 40 23V46Q40 51 35 51H9Q4 51 4 46V23Q4 17 8 13Z'],
    can: [34, 42, function (c, l) {
      var d = 'M4 9V34C4 41 30 41 30 34V9Z';
      return fill(d, c, l, 9, 39, '#dfe3e8') + oval(17, 9, 13, 4.5, '#eef0f3') + line('M4 17C8 21 26 21 30 17M4 30C8 34 26 34 30 30');
    }, 'M4 9C4 3 30 3 30 9V34C30 41 4 41 4 34Z'],
    box: [48, 72, function (c, l) {
      return line('M4 9L13 3H44L35 9Z', c) + line('M35 9L44 3V63L35 69Z', c) + '<path d="M35 9L44 3V63L35 69Z" fill="#000" opacity=".16"/>' +
        rect(4, 9, 31, 60, c) + fill('M10 25H29V60Q29 63 26 63H13Q10 63 10 60Z', '#e8a84c', l, 25, 63, '#fff') +
        line('M10 17H29');
    }, 'M4 9L13 3H44V63L35 69H4Z'],
    bag: [52, 62, function (c, l) {
      var d = 'M13 13H39C37 20 48 25 48 40V54Q48 59 42 59H10Q4 59 4 54V40C4 25 15 20 13 13Z';
      return fill(d, c, l, 16, 59, PAPER) + line('M11 4L18 8L26 3L34 8L41 4L39 13H13Z', PAPER);
    }, 'M11 4L18 8L26 3L34 8L41 4L39 13C37 20 48 25 48 40V54Q48 59 42 59H10Q4 59 4 54V40C4 25 15 20 13 13Z'],
    pouch: [48, 58, function (c, l) {
      var d = 'M7 11H41L45 52Q45 55 42 55H6Q3 55 3 52Z';
      return fill(d, c, l, 11, 55, PAPER) + line('M7 11V4L12 8L18 4L24 8L30 4L36 8L41 4V11Z', '#fff') + oval(24, 34, 9, 8, '#fff');
    }, 'M7 4H41L45 52Q45 55 42 55H6Q3 55 3 52Z'],
    tub: [44, 46, function (c, l) {
      var d = 'M6 12H38L34 40Q34 43 31 43H13Q10 43 10 40Z';
      return fill(d, c, l, 12, 43, '#fff') + rect(3, 6, 38, 7, '#fff', 3) + line('M9 26H35');
    }, 'M3 6H41V13H38L34 43H10L6 13H3Z'],
    eggs: [90, 42, function (c, l, n) {
      var s = rect(2, 4, 86, 36, '#dcc9a3', 8), i, x, y;
      for (i = 0; i < 12; i++) {
        x = 12 + (i % 6) * 13.2; y = i < 6 ? 14.5 : 29.5;
        s += i < n ? oval(x, y, 5.6, 6, '#fffaf0') : '<circle cx="' + x + '" cy="' + y + '" r="5" fill="#8d7a5a" opacity=".5"/>';
      }
      return s;
    }, 'M10 4H80Q88 4 88 12V32Q88 40 80 40H10Q2 40 2 32V12Q2 4 10 4Z'],
    apple: [30, 32, function (c) {
      return line('M15 8C9 3 2 8 3 17C4 26 10 31 15 28C20 31 26 26 27 17C28 8 21 3 15 8Z', c) + line('M15 8Q15 4 18 2') + line('M16 5Q21 1 24 4Q20 8 16 5Z', '#8cc084') + shine(8, 14, 6);
    }, 'M15 8C9 3 2 8 3 17C4 26 10 31 15 28C20 31 26 26 27 17C28 8 21 3 15 8Z'],
    lemon: [34, 26, function (c) {
      return line('M3 13C6 2 24 2 31 11L33 13L31 15C24 24 6 24 3 13Z', c) + shine(10, 8, 4);
    }, 'M3 13C6 2 24 2 31 11L33 13L31 15C24 24 6 24 3 13Z'],
    carrot: [20, 52, function (c) {
      return line('M10 16V3M10 16L4 6M10 16L16 6', '', ' style="stroke:#4f8f55;stroke-width:4"') + line('M3 16Q10 11 17 16L11 49Q10 51 9 49Z', c) + line('M5 25H10M12 33H15');
    }, 'M3 16Q10 11 17 16L11 49Q10 51 9 49Z'],
    lettuce: [46, 36, function (c) {
      return line('M8 33Q1 30 4 22Q1 14 11 12Q13 3 23 6Q33 2 35 12Q45 13 42 22Q46 30 38 33Z', c) + line('M23 32V16M23 24L15 17M23 27L32 19');
    }, 'M8 33Q1 30 4 22Q1 14 11 12Q13 3 23 6Q33 2 35 12Q45 13 42 22Q46 30 38 33Z'],
    bread: [64, 42, function (c, l) {
      var d = 'M6 18C4 4 22 6 32 6S60 4 58 18L55 21V37Q55 39 52 39H12Q9 39 9 37V21Z';
      return fill(d, c, l, 4, 60, '#fff', true) + line('M22 10V37M34 10V37M46 10V37');
    }, 'M6 18C4 4 22 6 32 6S60 4 58 18L55 21V37Q55 39 52 39H12Q9 39 9 37V21Z'],
    butter: [46, 26, function (c, l) {
      return fill('M4 9L10 4H43V18L37 23H4Z', c, l, 4, 43, '#fff', true) + line('M4 9H37V23M37 9L43 4');
    }, 'M4 9L10 4H43V18L37 23H4Z'],
    cheese: [46, 34, function (c) {
      return line('M3 16L34 4L43 16V30H3Z', c) + line('M3 16H43') + oval(13, 23, 3, 3, '#e8a84c') + oval(29, 25, 2.5, 2.5, '#e8a84c');
    }, 'M3 16L34 4L43 16V30H3Z'],
    leftover: [52, 38, function (c, l) {
      return fill('M6 13H46L43 33Q43 35 40 35H12Q9 35 9 33Z', c, l, 13, 35, GLASS) + rect(3, 6, 46, 8, '#bfeee0', 3);
    }, 'M3 6H49V14H46L43 35H9L6 14H3Z'],
    roll: [34, 36, function () {
      return line('M4 9V28C4 36 30 36 30 28V9Z', '#fff') + oval(17, 9, 13, 5.5, '#fff') + oval(17, 9, 4.5, 2, '#c9a678') + line('M4 19C9 24 25 24 30 19', '', ' style="stroke:#c3cfe0"');
    }, 'M4 9C4 2 30 2 30 9V28C30 36 4 36 4 28Z'],
    towel: [32, 62, function () {
      return line('M4 9V54C4 62 28 62 28 54V9Z', '#fff') + oval(16, 9, 12, 5, '#fff') + oval(16, 9, 4, 2, '#c9a678') + line('M9 22V52M16 24V54M23 22V52', '', ' style="stroke:#c3cfe0"');
    }, 'M4 9C4 2 28 2 28 9V54C28 62 4 62 4 54Z'],
    pump: [40, 66, function (c, l) {
      return line('M20 20V8H31M31 8V12') + rect(14, 17, 12, 8, '#fff', 2) + fill('M9 25H31Q35 29 35 35V58Q35 63 30 63H10Q5 63 5 58V35Q5 29 9 25Z', c, l, 27, 63, GLASS) + shine(11, 37, 18);
    }, 'M14 8H31V25Q35 29 35 35V58Q35 63 30 63H10Q5 63 5 58V35Q5 29 14 25Z'],
    spray: [42, 74, function (c, l) {
      return line('M13 14V5H30L34 11H23V20', '#ffc9a8') + line('M28 14L31 21') + fill('M14 20H25C25 28 36 30 36 40V66Q36 71 31 71H9Q4 71 4 66V40C4 30 14 28 14 20Z', c, l, 24, 71, GLASS) + shine(10, 44, 18);
    }, 'M13 5H30L34 11H25C25 28 36 30 36 40V66Q36 71 31 71H9Q4 71 4 66V40C4 30 14 28 13 5Z'],
    jug: [54, 70, function (c, l) {
      var d = 'M8 18L16 10H30L34 16H44Q50 18 50 26V62Q50 67 45 67H11Q6 67 6 62V22Z';
      return rect(17, 3, 12, 8, '#ff8a80', 2) + fill(d, c, l, 14, 67, '#fff') + line('M37 24H42Q45 25 45 30V38H37Z', PAPER) + rect(13, 40, 24, 15, '#fff', 4);
    }, 'M8 18L16 10V4H30V10L34 16H44Q50 18 50 26V62Q50 67 45 67H11Q6 67 6 62V22Z'],
    tissue: [50, 42, function (c) {
      return line('M18 14Q22 2 27 9Q32 3 33 14', '#fff') + rect(4, 13, 42, 26, c, 5) + oval(25, 14, 11, 3, INK);
    }, 'M4 18Q4 13 9 13H41Q46 13 46 18V34Q46 39 41 39H9Q4 39 4 34Z'],
    sponge: [38, 26, function (c) {
      return rect(3, 10, 32, 13, c, 4) + rect(3, 4, 32, 7, '#8cc084', 3) + '<g fill="' + INK + '" opacity=".35"><circle cx="11" cy="16" r="1.6"/><circle cx="21" cy="19" r="1.4"/><circle cx="28" cy="15" r="1.7"/></g>';
    }, 'M3 8Q3 4 7 4H31Q35 4 35 8V19Q35 23 31 23H7Q3 23 3 19Z'],
    battery: [18, 40, function (c) {
      return rect(6, 2, 6, 5, '#dfe3e8', 1) + rect(3, 7, 12, 31, '#dfe3e8', 3) + rect(3, 20, 12, 18, c, 3);
    }, 'M6 2H12V7H15V38H3V7H6Z'],
    bulb: [30, 44, function (c) {
      return line('M15 3C6 3 2 10 4 17C6 23 10 24 10 30H20C20 24 24 23 26 17C28 10 24 3 15 3Z', c) + rect(10, 30, 10, 10, '#dfe3e8', 2) + line('M10 35H20M12 17L15 22L18 17');
    }, 'M15 3C6 3 2 10 4 17C6 23 10 24 10 30V40H20V30C20 24 24 23 26 17C28 10 24 3 15 3Z'],
    tape: [42, 42, function (c) {
      return oval(21, 21, 17, 17, c) + oval(21, 21, 8, 8, PAPER) + line('M34 32L40 39H30', c);
    }, 'M21 4A17 17 0 1 0 21 38A17 17 0 1 0 21 4Z'],
    hammer: [46, 58, function () {
      return line('M20 18H27L29 53Q29 56 25 56H22Q18 56 18 53Z', '#c98f5a') + line('M6 8Q6 5 9 5H34Q40 6 43 15Q37 13 34 18H9Q6 18 6 15Z', '#b9c0ca');
    }, 'M6 8Q6 5 9 5H34Q40 6 43 15Q37 13 34 18H27L29 56H18L20 18H9Q6 18 6 15Z'],
    flashlight: [26, 58, function (c) {
      return line('M4 5H22V17L18 24V52Q18 55 15 55H11Q8 55 8 52V24L4 17Z', c) + line('M4 12H22') + rect(11, 28, 4, 8, '#ffd166', 2);
    }, 'M4 5H22V17L18 24V55H8V24L4 17Z'],
    toolbox: [72, 48, function (c) {
      return line('M24 15V7Q24 4 28 4H44Q48 4 48 7V15') + rect(4, 14, 64, 31, c, 5) + line('M4 25H68') + rect(30, 21, 12, 9, '#ffd166', 2);
    }, 'M4 19Q4 14 9 14H63Q68 14 68 19V40Q68 45 63 45H9Q4 45 4 40Z'],
    firstaid: [54, 44, function () {
      return line('M20 10V6Q20 3 23 3H31Q34 3 34 6V10') + rect(4, 10, 46, 31, '#4f9a68', 6) + line('M23 17H31V22H36V30H31V35H23V30H18V22H23Z', '#fff');
    }, 'M4 16Q4 10 10 10H44Q50 10 50 16V35Q50 41 44 41H10Q4 41 4 35Z']
  };

  function sprite(shape, o) {
    o = o || {};
    var s = SHAPES[shape] || SHAPES.box, w = s[0], h = s[1], k = o.scale || 1;
    var body = o.ghost
      ? '<path d="' + s[3] + '" fill="#fff" fill-opacity=".35" stroke="' + INK + '" stroke-opacity=".45" stroke-width="2" stroke-dasharray="4 4" stroke-linejoin="round"/>'
      : s[2](o.color || '#ffc9a8', o.level == null ? 1 : o.level, o.count || 0);
    return '<svg class="spr" viewBox="0 0 ' + w + ' ' + h + '" width="' + Math.round(w * k) + '" height="' + Math.round(h * k) + '" aria-hidden="true">' + body + '</svg>';
  }

  root.Sprites = { sprite: sprite, shapes: Object.keys(SHAPES), size: function (s) { return SHAPES[s] ? [SHAPES[s][0], SHAPES[s][1]] : [48, 72]; } };
})(window);
