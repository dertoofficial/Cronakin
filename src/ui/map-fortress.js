export const kingdoms = [
  { flags: '#3b79e4', light: '#aee5ff', dark: '#1c3268', roof: '#284898', terrace: '#699dd5', paving: ['#accbd6', '#b4d2dc', '#bdd7de'] },
  { flags: '#ef5244', light: '#ffb98a', dark: '#702839', roof: '#ac3042', terrace: '#dc7163', paving: ['#e2b4a2', '#e8bcac', '#efc8b5'] },
];

const stone = ['#fff4d6', '#e9cbb0', '#a28480'];
const cap = ['#fff6df', '#f4d4a8', '#986862'];
const slate = ['#887c83', '#736975', '#474663'];
const fineStone = ['#e6decb', '#d5b7a5', '#867784'];

export function fortresses({ polygon, ellipse, ground, project, prism }) {
  function flag(x, y, theme, height, length = 18) {
    const [a, b] = project(x, y, height);
    polygon('#583d42', [[a - 1, b], [a + 1, b], [a + 1, b + 21], [a - 1, b + 21]]);
    polygon(theme.dark, [[a + 1, b], [a + length, b + 2], [a + length - 5, b + 7], [a + length, b + 12], [a + 1, b + 10]]);
    polygon(theme.flags, [[a + 1, b], [a + length, b + 2], [a + length - 6, b + 6], [a + length - 2, b + 10], [a + 1, b + 8]]);
    polygon(theme.light, [[a + 1, b], [a + length, b + 2], [a + length - 4, b + 3], [a + 1, b + 2]]);
    polygon('#fff3bf', [[a + 4, b + 3], [a + 7, b + 4], [a + 7, b + 7], [a + 4, b + 6]]);
    ellipse('#ffd168', a, b - 1, 1.8, 1.8);
  }

  function shield(x, y, z, theme) {
    const face = (offset, drop) => project(x + offset, y, z - drop);
    polygon(theme.dark, [face(-.2, 0), face(.2, 0), face(.2, 11), face(0, 15), face(-.2, 11)]);
    polygon(theme.flags, [face(-.17, 0), face(.17, 0), face(.17, 10), face(0, 13), face(-.17, 10)]);
    polygon('#ffd672', [face(-.21, -1), face(.21, -1), face(.21, 1), face(-.21, 1)]);
    polygon('#fff6d5', [face(0, 3), face(.075, 6), face(0, 9), face(-.075, 6)]);
  }

  function arch(x, y, width, low, high, color) {
    const face = (u, h) => project(x + u * width, y, h);
    polygon(color, [face(-1, low), face(1, low), face(1, high - 3),
      face(.48, high - .5), face(0, high), face(-.5, high - .5), face(-1, high - 3)]);
  }

  // The top of each post is still the climb target, so keep battlements
  // and arched gateways clear of a purchased shooting platform.
  function wall(x, y, theme, gate, post) {
    prism(x - .5, y - .45, 1, .86, 4, slate);
    prism(x - .5, y - .38, 1, .71, 14, fineStone, 4);
    for (const [offset, z] of [[-.05, 4], [.31, 9]]) {
      polygon('#7969796e', [project(x + offset, y + .33, z), project(x + offset + .028, y + .33, z),
        project(x + offset + .028, y + .33, z + 4), project(x + offset, y + .33, z + 4)]);
    }
    prism(x - .5, y - .4, 1, .77, 15.6, stone, 13);
    for (const dx of [-.43, .07]) prism(x + dx, y - .35, .29, .27, 20, stone, 15);
    if (post) {
      // A low arch leaves the middle ladder unobstructed.
      if (gate) {
        arch(x, y + .33, .33, 0, 14, '#aa7860');
        arch(x, y + .34, .26, 0, 12, '#473342');
      }
      return;
    }
    if (gate) {
      prism(x - .5, y - .42, 1, .85, 23, stone);
      prism(x - .53, y - .44, 1.06, .9, 26, cap, 22);
      prism(x - .5, y - .4, 1, .8, 28, [theme.flags, theme.roof, theme.dark], 26);
      arch(x, y + .43, .33, 0, 20, '#aa7860');
      arch(x, y + .433, .255, .5, 17, '#473342');
      for (const dx of [-.18, -.06, .06, .18]) polygon('#97603e', [
        project(x + dx, y + .44, .5), project(x + dx + .042, y + .44, .5),
        project(x + dx + .042, y + .44, 14), project(x + dx, y + .44, 14)]);
      polygon('#ffc778', [project(x - .23, y + .44, 7), project(x + .23, y + .44, 7),
        project(x + .23, y + .44, 9), project(x - .23, y + .44, 9)]);
      flag(x, y, theme, 49, 21);
      return;
    }
    const column = Math.floor(x);
    if (column % 5 === 2) shield(x, y + .38, 15, theme);
    if (column === 0 || column === 19) {
      prism(x - .46, y - .46, .92, .92, 18, stone);
      prism(x - .52, y - .52, 1.04, 1.04, 21, slate, 17);
      for (const u of [-.48, .19]) for (const v of [-.48, .19]) prism(x + u, y + v, .28, .28, 25, stone, 21);
      shield(x, y + .53, 20, theme);
    }
  }

  function terrace(x, y, theme) {
    prism(x - 1.47, y - 1.47, 2.94, 2.94, 4, slate);
    prism(x - 1.4, y - 1.4, 2.8, 2.8, 6, cap, 4);
    polygon(theme.terrace, ground(x - 1.3, y - 1.3, 2.6, 2.6, 6));
    for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) {
      polygon('#ffffec77', ground(x + u - .42, y + v - .42, .84, .84, 6));
    }
    polygon('#ffd979', ground(x - .45, y - 1.36, .9, 2.72, 6));
    polygon(theme.roof, ground(x - .37, y - 1.36, .74, 2.72, 6));
    polygon(theme.flags, ground(x - .3, y - 1.36, .6, 2.72, 6));
  }

  function tower(x, y, theme, type) {
    const high = type === 'keep';
    const house = type === 'house';
    const z = high ? 36 : house ? 13 : 24;
    const r = high ? .37 : house ? .29 : .3;
    const block = (radius, bottom, top, material) => prism(x - radius, y - radius, 2 * radius, 2 * radius, top, material, bottom);
    block(r + .06, 0, house ? 4 : 9, slate);
    block(r, house ? 4 : 9, z, stone);
    arch(x, y + r, house ? .085 : .066, z - 10, z - 3, '#563e4a');
    if (!house) {
      const face = (offset, height) => project(x + r, y + offset, height);
      polygon('#54445a', [face(-.04, z - 10), face(.065, z - 10), face(.065, z - 4), face(0, z - 3), face(-.04, z - 4)]);
      block(r + .04, z - 2, z + 1, cap);
      if (high) shield(x, y + r + .04, z - 2, theme);
    }
    block(r + .075, z + 1, z + 3, [theme.flags, theme.roof, theme.dark]);
    const roof = ground(x - r - .1, y - r - .1, r * 2 + .2, r * 2 + .2, z + 3);
    const tip = project(x, y, z + (high ? 30 : house ? 14 : 22));
    polygon(theme.roof, [roof[1], roof[2], tip]);
    polygon(theme.flags, [roof[3], roof[2], tip]);
    polygon(theme.light, [roof[3], project(x - r + .04, y + r + .1, z + 3), tip]);
    polygon('#160c432e', [roof[2], project(x + r + .1, y + r - .19, z + 3), tip]);
    if (high) flag(x, y, theme, z + 48, 24);
    if (!house) ellipse('#ffd675', tip[0], tip[1], 1.9, 1.9);
  }

  function throne(x, y, theme) {
    const [sx, sy] = project(x, y);
    prism(x - .46, y - .46, .92, .92, 9, ['#f6cd74', '#85503e', '#673749'], 6);
    prism(x - .35, y - .35, .7, .7, 12, ['#fff2a3', '#d58839', '#a65335'], 9);
    prism(x - .27, y - .27, .54, .54, 15, [theme.flags, theme.roof, theme.dark], 12);
    const crown = (points, color) => polygon(color, points.map(([dx, dy]) => [sx + dx, sy + dy]));
    crown([[-14, -29], [-6, -24], [0, -33], [6, -24], [14, -29], [10, -13], [-10, -13]], '#824339');
    crown([[-12, -27], [-5, -22], [0, -30], [5, -22], [12, -27], [9, -15], [-9, -15]], '#ffb62e');
    crown([[-11, -26], [-4, -21], [0, -29], [0, -17], [-9, -17]], '#ffdf54');
    crown([[-9, -17], [9, -17], [9, -15], [-9, -15]], '#fff7b8');
    crown([[0, -24], [2, -21], [0, -18], [-2, -21]], theme.dark);
    for (const [dx, dy] of [[-12, -27], [0, -31], [12, -27]]) ellipse('#fff2a1', sx + dx, sy + dy, 2, 2);
  }
  return { wall, terrace, tower, throne };
}
