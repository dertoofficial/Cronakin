import { project } from './map-art.js';

const drawings = {
  sword: [
    '.............K..',
    '......KKK...KSK.',
    '.....KSSSK..KSK.',
    '....KSHSSK..KSK.',
    '....KSSZZK..KSK.',
    '.....KFFK...KSK.',
    '...KKKTKKK.KSCK.',
    '..KSSCTCSSK.KCK.',
    '..KSHCTCASKKFK..',
    '..KSSCCCASKFK...',
    '...KCCACAKKK....',
    '...KSCCSSK......',
    '....KKKKKK......',
    '....KT..TK......',
    '...KSK..KSK.....',
    '...KKK..KKK.....',
  ],
  bow: [
    '.......K........',
    '......KAK....B..',
    '.....KAAK...BT..',
    '....KACCAK..B.T.',
    '...KCAFFCK..B.T.',
    '....KAFZK...B.T.',
    '.....KFK.KK.B.T.',
    '....KCCKKCBKB.T.',
    '...KCCAACCFFB.T.',
    '...KCAAKKKK.B.T.',
    '...KCCAK....B.T.',
    '..KCCAAK....B.T.',
    '..KKKKKK....BT..',
    '....KB..BK...B..',
    '...KBK..KBK.....',
    '...KKK..KKK.....',
  ],
  potion: [
    '.......KK.......',
    '......KACK......',
    '.....KACCCK.....',
    '....KACCCAAK....',
    '....KCAKFAAK..K.',
    '...KCAKFFAK..KGK',
    '...KCKFFKCK..KGK',
    '....KKKTKKK.KGGK',
    '...KCCCCTCCKGGGK',
    '...KACCGCCKFFGK.',
    '..KACCGGCAKKKK..',
    '..KCCAGCCAK.....',
    '.KCCAACCCCAK....',
    '.KKKKKKKKKKK....',
    '...KSK..KSK.....',
    '...KKK..KKK.....',
  ],
  miner: [
    '............KK..',
    '.....KKKK.KKSSK.',
    '....KBBBGKSSK...',
    '...KBBGGGBKKSK..',
    '..KBBKKKKBBK.K..',
    '...KKFFZKKKKBK..',
    '....KFFFK.KFK...',
    '..KKKKFKKKFK....',
    '.KBAACCCCKK.....',
    '.KBBACCCCACK....',
    '..KBAACACAAK....',
    '...KCCBCBCK.....',
    '....KKKKKK......',
    '....KT..TK......',
    '...KBK..KBK.....',
    '...KKK..KKK.....',
  ],
};

const colors = {
  K: '#142022', S: '#8FAFB1', H: '#E2E9D2', T: '#43555E',
  F: '#E3AE78', Z: '#47312B', B: '#A66D46', G: '#C6EC86',
};
const teams = [
  { C: '#76CFE4', A: '#326880' },
  { C: '#EF907C', A: '#95474D' },
  { C: '#E7BE72', A: '#8B603F' },
];
const sheets = new Map();

function sheet(kind, owner) {
  const key = kind + owner;
  if (sheets.has(key)) return sheets.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 32;
  const context = canvas.getContext('2d');
  const palette = { ...colors, ...teams[owner] };
  for (const [y, row] of drawings[kind].entries()) {
    for (const [x, pixel] of [...row].entries()) {
      if (!palette[pixel]) continue;
      context.fillStyle = palette[pixel];
      context.fillRect(x, y, 1, 1);
      // Boots stay planted while the upper body dips by one sprite pixel.
      const idleY = y < 13 ? y + 1 : y;
      context.fillRect(x, 16 + idleY, 1, 1);
    }
  }
  const url = canvas.toDataURL();
  sheets.set(key, url);
  return url;
}

const handmadeUrl = './assets/hand-drawn-units-v4.webp';
const handmade = new Image();
const spearAtlas = new Image();
spearAtlas.src = './assets/spearman-animations-v2.webp';
const spearMotion = ['idle', 'walk', 'thrust', 'throw', 'bridge', 'mountain', 'vault'];
const guardMotion = ['idle', 'walk', 'bash', 'shieldThrow', 'unarmed', 'stride', 'lunge'];
let guardAtlas;
function guardSheet() {
  if (!guardAtlas) {
    guardAtlas = new Image();
    guardAtlas.src = './assets/guard-frames.png';
  }
  return guardAtlas;
}
const atlasPixels = new WeakMap();
const sheetColumns = 12;
const sheetRows = 12;

// Use the painted pixels of the displayed animation frame for picking tall overlapping figures.
export function spriteUnderPoint(art, clientX, clientY) {
  const box = art.getBoundingClientRect();
  const fx = (clientX - box.left) / box.width;
  const fy = (clientY - box.top) / box.height;
  if (!(fx >= 0 && fx < 1 && fy >= 0 && fy < 1)) return false;
  const isSpear = art.dataset.kind === 'spear';
  const large = isSpear || art.dataset.kind === 'guard';
  const sheet = isSpear ? spearAtlas : large ? guardSheet() : handmade;
  if (!sheet.naturalWidth) {
    if (large) return false;
    return drawings[art.dataset.kind]?.[Math.floor(fy * 16)]?.[Math.floor(fx * 16)] !== '.';
  }
  if (!atlasPixels.has(sheet)) {
    const atlas = document.createElement('canvas');
    atlas.width = sheet.naturalWidth;
    atlas.height = sheet.naturalHeight;
    const ctx = atlas.getContext('2d');
    ctx.drawImage(sheet, 0, 0);
    atlasPixels.set(sheet, ctx.getImageData(0, 0, atlas.width, atlas.height).data);
  }
  const style = getComputedStyle(art);
  const columns = large ? 6 : sheetColumns;
  const rows = large ? 21 : sheetRows;
  const column = Math.round(parseFloat(style.backgroundPositionX) * (columns - 1) / 100);
  const row = Math.round(parseFloat(style.backgroundPositionY) * (rows - 1) / 100);
  const frameWidth = sheet.naturalWidth / columns;
  const pixelX = Math.floor(fx * frameWidth);
  const x = column * frameWidth + (art.dataset.flip === 'true' ? frameWidth - 1 - pixelX : pixelX);
  const y = Math.floor((row + fy) * sheet.naturalHeight / rows);
  return atlasPixels.get(sheet)[(y * sheet.naturalWidth + x) * 4 + 3] >= 64;
}

handmade.addEventListener('load', () => document.documentElement.classList.add('handmade-sprites'), { once: true });
handmade.src = handmadeUrl;
const pendingMotion = new WeakMap();

export function animateSprite(sprite, motion, cue) {
  const guard = sprite?.dataset.kind === 'guard';
  if (guard || sprite?.dataset.kind === 'spear') {
    const atlas = guard ? guardMotion : spearMotion;
    const action = atlas.indexOf(guard && sprite.dataset.broken === 'true' && motion === 'walk' ? 'stride' : motion);
    if (action < 1) return;
    const row = Number(sprite.dataset.row) + action;
    if (cue) {
      const dx = project(cue.to.x, cue.to.y)[0] - project(cue.from.x, cue.from.y)[0];
      const facesLeft = Number(sprite.dataset.row) === atlas.length;
      if (dx) sprite.dataset.flip = String((dx < 0) !== facesLeft);
    }
    sprite.style.setProperty('--spear-row', row * 5 + '%');
    clearTimeout(pendingMotion.get(sprite));
    const duration = motion === 'shieldThrow' ? 840 : motion === 'walk' ? 330 :
      motion === 'bridge' || motion === 'vault' || motion === 'mountain' ? 500 : 440;
    sprite.style.setProperty('--spear-duration', duration + 'ms');
    if (sprite.dataset.spearMotion) {
      for (const animation of sprite.getAnimations()) if (animation.animationName === 'spear-motion') animation.currentTime = 0;
    }
    sprite.dataset.spearMotion = motion;
    sprite.dataset.motion = motion;
    pendingMotion.set(sprite, setTimeout(() => {
      delete sprite.dataset.spearMotion;
      delete sprite.dataset.motion;
      delete sprite.dataset.flip;
      sprite.style.removeProperty('--spear-row');
    }, duration));
    return;
  }
  if (!sprite || !handmade.naturalWidth) return;
  clearTimeout(pendingMotion.get(sprite));
  if (sprite.dataset.motion === motion) {
    for (const animation of sprite.getAnimations()) {
      if (animation.animationName !== 'pixel-' + motion) continue;
      animation.currentTime = 0;
    }
  }
  sprite.dataset.motion = motion;
  pendingMotion.set(sprite, setTimeout(() => delete sprite.dataset.motion, motion === 'walk' ? 330 : 440));
}

export function createSprite(kind, owner = 2) {
  const art = document.createElement('span');
  art.className = 'sprite';
  art.dataset.kind = kind;
  art.setAttribute('aria-hidden', 'true');
  if (kind === 'spear' || kind === 'guard') {
    if (kind === 'guard') guardSheet();
    art.dataset.row = owner * (kind === 'guard' ? guardMotion.length : spearMotion.length);
    art.style.setProperty('--spear-idle-row', Number(art.dataset.row) * 5 + '%');
    return art;
  }
  if (!handmade.naturalWidth) art.style.setProperty('--classic-sprite', 'url(' + sheet(kind, owner) + ')');
  const index = Object.keys(drawings).indexOf(kind);
  art.dataset.row = owner * Object.keys(drawings).length + index;
  art.style.setProperty('--sprite-row', (Number(art.dataset.row) * 100 / (sheetRows - 1)) + '%');
  art.style.setProperty('--idle-delay', '-' + (index * 0.27) + 's');
  return art;
}
