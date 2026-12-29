import { size } from '../map/board.js';

// The playing surface ends at the rim. Its exposed cliff faces, surf and
// offshore stones stay below that plane, even from the reverse perspective.
export function drawCoast({ polygon, ellipse, project, random }) {
  const ripple = (x, y, w, color) => polygon(color, [
    [x - w, y], [x - w * .3, y - 1.2], [x + w, y], [x + w * .7, y + 1], [x - w * .7, y + 1],
  ]);

  for (let i = 0; i < 92; i++) {
    const x = 28 + random() * 1064;
    const y = 25 + random() * 670;
    const w = 5 + random() * 13;
    ripple(x, y, w, i % 4 ? '#749fdf4a' : '#20396847');
    if (i % 3 === 0) ripple(x + w * .45, y + 4, w * .4, '#80b4e441');
  }

  function skerry(x, y, w, h) {
    ellipse('#22396184', x + w * .45, y + 3, w * 1.25, w * .32);
    ellipse('#588eae', x, y + 2, w * 1.3, w * .32);
    polygon('#27395b', [[x - w, y], [x - .45 * w, y - h], [x + .28 * w, y - .88 * h],
      [x + w, y], [x + .35 * w, y + .31 * w], [x - .57 * w, y + .26 * w]]);
    polygon('#697296', [[x - w, y], [x - .45 * w, y - h], [x + .28 * w, y - .88 * h],
      [x + w, y], [x + .37 * w, y + .2 * w], [x, y - .57 * h], [x - .28 * w, y + .21 * w]]);
    polygon('#a5a2ad', [[x - .45 * w, y - h], [x + .28 * w, y - .88 * h],
      [x + .03 * w, y - .51 * h], [x - .68 * w, y - .53 * h]]);
    ripple(x - 2, y + .32 * w, w * .86, '#9adeea');
  }
  for (const [x, y, width] of [[127, 240, 11], [142, 580, 14], [320, 620, 9], [940, 128, 16], [972, 562, 12]]) {
    skerry(x, y, width, width * .97);
    skerry(x + 1.48 * width, y + 6, width * .47, width * .36);
  }

  // Irregular bands of shallow water. Keep the tips inside the canvas so
  // their silhouette doesn't show a rectangular cutoff during a pan.
  const edges = [
    (t, r) => project(size + r, t * (size + 2 * r) - r, -40),
    (t, r) => project((1 - t) * (size + 2 * r) - r, size + r, -40),
    (t, r) => project(-r, (1 - t) * (size + 2 * r) - r, -40),
    (t, r) => project(t * (size + 2 * r) - r, -r, -40),
  ];
  for (const [radius, color] of [[.63, '#295281'], [.51, '#347698'], [.36, '#419eaf'], [.23, '#65c6c4'], [.11, '#b0e7d1']]) {
    const ring = [];
    for (const edge of edges) {
      for (let i = 0; i < 42; i++) {
        const r = radius + (i ? random() * .135 - .065 : 0);
        ring.push(edge(i / 42, r));
      }
    }
    polygon(color, ring);
  }

  const strata = [
    ['#655368', '#81606e', '#936a6b', '#715669'],
    ['#a17068', '#b37d69', '#c18a6d', '#a46c62'],
  ];
  for (const side of [0, 1]) {
    const rock = strata[side];
    const point = side === 0 ? i => project(size, i) : i => project(i, size);
    const [a, b] = point(0), [c, d] = point(size);
    polygon(side ? '#83535b' : '#493f59', [[a, b], [c, d], [c, d + 40], [a, b + 40]]);
    let i = 0;
    let split = 19;
    while (i < size) {
      const end = Math.min(size, i + .38 + .78 * random());
      const [x, y] = point(i), [u, v] = point(end);
      const next = 11 + random() * 16;
      const foot = 37 + random() * 4;
      const top = rock[Math.floor(random() * rock.length)];
      const low = side ? '#82515a' : '#48405b';
      polygon(top, [[x, y], [u, v], [u, v + next], [x, y + split]], top);
      const mid = x + (u - x) * .32;
      polygon('#ffe0a12e', [[x, y], [mid, y + (v - y) * .32], [x, y + split - 1]]);
      polygon(low, [[x, y + split - 1], [u, v + next - 1], [u, v + foot], [x, y + 40]], low);
      polygon(side ? '#a16658' : '#655166', [[x, y + split], [u, v + next], [mid, y + 34], [x, y + 39]]);
      polygon('#2f485e91', [[x, y + 30], [u, v + foot - 6], [u, v + foot], [x, y + 40]]);
      polygon(side ? '#e1ac7f' : '#b58976', [[x, y], [u, v], [u, v + 5], [x, y + 8]]);
      polygon(side ? '#73924c' : '#497356', [[x, y], [u, v], [u, v + 3], [x, y + 4.5]]);
      if (random() > .69) {
        const plant = 7 + random() * 12;
        polygon(side ? '#506b45' : '#335850', [[x, y], [mid, y + 3], [x + 1, y + plant], [x - 2, y + plant * .74]]);
        polygon('#95b756', [[x - 2, y + 2], [x + 4, y + 3], [x + 1, y + plant * .57], [x - 2, y + 6]]);
      }
      if (random() > .32) ripple(u, v + 42, 3 + random() * 7, '#d7f6df');
      i = end;
      split = next;
    }
  }
}
