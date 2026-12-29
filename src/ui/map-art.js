import { drawCoast } from './map-coast.js';
import { kingdoms, fortresses } from './map-fortress.js';
import { towers } from '../game/infrastructure.js';
import { isMine, isWallPost, kingdomOwner, size, thrones, wallOwner, wallRows } from '../map/board.js';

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

const turf = ['#92bc60', '#9bc664', '#a2c96b', '#99c467', '#96be62', '#a0c86d'];
const grounds = {
  earth: turf,
  desert: ['#e9ad60', '#efba67', '#f5c978', '#eeb568'],
  tundra: ['#bedcd7', '#c9e4de', '#c4deda', '#d2e9df'],
};

export function paintMap(canvas, walls, ore, terrain, postOwners = [false, false], expanded = [], occupiedTowers = [], wallFront) {
  // Paint in camera space so cliffs, flags, ladders and roofs remain upright
  // and are occluded in depth order. Only game locations change orientation.
  const project = projectView;
  if (oppositeView && terrain) terrain = terrain.slice().reverse();
  const base = canvas.getContext('2d');
  let ctx = base;
  ctx.setTransform(canvas.width / view.width, 0, 0, canvas.height / view.height, 0, 0);
  // A small additional canvas lets the near towers and the far rampart
  // occlude the animated rooms. Allocate only the bounding box of the rooms.
  let front;
  const rooms = occupiedTowers.map(viewCell);
  const farWall = rooms.some(t => t.y < wallRows[0]) && walls[oppositeView ? 1 : 0] > 0;
  const nearKeep = rooms.some(t => t.y > wallRows[1] && t.x < size / 2);
  if (wallFront) {
    wallFront.width = wallFront.height = 0;
    if (farWall || nearKeep) {
      const anchors = rooms.filter(t => t.y < wallRows[0] ? farWall : nearKeep && t.x < size / 2)
        .map(t => project(t.x + .5, t.y + .5));
      const xs = anchors.map(p => p[0]), ys = anchors.map(p => p[1]);
      const sx = canvas.width / view.width, sy = canvas.height / view.height;
      const left = Math.floor((Math.min(...xs) - 150) * sx), top = Math.floor((Math.min(...ys) - 130) * sy);
      wallFront.width = Math.ceil((Math.max(...xs) + 150) * sx) - left;
      wallFront.height = Math.ceil((Math.max(...ys) + 130) * sy) - top;
      wallFront.style.left = left / canvas.width * 100 + '%';
      wallFront.style.top = top / canvas.height * 100 + '%';
      wallFront.style.width = wallFront.width / canvas.width * 100 + '%';
      wallFront.style.height = wallFront.height / canvas.height * 100 + '%';
      front = wallFront.getContext('2d');
      front.setTransform(sx, 0, 0, sy, -left, -top);
    }
  }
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
  const painter = { project, polygon, ground, ellipse, prism, random };
  drawCoast(painter);
  const buildings = fortresses(painter);
  const [north, east, south, west] = ground(0, 0, size, size);
  polygon(turf[0], [north, east, south, west]);

  const hash = (x, y) => ((x * 761 + y * 1093 + x * y * 223) % 109) / 109;
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const owner = kingdomOwner(viewCell({ x, y }));
      const tile = terrain?.[y * size + x];
      const palette = owner === null ? (grounds[tile?.biome] ?? turf) : kingdoms[owner].paving;
      const color = palette[Math.floor(hash(x, y) * palette.length)];
      polygon(color, ground(x, y, 1, 1), color);
      const grain = hash(y + 1, x + 1);
      const [sx, sy] = project(x + .34 + grain * .31, y + .58);
      // Decorative marks use visible biome and coordinates only; hidden water stays hidden.
      if (owner === null && !tile?.feature && grain > .4) {
        if (tile?.biome === 'desert' || tile?.biome === 'tundra') {
          const sand = tile.biome === 'desert';
          polygon(sand ? '#d29854' : '#a7cbd2', [[sx - 9, sy + 2], [sx - 2, sy],
            [sx + 6, sy + 1], [sx + 10, sy], [sx + 6, sy + 3], [sx - 1, sy + 2]]);
          polygon(sand ? '#ffdd8a' : '#f3fff8', [[sx - 4, sy], [sx, sy - 2],
            [sx + 7, sy], [sx + 4, sy + 1]]);
        } else {
          polygon('#6a9d48', [[sx - 5, sy - 2], [sx - 1, sy], [sx, sy - 4], [sx + 2, sy], [sx + 5, sy - 2],
            [sx + 2, sy + 2], [sx - 2, sy + 1]]);
          ctx.fillStyle = grain > .9 ? '#fff7ba' : '#cce785';
          ctx.fillRect(sx + 3, sy - 2, 2.6, 2);
          ctx.fillRect(sx + 6, sy + 1, 2, 1.6);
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

  // The route curves gently across the safe centre and meets each gate.
  const centre = viewCell(thrones[0]).x + .5;
  const span = wallRows[1] - wallRows[0];
  const road = y => centre + 1.64 * Math.sin((y - wallRows[0] - .5) * 2 * Math.PI / span);
  for (const [width, color] of [[.79, '#86705272'], [.68, '#cd9d65'], [.58, '#e8bf80']]) {
    const left = [], right = [];
    for (let i = 0; i <= 48; i++) {
      const y = wallRows[0] + i * (span + 1) / 48;
      left.push(project(road(y) - width, y));
      right.push(project(road(y) + width, y));
    }
    polygon(color, [...left, ...right.reverse()], color);
  }
  for (let i = 0; i < 60; i++) {
    const y = wallRows[0] + .8 + random() * (span - .7);
    const x = road(y) - .56 + random() * 1.02;
    polygon(i % 2 ? '#c69057' : '#ffdc97', ground(x, y, .09 + random() * .16, .11));
  }

  ctx.beginPath();
  for (let edge = 1; edge < size; edge++) {
    ctx.moveTo(...project(edge, 0));
    ctx.lineTo(...project(edge, size));
    ctx.moveTo(...project(0, edge));
    ctx.lineTo(...project(size, edge));
  }
  ctx.strokeStyle = '#35474439';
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

  function pine(x, y, h, r, snowy) {
    const [sx, sy] = project(x, y);
    const mint = Math.floor(x * 3 + y) % 3;
    const sun = snowy ? '#d8f1e8' : mint ? '#81c354' : '#66b185';
    const green = snowy ? '#508680' : mint ? '#408846' : '#287f63';
    const shade = snowy ? '#2a5861' : mint ? '#24604a' : '#1c5a53';
    ctx.fillStyle = '#72443a';
    ctx.fillRect(sx - 2.2, sy - 9, 4.5, 11);
    for (const [level, radius] of [[.16, r], [.38, r * .79], [.6, r * .58]]) {
      const yBase = sy - h * level;
      const tip = [sx - 1, yBase - h * .42];
      const left = [sx - radius, yBase - 3], right = [sx + radius, yBase - 3];
      const front = [sx + .16 * radius, yBase + 1.5];
      polygon(shade, [tip, left, front, right]);
      polygon(green, [tip, left, front]);
      polygon(sun, [tip, left, [sx - radius * .46, yBase - 1], [sx - radius * .36, yBase - 5], [sx - 1, yBase - 4]]);
      if (snowy) polygon('#f7fff5', [tip, [sx - radius * .7, yBase - 6], [sx - 2, yBase - 5], [sx + 4, yBase - 8]]);
    }
  }

  function mountain(sx, sy, height) {
    const peak = [sx - 4, sy - height];
    const left = [sx - 23, sy + 2], front = [sx - 1, sy + 12], right = [sx + 22, sy + 3];
    polygon('#625d72', [peak, left, front, right]);
    polygon('#ab9089', [peak, left, [sx - 11, sy + 7], [sx - 8, sy - 4], front]);
    polygon('#807689', [peak, [sx + 4, sy - 4], front, right]);
    polygon('#c2a697', [left, [sx - 9, sy - 24], [sx - 16, sy + 4]]);
    polygon('#4e506c', [[sx + 6, sy - 1], [sx + 10, sy - 17], right, [sx + 13, sy + 7]]);
    const crest = sy - height * .55;
    polygon('#e4eff0', [peak, [sx - 13, crest], [sx - 8, crest - 3], [sx - 5, crest + 4], [sx - 1, crest - 2], [sx + 7, crest + 1]]);
    polygon('#ffffff', [peak, [sx - 13, crest], [sx - 9, crest - 4], [sx - 5, crest + 1]]);
    polygon('#a8c7d7', [peak, [sx - 1, crest - 2], [sx + 7, crest + 1]]);
  }

  const oreCells = new Set(ore.map(viewCell).map(({ x, y }) => y * size + x));
  const groves = [[2.5, 6.4], [4.0, 9.4], [3.9, 13], [6, 14.5],
    [14.4, 5.7], [17.1, 7.4], [15.2, 10.1], [17.5, 13.1], [12.9, 14.1]];
  const props = [];
  for (const [x, y] of terrain ? [] : groves) {
    for (let i = 0; i < 6; i++) {
      props.push({ x: x + random() * 2 - 1, y: y + random() * 1.6 - .8, type: 'tree',
        h: 19 + random() * 16, r: 7 + random() * 6 });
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
    props.push({ x, y, biome: tile.biome, type: tile.feature, h: 25 + variation * 9, r: 10 + variation * 3 });
  });

  for (const [owner, theme] of kingdoms.entries()) {
    const { x, y } = viewCell(thrones[owner]);
    buildings.terrace(x + .5, y + .5, theme);
    props.push({ x: x + .5, y: y + .5, type: 'throne', theme });
    for (const [dx, dy, type] of [[-1, -1, 'keep'], [-1, 1, 'tower'], [1, -1, 'tower']]) {
      props.push({ x: x + .5 + dx, y: y + .5 + dy, type, theme });
    }
    for (const tower of towers(owner)) {
      if (occupiedTowers.some(t => t.x === tower.x && t.y === tower.y)) continue;
      const pos = viewCell(tower);
      props.push({ x: pos.x + .5, y: pos.y + .5, type: 'house', theme });
    }
  }

  for (let y = 0; y < size; y++) {
    const castle = wallOwner(viewCell({ x: 0, y }));
    for (let x = 0; x < size; x++) {
      const worldCell = viewCell({ x, y });
      const owner = kingdomOwner(worldCell);
      if (castle !== null && walls[castle] > 0) {
        const route = Math.floor(road(y + .5));
        props.push({ x: x + .5, y: y + .55, type: x === route ? 'gate' : 'wall',
          post: postOwners[castle] && isWallPost(worldCell), theme: kingdoms[castle] });
      } else if (castle !== null && x % 3 !== 2) {
        props.push({ x: x + .5, y: y + .52, type: 'rubble' });
      }
      if (owner !== null && isMine(worldCell, owner, expanded[owner])) {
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
    } else if (type === 'keep' || type === 'tower' || type === 'house' || type === 'gate') {
      polygon('#524f4638', ground(x - .13, y - .13, type === 'gate' ? 1.15 : .76, .65));
    } else if (type === 'mountain') {
      polygon('#3a425641', [project(x - .2, y), project(x + .95, y - .17),
        project(x + 1.04, y + .08), project(x + .15, y + .43)]);
    }
  }
  for (const { x, y, type, biome, theme, h, r, post } of props) {
    const [sx, sy] = project(x, y);
    if (type === 'tree') {
      pine(x, y, h, r, biome === 'tundra');
    } else if (type === 'flowers') {
      polygon('#6da15e', [[sx - 3, sy + 2], [sx, sy - 3], [sx + 2, sy + 1]]);
      ellipse(x % 1 > .5 ? '#fff1b1' : '#e6f1c2', sx + 3, sy - 2, 1.5, 1.4);
    } else if (type === 'mountain') {
      mountain(sx, sy, h + 6);
    } else if (type === 'rock' || type === 'rubble') {
      const large = type === 'rock';
      const width = large ? .39 : .23;
      const stone = large ? ['#cdb9a1', '#948378', '#655f6b'] : ['#d3d1c0', '#a59188', '#787285'];
      ellipse('#30433c45', sx + 4, sy + 2, 11, 4);
      prism(x - width * .6, y - width * .6, width, width, large ? 8 : 4, stone);
      prism(x + .13, y + .02, .18, .18, 3, stone);
    } else if (type === 'mine') {
      polygon('#563c31', [[sx - 8, sy + 2], [sx - 6, sy + 4], [sx + 5, sy - 7], [sx + 3, sy - 9]]);
      polygon('#3a4148', [[sx - 8, sy - 9], [sx - 5, sy - 13], [sx + 4, sy - 12],
        [sx + 9, sy - 5], [sx + 4, sy - 6], [sx + 1, sy - 9]]);
      polygon('#d5d4c0', [[sx - 7, sy - 10], [sx - 5, sy - 12], [sx + 3, sy - 11],
        [sx + 7, sy - 7], [sx + 2, sy - 10]]);
    } else if (type === 'ore') {
      // Amethyst grows from a dark seam; the same plum family marks mana in the HUD.
      ellipse('#50475755', sx + 2, sy + 2, 14, 5);
      polygon('#5f426d', [[sx - 13, sy + 1], [sx - 7, sy - 5], [sx + 8, sy - 4],
        [sx + 13, sy + 1], [sx + 4, sy + 6], [sx - 8, sy + 4]]);
      for (const [dx, dy, height, width] of [[-6, 1, 11, 4], [1, 0, 18, 5], [7, 3, 9, 3]]) {
        const cx = sx + dx, cy = sy + dy;
        polygon('#793fa0', [[cx - width, cy], [cx - width, cy - height + 5],
          [cx + 1, cy - height], [cx + width, cy - height + 5], [cx + width, cy], [cx, cy + 2]]);
        polygon('#c269ea', [[cx - width, cy], [cx - width, cy - height + 5],
          [cx + 1, cy - height], [cx, cy - height + 6], [cx, cy + 1]]);
        polygon('#f7bbff', [[cx - width, cy - height + 5], [cx + 1, cy - height],
          [cx + width, cy - height + 5], [cx, cy - height + 4]]);
      }
    } else if (theme) {
      const rampart = type === 'wall' || type === 'gate';
      const draw = () => {
        if (rampart) {
          buildings.wall(x, y, theme, type === 'gate', post);
          if (post) archerPost(x, y - .05, theme);
        } else if (type === 'throne') buildings.throne(x, y, theme);
        else buildings.tower(x, y, theme, type);
      };
      draw();
      const overlaps = rampart ? farWall && Math.floor(y) === wallRows[0]
        : nearKeep && y > wallRows[1] && type !== 'house' && (x < size / 2 || type === 'throne');
      if (front && overlaps) {
        ctx = front;
        draw();
        ctx = base;
      }
    }
  }
}
