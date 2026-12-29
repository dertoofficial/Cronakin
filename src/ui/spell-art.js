import { project, view } from './map-art.js';

// One pixel in these drawings covers two pixels of the logical map.
const pixel = 2;
const tau = Math.PI * 2;
const flightTime = 360;
const clip = value => Math.max(0, Math.min(1, value));
const lerp = (a, b, t) => a + (b - a) * t;
const spearRelease = 210;
const spearImpact = 420;
const duration = { potion: 740, splash: 900, heal: 1850, self: 1850, guard: 860, aim: 750,
  spear: 530, bridge: 500, shieldThrow: 840 };
const disc = new Image();
disc.src = './assets/guard-shield.png';
const spearImage = new Image();
spearImage.src = './assets/spearman-projectile-v1.png';

const shapes = {
  flask: [
    '.nnnn.', '.nwwn.', '..wn..', '.nwwn.', 'nwwppn', 'nwrrpn',
    'nrrrrn', '.nrpn.', '..nn..',
  ],
  heart: ['.gg.gg.', 'gllgllg', 'glhlllg', '.glllg.', '..glg..', '...g...'],
  shield: ['.nnnnn.', 'nswwwwn', 'nlsbbbn', 'nlsbbbn', 'nswwwbn', '.nsbbn.', '..nsn..', '...n...'],
};
const colors = {
  n: '#3b303b', w: '#f4e7d1', p: '#942b47', r: '#ec5659', g: '#285b48',
  l: '#7cd589', h: '#d8ffb6', s: '#debe7e', b: '#59788d',
};
const stamps = new Map();

function stamp(ctx, name, x, y) {
  if (!stamps.has(name)) {
    const rows = shapes[name];
    const art = document.createElement('canvas');
    art.width = rows[0].length;
    art.height = rows.length;
    const brush = art.getContext('2d');
    rows.forEach((row, yy) => [...row].forEach((c, xx) => {
      if (c === '.') return;
      brush.fillStyle = colors[c];
      brush.fillRect(xx, yy, 1, 1);
    }));
    stamps.set(name, art);
  }
  const art = stamps.get(name);
  ctx.drawImage(art, Math.round(x - art.width / 2), Math.round(y - art.height / 2));
}

function dot(ctx, x, y, color, size = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), size, size);
}

function drawDisc(ctx, time, from, to) {
  if (!disc.naturalWidth || time < 260 || time > 730) return;
  const t = clip((time - 260) / 440);
  const distance = 1 - Math.abs(1 - t * 2);
  const arc = Math.sin(t * tau);
  const x = lerp(from.x, to.x, distance) + arc * 3;
  const ground = lerp(from.y, to.y, distance);
  const y = ground - 8 - Math.abs(arc) * 4;
  ctx.save();
  ctx.fillStyle = '#271b3238';
  ctx.fillRect(Math.round(x) - 5, Math.round(ground), 10, 2);
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(.22 * arc);
  ctx.scale(1, .42 + Math.abs(arc)*.13);
  ctx.rotate(t * tau * 3);
  ctx.drawImage(disc,-7,-7);
  ctx.restore();
  const burst = Math.abs(time - 500) / 110;
  if (burst < 1) {
    for (let i=0; i<6; i++) {
      const angle = i*tau/6;
      dot(ctx,to.x+Math.cos(angle)*(7+burst*5),to.y-8+Math.sin(angle)*(4+burst*6),'#ffdf8a',2);
    }
  }
}

function drawFlask(ctx, time, from, to, area) {
  if (time < flightTime) {
    const progress = clip(time / flightTime);
    const arc = Math.sin(progress * Math.PI);
    const x = lerp(from.x, to.x, progress);
    const y = lerp(from.y - 10, to.y - 5, progress) - arc * (area ? 21 : 16);
    ctx.fillStyle = '#292e3d45';
    ctx.fillRect(Math.round(x - 3), Math.round(lerp(from.y, to.y, progress)), 6, 2);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    const spin = (to.x < from.x ? -1 : 1) * progress * tau;
    ctx.rotate(Math.round(spin * 5) / 5);
    stamp(ctx, 'flask', 0, 0);
    ctx.restore();
    return;
  }
  const burst = clip((time - flightTime) / (duration[area ? 'splash' : 'potion'] - flightTime));
  ctx.globalAlpha = clip((1 - burst) * 2.8);
  const radius = (area ? 33 : 11) * (1 - (1 - burst) ** 2);
  for (let i = 0; i < (area ? 16 : 8); i++) {
    const angle = i * tau / (area ? 16 : 8);
    const distance = radius * (i % 2 ? .7 : 1);
    const x = to.x + Math.cos(angle) * distance;
    const y = to.y - 3 + Math.sin(angle) * distance * .55 - Math.sin(burst * Math.PI) * (i % 3 + 2);
    dot(ctx, x, y, i % 3 ? '#be4154' : '#ffe0a7', 2);
    dot(ctx, x, y - 1, '#ff9786');
  }
}

function drawHealing(ctx, time, from, targets, self) {
  const wave = clip(time / 600);
  if (wave < 1) {
    ctx.globalAlpha = 1 - wave;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * tau;
      dot(ctx, from.x + Math.cos(a) * wave * (self ? 9 : 27),
        from.y + Math.sin(a) * wave * (self ? 4 : 14), '#b1f4a2', 2);
    }
  }
  for (const target of targets) {
    for (let i = 0; i < 3; i++) {
      const t = (time - 80 - i * 200) / 1230;
      if (t < 0 || t >= 1) continue;
      ctx.globalAlpha = Math.min(1, t * 8, (1 - t) * 4);
      const x = target.x + (i - 1) * 6 + Math.sin(t * tau + i) * 3;
      stamp(ctx, 'heart', x, target.y - 6 - t * 17);
    }
  }
}

function drawStance(ctx, time, from, guard) {
  const t = time / duration[guard ? 'guard' : 'aim'];
  ctx.globalAlpha = Math.min(1, t * 9, (1 - t) * 5);
  const y = from.y - 12;
  if (guard) {
    const x = from.x + 6;
    stamp(ctx, 'shield', x, y - Math.sin(t * Math.PI) * 2);
    if (t > .22 && t < .7) {
      dot(ctx, x + 3, y - 6, '#fff4b7', 2);
      dot(ctx, x + 2, y - 5, '#fff4b7');
    }
  } else {
    const radius = 5 + Math.round((1 - clip(t * 2)) * 6);
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) {
        const x = from.x + dx * radius;
        const yy = y + dy * radius;
        dot(ctx, x, yy, '#453b41', 2);
        dot(ctx, x - dx, yy, '#ffde91');
        dot(ctx, x, yy - dy, '#ffde91');
      }
    }
  }
}

function projected(cell) {
  const [x, y] = project(cell.x + .5, cell.y + .5);
  return { x: x / pixel, y: y / pixel };
}

function drawSpear(ctx, time, from, to, bridge) {
  if (!spearImage.naturalWidth || (!bridge && (time < spearRelease || time >= spearImpact))) return;
  const t = bridge ? .5 : (time - spearRelease) / (spearImpact - spearRelease);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const x = lerp(from.x, to.x, t);
  const y = lerp(from.y, to.y, t) - (bridge ? 0 : 8 + 5 * Math.sin(Math.PI * t));
  const length = bridge ? Math.hypot(dx, dy) * .74 : 17;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(Math.atan2(dy, dx));
  if (bridge) ctx.globalAlpha = Math.min(1, time / 65, (duration.bridge - time) / 95);
  ctx.drawImage(spearImage, -length / 2, -2, length, 4);
  ctx.restore();
}

export function playSpellArt(layer, cue, healed, onImpact) {
  if (cue?.kind === 'lunge' || cue?.kind === 'bash') return 220;
  if (!cue || !Object.hasOwn(duration, cue.kind)) return 0;
  const { kind } = cue;
  if (kind === 'spear' && Math.max(Math.abs(cue.from.x - cue.to.x), Math.abs(cue.from.y - cue.to.y)) < 2) return 180;
  const flask = kind === 'potion' || kind === 'splash';
  const from = projected(cue.from);
  const to = projected(cue.to);
  const targets = healed.map(projected);
  // Keep the canvas local even when the user zooms the map.
  const points = [from, to, ...targets];
  const pad = kind === 'splash' ? 36 : 29;
  const x = Math.floor(Math.min(...points.map(p => p.x)) - pad);
  const y = Math.floor(Math.min(...points.map(p => p.y)) - 40);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(Math.max(...points.map(p => p.x)) - x + pad);
  canvas.height = Math.ceil(Math.max(...points.map(p => p.y)) - y + 23);
  canvas.className = 'spell-art';
  canvas.style.left = x * pixel / view.width * 100 + '%';
  canvas.style.top = y * pixel / view.height * 100 + '%';
  canvas.style.width = canvas.width * pixel / view.width * 100 + '%';
  const ctx = canvas.getContext('2d');
  if (!ctx) return 0;
  layer.append(canvas);
  ctx.imageSmoothingEnabled = false;
  ctx.translate(-x, -y);
  const start = performance.now();
  let lastFrame = -1;
  function paint(now) {
    if (!canvas.isConnected) return;
    const time = Math.max(0, now - start);
    if (onImpact && time >= 480) {
      onImpact();
      onImpact = null;
    }
    if (time >= duration[kind]) {
      canvas.remove();
      return;
    }
    const frame = Math.floor(time / 40);
    if (frame !== lastFrame) {
      ctx.clearRect(x, y, canvas.width, canvas.height);
      ctx.globalAlpha = 1;
      if (kind === 'spear' || kind === 'bridge') drawSpear(ctx, time, from, to, kind === 'bridge');
      else if (kind === 'shieldThrow') drawDisc(ctx,time,from,to);
      else if (flask) drawFlask(ctx, time, from, to, kind === 'splash');
      else if (kind === 'heal' || kind === 'self') drawHealing(ctx, time, from, targets, kind === 'self');
      else drawStance(ctx, time, from, kind === 'guard');
      lastFrame = frame;
    }
    requestAnimationFrame(paint);
  }
  paint(start);
  return kind === 'shieldThrow' ? 480 : kind === 'spear' ? spearImpact : flask ? flightTime : 0;
}
