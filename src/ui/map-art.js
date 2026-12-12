import { isMine, isWallPost, kingdomOwner, size, thrones, wallOwner } from '../map/board.js';

export const view = { width: 1120, height: 720, halfWidth: 26, halfHeight: 14 };
export const wallDeckHeight = 20;
const origin = { x: view.width / 2, y: 68 };
const projectView = (x, y, z = 0) => [
  origin.x + (x - y) * view.halfWidth,
  origin.y + (x + y) * view.halfHeight - z,
];

// The northern kingdom sees the board from its own end. Network and game
// commands keep their world coordinates regardless of the camera.
let oppositeView = false;
export function setMapPerspective(owner) {
  const next = owner === 0;
  if (next === oppositeView) return false;
  oppositeView = next;
  return true;
}
export const viewCell = ({ x, y }) => oppositeView ? { x: size - 1 - x, y: size - 1 - y } : { x, y };
export const project = (x, y, z = 0) => oppositeView ? projectView(size - x, size - y, z) : projectView(x, y, z);

export function unproject(screenX, screenY) {
  const diagonal = (screenX - origin.x) / view.halfWidth;
  const depth = (screenY - origin.y) / view.halfHeight;
  return viewCell({ x: Math.floor((depth + diagonal) / 2), y: Math.floor((depth - diagonal) / 2) });
}

const blue = { flags: '#579bdb', light: '#dcebf8', terrace: '#a4bdcf', dark: '#486988', roof: '#32638f' };
const red = { flags: '#e17966', light: '#f3e5e2', terrace: '#d1a1a1', dark: '#935e61', roof: '#b55350' };
const turf = ['#92ad68', '#97b26e', '#9ab673', '#96b071', '#93af6a', '#99b470'];
const grounds = {
  earth: turf, desert: ['#cea36a', '#d8ae72', '#d6a96a'],
  tundra: ['#afc5c5', '#bbcdca', '#b4c8c8'],
  swamp: ['#788e69', '#809570', '#839873'],
};

export function paintMap(canvas, walls, ore, terrain, postOwners = [false, false]) {
  // Paint in camera space so cliffs, flags, ladders and roofs remain upright
  // and are occluded in depth order. Only game locations change orientation.
  const project = projectView;
  if (oppositeView && terrain) terrain = terrain.slice().reverse();
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / view.width, 0, 0, canvas.height / view.height, 0, 0);
  const polygon = (color, points, edge = null) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.closePath();
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  };
  const ground = (x, y, w, h, z = 0) => [
    project(x, y, z), project(x + w, y, z), project(x + w, y + h, z), project(x, y + h, z),
  ];
  const ellipse = (color, x, y, rx, ry) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  let seed = 2861;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  ctx.clearRect(0, 0, view.width, view.height);
  for (let i = 0; i < 55; i++) {
    const x = random() * 1120;
    const y = random() * 720;
    const w = 8 + random() * 21;
    polygon(i % 2 ? '#eaf5ff4d' : '#15457539', [[x, y], [x + w, y],
      [x + w - 3, y + 2], [x + 2, y + 2]]);
  }
  for (const [x, y, radius] of [[110, 519, 13], [920, 114, 20], [1007, 132, 11], [176, 619, 18], [947, 578, 22]]) {
    ellipse('#bdd8ff59', x, y + 7, radius * 1.34, radius * .53);
    polygon('#7082b1', [[x - radius, y + 4], [x - radius * .47, y - radius * .43],
      [x + radius * .17, y - radius * .53], [x + radius, y + 4], [x + 2, y + radius * .39]]);
    polygon('#a2b6da', [[x - radius, y + 4], [x - radius * .47, y - radius * .43],
      [x + radius * .17, y - radius * .53], [x + 2, y + radius * .39]]);
  }
  polygon('#6998ed67', ground(-.46, -.46, size + .92, size + .92, -59));
  polygon('#b4cfff63', ground(-.33, -.33, size + .66, size + .66, -49));
  const [north, east, south, west] = ground(0, 0, size, size);
  for (const [point, ledge, colors, base] of [
    [i => project(size, i), '#b99c75', ['#8b695a', '#a27c63', '#ae856a'], '#719389'],
    [i => project(i, size), '#e2c496', ['#b89570', '#c8a37d', '#d4ae83'], '#83a18f'],
  ]) {
    let depth = 46;
    const bottom = 48;
    for (let i = 0; i < size; i++) {
      const [x, y] = point(i);
      const [nx, ny] = point(i + 1);
      const next = i + 1 === size ? bottom : 42 + Math.round(random() * 10);
      const color = colors[Math.floor(random() * colors.length)];
      polygon(color, [[x, y], [nx, ny], [nx, ny + next], [x, y + depth]], color);
      polygon(ledge, [[x, y], [nx, ny], [nx, ny + 7], [x, y + 9]], ledge);
      polygon(base, [[x, y + depth - 8], [nx, ny + next - 6], [nx, ny + next], [x, y + depth]], base);
      polygon('#4e514036', [[x, y + 15], [nx, ny + 21], [nx, ny + 24], [x, y + 18]]);
      depth = next;
    }
  }
  polygon(turf[0], [north, east, south, west]);

  const hash = (x, y) => ((x * 761 + y * 1093 + x * y * 223) % 109) / 109;
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const owner = kingdomOwner(viewCell({ x, y }));
      const color = owner === 0 ? ['#a7c6dc', '#b0ccdf', '#a7bfd2'][Math.floor(hash(x, y) * 3)]
        : owner === 1 ? ['#d2b7b7', '#c9aeb1', '#d9bfbd'][Math.floor(hash(x, y) * 3)]
        : terrain?.[y * size + x]
          ? grounds[terrain[y * size + x].biome][Math.floor(hash(x, y) * grounds[terrain[y * size + x].biome].length)]
          : turf[Math.floor(hash(x, y) * turf.length)];
      polygon(color, ground(x, y, 1, 1), color);
      const tile = terrain?.[y * size + x];
      const grain = hash(y + 1, x + 1);
      const [sx, sy] = project(x + .34 + grain * .31, y + .58);
      // Decorative marks use visible biome and coordinates only; hidden water stays hidden.
      if (tile && !tile.feature && grain > .56) {
        if (tile.biome === 'desert' || tile.biome === 'tundra') {
          const sand = tile.biome === 'desert';
          polygon(sand ? '#bb885b' : '#96b1b5', [[sx - 9, sy + 2], [sx - 2, sy],
            [sx + 6, sy + 1], [sx + 10, sy], [sx + 6, sy + 3], [sx - 1, sy + 2]]);
          polygon(sand ? '#edc691' : '#d3e1dc', [[sx - 4, sy], [sx, sy - 2],
            [sx + 7, sy], [sx + 4, sy + 1]]);
        } else {
          const reeds = tile.biome === 'swamp';
          const h = reeds ? 5 : 3;
          polygon(reeds ? '#5e7962' : '#779759', [[sx - 4, sy - h], [sx, sy - 1],
            [sx + 2, sy - h - 1], [sx + 2, sy - 1], [sx + 5, sy - 3],
            [sx + 2, sy + 2], [sx - 2, sy + 1]]);
          ctx.fillStyle = reeds ? '#a8aa79' : '#c5ca83';
          ctx.fillRect(sx + 4, sy + 1, 3, 1.5);
        }
      } else if (owner !== null && grain > .66) {
        polygon(owner === 0 ? '#7797ab4d' : '#ab89854d', ground(x + .15, y + .22, .32, .045));
        polygon(owner === 0 ? '#d4e3e48a' : '#e9cec18a', ground(x + .15, y + .27, .28, .035));
      }
    }
  }
  const light = ctx.createLinearGradient(300, 135, 830, 590);
  light.addColorStop(0, '#fff4b745');
  light.addColorStop(.55, '#fff4b700');
  light.addColorStop(1, '#28585334');
  polygon(light, [north, east, south, west]);

  const road = (y) => 9.4 + 2.15 * Math.sin((y - 4) * .51);
  for (const [width, color] of [[.84, '#948977'], [.67, '#b4a997']]) {
    const left = [], right = [];
    for (let i = 0; i <= 48; i++) {
      const y = 3.6 + i * .265;
      left.push(project(road(y) - width, y));
      right.push(project(road(y) + width, y));
    }
    polygon(color, [...left, ...right.reverse()], color);
  }
  for (let i = 0; i < 35; i++) {
    const y = 4.9 + random() * 10;
    const x = road(y) - .52 + random() * 1.04;
    polygon(i % 2 ? '#9e9384' : '#d2c4a7', ground(x, y, .11 + random() * .11, .1));
  }

  ctx.beginPath();
  for (let edge = 1; edge < size; edge++) {
    ctx.moveTo(...project(edge, 0));
    ctx.lineTo(...project(edge, size));
    ctx.moveTo(...project(0, edge));
    ctx.lineTo(...project(size, edge));
  }
  ctx.strokeStyle = '#344c5135';
  ctx.lineWidth = .8;
  ctx.stroke();

  function prism(x, y, w, h, height, colors, baseHeight = 0) {
    const top = ground(x, y, w, h, height);
    const base = ground(x, y, w, h, baseHeight);
    polygon(colors[2], [top[1], top[2], base[2], base[1]]);
    polygon(colors[1], [top[2], top[3], base[3], base[2]]);
    polygon(colors[0], top);
  }

  function archerPost(x, y, theme) {
    const z = wallDeckHeight;
    const timber = ['#d0ad7e', '#946f54', '#624b40'];
    // A projecting timber deck leaves the stone wall visible below the firing position.
    prism(x - .51, y - .48, 1.02, .94, z, timber, z - 4);
    for (const dx of [-.29, -.08, .13, .34]) {
      polygon('#ae8966', ground(x + dx, y - .44, .025, .85, z));
    }
    for (const dx of [-.45, .37]) {
      prism(x + dx, y - .42, .09, .1, z + 7, timber, z);
    }
    prism(x - .44, y - .42, .88, .08, z + 6, timber, z + 4);

    // Faction pennon on the front face; the centre of the deck stays clear for the archer.
    const face = y + .465;
    polygon(theme.dark, [project(x + .17, face, z - 1), project(x + .43, face, z - 1),
      project(x + .43, face, 8), project(x + .3, face, 5), project(x + .17, face, 8)]);
    polygon(theme.flags, [project(x + .19, face, z - 1), project(x + .4, face, z - 1),
      project(x + .4, face, 9), project(x + .3, face, 7), project(x + .19, face, 9)]);

    const ladder = (dx, height) => project(x + dx, face + .14 * (1 - height / z), height);
    for (const dx of [-.4, -.12]) {
      polygon('#5f493a', [ladder(dx, 0), ladder(dx + .057, 0),
        ladder(dx + .057, z + 1), ladder(dx, z + 1)]);
    }
    for (const height of [4, 9, 14, 19]) {
      polygon('#dbba88', [ladder(-.39, height), ladder(-.07, height),
        ladder(-.07, height + 1.8), ladder(-.39, height + 1.8)]);
    }
  }

  function pennant(x, y, theme, height) {
    const [sx, sy] = project(x, y, height);
    polygon('#7d6946', [[sx, sy], [sx + 2, sy + 1], [sx + 2, sy + 20], [sx, sy + 19]]);
    polygon(theme.flags, [[sx + 2, sy + 1], [sx + 18, sy + 4], [sx + 13, sy + 10], [sx + 2, sy + 7]]);
    polygon(theme.light, [[sx + 2, sy + 1], [sx + 18, sy + 4], [sx + 17, sy + 5], [sx + 2, sy + 3]]);
  }

  function spire(x, y, height, r, colors) {
    const [sx, sy] = project(x, y);
    ellipse('#3c6c464a', sx + 6, sy + 2, r * 1.1, r * .35);
    polygon('#795943', [[sx - 2, sy + 2], [sx + 4, sy + 3], [sx + 4, sy - 11], [sx - 2, sy - 12]]);
    const apex = [sx - r * .09, sy - height];
    const brim = [sx, sy - 4];
    polygon(colors[0], [apex, [sx - r, sy - 10], brim]);
    polygon(colors[1], [apex, brim, [sx + r, sy - 10]]);
    polygon(colors[2], [apex, [sx - r, sy - 10], [sx - r * .24, sy - height * .6]]);
    polygon('#2e695044', [[sx + r * .48, sy - 18], brim, [sx + r, sy - 10]]);
  }

  const oreCells = new Set(ore.map(viewCell).map(({ x, y }) => y * size + x));
  const groves = [[2.5, 6.4], [4.0, 9.4], [3.9, 13], [6, 14.5],
    [14.4, 5.7], [17.1, 7.4], [15.2, 10.1], [17.5, 13.1], [12.9, 14.1]];
  const props = [];
  for (const [x, y] of terrain ? [] : groves) {
    for (let i = 0; i < 6; i++) {
      props.push({ x: x + random() * 2 - 1, y: y + random() * 1.6 - .8, type: 'tree',
        h: 16 + random() * 17, r: 6 + random() * 7 });
    }
  }
  for (let i = 0; i < (terrain ? 0 : 65); i++) {
    const y = 5 + random() * 10;
    const x = .4 + random() * 19.2;
    if (Math.abs(road(y) - x) > 1.45) props.push({ x, y, type: i % 5 ? 'flowers' : 'rock' });
  }
  terrain?.forEach((tile, key) => {
    if (!tile?.feature) return;
    const x = key % size + .5;
    const y = Math.floor(key / size) + .5;
    const variation = hash(x + .5, y + 1.5);
    props.push({ x, y, biome: tile.biome, type: tile.feature, h: 20 + variation * 8, r: 9 + variation * 3 });
  });

  for (const [owner, theme] of [blue, red].entries()) {
    const { x, y } = viewCell(thrones[owner]);
    prism(x - .98, y - .98, 2.96, 2.96, 4, [theme.dark, '#b59373', '#826c60']);
    prism(x - .86, y - .86, 2.72, 2.72, 6, [theme.light, '#e6ceac', '#a67f65']);
    polygon(theme.terrace, ground(x - .74, y - .74, 2.48, 2.48, 6));
    polygon(theme.flags, ground(x + .15, y - .74, .7, 2.48, 6));
    props.push({ x: x + .5, y: y + .5, type: 'throne', theme });
    for (const dx of [-.51, 1.3]) {
      for (const dy of [-.48, 1.34]) {
        props.push({ x: x + dx + .18, y: y + dy + .18, type: 'tower', theme });
      }
    }
    for (const x of [5.4, 13.1, 17.7]) {
      const y = owner === 0 ? 1.05 + (x % 1) : 18.4 - (x % 1);
      props.push({ x: oppositeView ? size - x : x, y: oppositeView ? size - y : y, type: 'house', theme });
    }
  }

  for (let y = 0; y < size; y++) {
    const castle = wallOwner(viewCell({ x: 0, y }));
    for (let x = 0; x < size; x++) {
      const worldCell = viewCell({ x, y });
      const owner = kingdomOwner(worldCell);
      if (castle !== null && walls[castle] > 0) {
        const route = Math.floor(road(y + .55));
        props.push({ x: x + .5, y: y + .55, type: x === route ? 'gate' : 'wall',
          post: postOwners[castle] && isWallPost(worldCell), theme: castle === 0 ? blue : red });
      } else if (castle !== null && x % 3 !== 2) {
        props.push({ x: x + .5, y: y + .52, type: 'rubble' });
      }
      if (owner !== null && isMine(worldCell, owner)) {
        prism(x + .09, y + .09, .82, .82, 3, ['#ad8d62', '#725b43', '#8a6e50']);
        for (const plank of [.28, .52, .75]) {
          polygon('#6c523b70', ground(x + .11, y + plank, .78, .027, 3));
        }
        props.push({ x: x + .5, y: y + .5, type: 'mine' });
      }
      if (oreCells.has(y * size + x)) props.push({ x: x + .5, y: y + .5, type: 'ore' });
    }
  }

  props.sort((a, b) => a.x + a.y - b.x - b.y);
  for (const { x, y, type } of props) {
    if (type === 'tree') {
      polygon('#2f634a33', [project(x - .1, y + .1), project(x + .7, y + .1),
        project(x + .78, y + .33), project(x + .14, y + .29)]);
    } else if (type === 'tower' || type === 'house' || type === 'gate') {
      polygon('#524f4638', ground(x - .13, y - .13, type === 'gate' ? 1.15 : .76, .65));
    }
  }
  for (const { x, y, type, biome, theme, h, r, post } of props) {
    const [sx, sy] = project(x, y);
    if (type === 'tree') {
      const colors = biome === 'tundra' ? ['#83a79c', '#597e78', '#ceddd1']
        : biome === 'swamp' ? ['#6c916b', '#516f58', '#9eac78']
        : Math.floor(x * 10) % 3 ? ['#589075', '#3d715d', '#82ad81'] : ['#759950', '#567d49', '#a2b76d'];
      spire(x, y, h, r, colors);
    } else if (type === 'flowers') {
      polygon('#6da15e', [[sx - 3, sy + 2], [sx, sy - 3], [sx + 2, sy + 1]]);
      ellipse(x % 1 > .5 ? '#fff1b1' : '#e6f1c2', sx + 3, sy - 2, 1.5, 1.4);
    } else if (type === 'mountain') {
      polygon('#a4a7ab', [[sx - 23, sy + 7], [sx - 5, sy - 36], [sx + 4, sy + 13]]);
      polygon('#7a8189', [[sx - 5, sy - 36], [sx + 18, sy + 4], [sx + 4, sy + 13]]);
      polygon('#d0d1ca', [[sx - 11, sy - 22], [sx - 5, sy - 36], [sx + 4, sy - 20], [sx - 3, sy - 24]]);
    } else if (type === 'rock' || type === 'rubble') {
      const r = type === 'rock' ? .22 : .12;
      prism(x - r, y - r, r * 2, r * 2, type === 'rock' ? 9 : 4, ['#c8c0a0', '#9b977c', '#7e856e']);
    } else if (type === 'mine') {
      polygon('#563c31', [[sx - 8, sy + 2], [sx - 6, sy + 4], [sx + 5, sy - 7], [sx + 3, sy - 9]]);
      polygon('#3a4148', [[sx - 8, sy - 9], [sx - 5, sy - 13], [sx + 4, sy - 12],
        [sx + 9, sy - 5], [sx + 4, sy - 6], [sx + 1, sy - 9]]);
      polygon('#d5d4c0', [[sx - 7, sy - 10], [sx - 5, sy - 12], [sx + 3, sy - 11],
        [sx + 7, sy - 7], [sx + 2, sy - 10]]);
    } else if (type === 'ore') {
      // Amethyst grows from a dark seam; the same plum family marks mana in the HUD.
      ellipse('#50475755', sx + 2, sy + 2, 14, 5);
      polygon('#625366', [[sx - 13, sy + 1], [sx - 7, sy - 5], [sx + 8, sy - 4],
        [sx + 13, sy + 1], [sx + 4, sy + 6], [sx - 8, sy + 4]]);
      for (const [dx, dy, height, width] of [[-6, 1, 11, 4], [1, 0, 18, 5], [7, 3, 9, 3]]) {
        const cx = sx + dx, cy = sy + dy;
        polygon('#74577e', [[cx - width, cy], [cx - width, cy - height + 5],
          [cx + 1, cy - height], [cx + width, cy - height + 5], [cx + width, cy], [cx, cy + 2]]);
        polygon('#ab89ae', [[cx - width, cy], [cx - width, cy - height + 5],
          [cx + 1, cy - height], [cx, cy - height + 6], [cx, cy + 1]]);
        polygon('#d4bace', [[cx - width, cy - height + 5], [cx + 1, cy - height],
          [cx + width, cy - height + 5], [cx, cy - height + 4]]);
      }
    } else if (type === 'wall' || type === 'gate') {
      prism(x - .5, y - .43, 1, .73, 5, ['#b1becb', '#8797a6', '#647688']);
      prism(x - .5, y - .35, 1, .58, 13, ['#dae4ec', '#a2b0bc', '#768997']);
      prism(x - .4, y - .31, .24, .19, 18, ['#edf2f7', '#acbccb', '#8596a7']);
      prism(x + .09, y - .31, .24, .19, 18, ['#edf2f7', '#acbccb', '#8596a7']);
      if (type === 'gate') {
        prism(x - .49, y - .36, .98, .7, 21, [theme.light, '#b1bac3', '#7c8c9a']);
        prism(x - .56, y - .43, 1.12, .18, 24, [theme.flags, theme.dark, theme.roof]);
        const door = y + .35;
        polygon('#725f53', [project(x - .22, door), project(x + .24, door),
          project(x + .24, door, 11), project(x + .15, door, 16),
          project(x - .12, door, 16), project(x - .22, door, 11)]);
        polygon('#f6d494', [project(x - .15, door, 2), project(x - .11, door, 2),
          project(x - .11, door, 12), project(x - .15, door, 12)]);
        pennant(x + .22, y - .14, theme, 45);
      }
      if (Math.floor(x) % 5 === 2) {
        const [fx, fy] = project(x, y + .32, 10);
        polygon(theme.flags, [[fx - 5, fy - 2], [fx + 5, fy + 2], [fx + 5, fy + 12], [fx, fy + 14], [fx - 5, fy + 10]]);
      }
      if (post) archerPost(x, y - .05, theme);
    } else if (type === 'tower' || type === 'house') {
      const width = type === 'tower' ? .52 : .7;
      const height = type === 'tower' ? 24 : 15;
      const half = width / 2;
      prism(x - half - .07, y - half - .07, width + .14, width + .14, 4,
        ['#e9dcc1', '#bd9e7d', '#917a66']);
      prism(x - half, y - half, width, width, height, [theme.light, '#f2d9b5', '#ac937b']);
      const face = y + half;
      polygon('#627474', [project(x - .1, face, 5), project(x + .08, face, 5),
        project(x + .08, face, 12), project(x - .03, face, 15), project(x - .1, face, 12)]);
      const roof = ground(x - half - .08, y - half - .08, width + .16, width + .16, height + 2);
      const tip = project(x, y, height + (type === 'tower' ? 18 : 15));
      polygon(theme.flags, [roof[3], roof[2], tip]);
      polygon(theme.roof, [roof[2], roof[1], tip]);
      polygon('#fff1bd4f', [roof[3], project(x - .02, y + .19, height + 2), tip]);
      if (type === 'tower') ellipse(theme.light, tip[0], tip[1], 2, 2);
    } else if (type === 'throne') {
      polygon('#664b2b', ground(x - .43, y - .43, .86, .86, 7));
      prism(x - .39, y - .39, .78, .78, 10, ['#ffebb1', '#d7a76d', '#a5724d']);
      prism(x - .28, y - .28, .56, .56, 17, ['#ffe093', '#d89f58', '#aa7443']);
      polygon('#fff4bc', [[sx - 10, sy - 22], [sx - 5, sy - 19], [sx, sy - 27],
        [sx + 5, sy - 19], [sx + 10, sy - 22], [sx + 7, sy - 13], [sx - 7, sy - 13]]);
    }
  }
}
