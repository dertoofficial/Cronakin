import { motionPreference } from './player-settings.js';
import { unitIcon } from './card-portrait.js';

// Animate the visual containers, never the hit testing or the command itself.
const rect = node => node?.getBoundingClientRect();
const center = (box, axis) => axis === 'x' ? box.x + box.width / 2 : box.y + box.height / 2;
const running = new WeakMap();
function play(node, frames, settings) {
  if (!node || motionPreference.matches) return;
  running.get(node)?.cancel();
  const animation = node.animate(frames, { easing:'cubic-bezier(.2,.75,.28,1)', ...settings });
  running.set(node, animation);
  const clear = () => {
    if (running.get(node) === animation) {
      running.delete(node);
      node.style.removeProperty('z-index');
    }
  };
  animation.onfinish = animation.oncancel = clear;
}

export function dealCards(nodes) {
  if (motionPreference.matches) return;
  nodes.forEach((node, i) => {
    play(node, [
      { opacity: 0, translate: '0 18px', rotate: (i - 1.5) * 3 + 'deg', scale: .89 },
      { opacity: 1, translate: '0 -3px', rotate:'0deg', scale:1.014, offset:.76 },
      { opacity: 1, translate: '0 0', rotate:'0deg', scale:1 },
    ], { duration:260, delay:i * 38, fill:'backwards' });
  });
}

// One staggered invitation per pick. Changing focus or refreshing the
// match must not start another wave, and moving the art never moves a hitbox.
const lastPick = new WeakMap();
export function cueExchange(source, targets, cards) {
  const key = cards[0];
  if (source === lastPick.get(key)) return;
  lastPick.set(key, source);
  for (const button of cards) running.get(button.firstElementChild)?.cancel();
  if (!source || motionPreference.matches) return;
  play(source.firstElementChild, [
    { scale:.965 }, { scale:1.017, offset:.62 }, { scale:1 },
  ], { duration:210 });
  targets.forEach((button, i) => {
    const tilt = (i % 2 ? 1 : -1) * (button.matches('.collection-card') ? .78 : 1.12);
    play(button.firstElementChild, [0, -1, .95, -.57, .28, 0].map(angle => ({
      rotate:tilt * angle + 'deg', transform:'translateY(' + (-Math.abs(angle) * 2) + 'px)',
    })), { duration:460, delay:45 + i * 40, easing:'ease-in-out' });
  });
}

export function bounceBack(button, bounds) {
  if (motionPreference.matches) return;
  const box = rect(button.querySelector('.muster-portrait'));
  if (!box?.width) return;
  const ghost = unitIcon(button.dataset.kind);
  ghost.classList.add('deck-flight');
  Object.assign(ghost.style, {left:box.x+'px', top:box.y+'px', width:box.width+'px'});
  button.closest('dialog').append(ghost);
  const dx = center(bounds, 'x') - center(box, 'x');
  const dy = center(bounds, 'y') - center(box, 'y');
  const back = ghost.animate([
    { translate:dx+'px '+dy+'px', scale:bounds.height / box.width, rotate:'5deg' },
    { translate:'0 0', scale:1, rotate:'0deg', opacity:0 },
  ], { duration:210, easing:'ease-out' });
  back.oncancel = back.onfinish = () => ghost.remove();
  play(button.firstElementChild, [0, -5, 4, -3, 2, 0].map(x => ({
    transform:'translateX('+x+'px)',
  })), { duration:260, delay:75, easing:'linear' });
}

// Track both halves of the exchange. Temporary portraits travel above the
// editor while all five real buttons keep their final positions for input.
function formationFlights(slots, collection, fromDrop) {
  const dialog = slots[0].closest('dialog');
  const positions = () => {
    const pairs = new Map();
    const buttons = [...slots, ...Array.from(collection.values(), entry => entry.card)];
    for (const button of buttons) {
      const { kind } = button.dataset;
      if (!kind || button.parentElement.hidden) continue;
      const box = rect(button.querySelector('.muster-portrait'));
      if (box?.width) pairs.set(kind, { button, box });
    }
    return pairs;
  };
  const origins = positions();
  return () => {
    dialog.querySelectorAll('.deck-flight').forEach(el => el.remove());
    for (const [kind, {button, box}] of positions()) {
      const from = origins.get(kind);
      if (!from || from.button === button) continue;
      const dragging = fromDrop?.kind === kind;
      const source = dragging ? fromDrop.bounds : from.box;
      const dx = center(source, 'x') - center(box, 'x');
      const dy = center(source, 'y') - center(box, 'y');
      const duration = dragging ? 225 : 365;
      const ghost = unitIcon(kind);
      ghost.classList.add('deck-flight');
      const start = Math.min(3, Math.min(source.width, source.height) / box.width);
      Object.assign(ghost.style, {left:box.left+'px', top:box.top+'px', width:box.width+'px'});
      dialog.append(ghost);
      const arc = Math.sign(dx || dy) * Math.min(50, Math.hypot(dx, dy) / 7);
      const animation = ghost.animate([
        { translate:dx+'px '+dy+'px', rotate:dragging ? '5deg' : '0deg', scale:start },
        { translate:(dx*.52+Math.sign(dy)*25)+'px '+(dy*.5-arc)+'px', rotate:Math.sign(dx)*6+'deg', scale:(1+start)*.39, offset:.46 },
        { translate:'0 0', rotate:'0deg', scale:1.04, offset:.88 },
        { translate:'0 0', rotate:'0deg', scale:1 },
      ], { duration, easing:'cubic-bezier(.28,.12,.26,1)' });
      animation.onfinish = animation.oncancel = () => ghost.remove();
      play(button.querySelector('.muster-portrait'), [
        {opacity:0}, {opacity:0,offset:.95}, {opacity:1},
      ], {duration, easing:'linear'});
      play(button.firstElementChild, [
        { scale:1 }, { scale:.976, offset:.3 }, { scale:1.01, offset:.7 }, { scale:1 },
      ], {duration:190, delay:duration-70, easing:'ease-out'});
    }
  };
}

export function rememberCards(slots, cards, collection, fromDrop, reserveMode) {
  if (motionPreference.matches || !slots[0].offsetWidth ||
      slots.every((node, i) => node.dataset.kind === (cards[i] ?? ''))) return () => {};
  if (reserveMode) return formationFlights(slots, collection, fromDrop);
  const origins = new Map(slots.map(node => [node.dataset.kind, rect(node)]));
  const old = slots.map(node => node.dataset.kind);
  for (const [kind, item] of collection) {
    if (!origins.has(kind)) origins.set(kind, rect(item.card.querySelector('.medallion') ?? item.card));
  }
  return () => {
    slots.forEach((button, index) => {
      const kind = button.dataset.kind;
      if (old[index] === kind) return;
      const node = button.parentElement;
      const source = fromDrop?.kind === kind ? fromDrop.bounds : origins.get(kind);
      const dest = rect(button);
      if (!kind || !source?.width || !dest.width) {
        play(node, [{opacity:.4,scale:.88},{opacity:1,scale:1}], {duration:195});
        return;
      }
      const x = center(source,'x') - center(dest,'x');
      const y = center(source,'y') - center(dest,'y');
      const start = Math.max(.3, Math.min(1, source.width / dest.width));
      const rise = Math.min(38, Math.abs(x) / 7 + 10);
      const arc = x > 0 ? -rise : old.includes(kind) ? rise * .5 : -rise;
      const angle = Math.sign(x || 1) * 6;
      node.style.zIndex = x > 0 ? '12' : '11';
      play(node, [
        { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + start + ') rotate(' + angle + 'deg)', opacity:.84 },
        { transform: 'translate(' + x * .46 + 'px,' + (y * .46 + arc) + 'px) scale(' + (start + 1) / 2 + ') rotate(' + angle * .75 + 'deg)', opacity:1, offset:.48 },
        { transform: 'translateY(-3px) scale(1.027)', offset:.84 },
        { transform: 'none' },
      ], { duration:fromDrop?.kind === kind ? 220 : 365 });
    });
  };
}

export function saveFeedback(button) {
  if (motionPreference.matches) return Promise.resolve();
  const dialog = button.closest('dialog');
  button.disabled = true;
  button.textContent = '✓ Сохранено';
  const stamp = button.animate([{ scale:.95 }, { scale:1.045, offset:.58 }, { scale:1 }], { duration:210 });
  dialog.animate([{ opacity:1 }, { opacity:0, translate:'0 10px' }], { delay:200, duration:115 });
  return new Promise(resolve => {
    const finish = () => { dialog.removeEventListener('close', finish); resolve(); };
    dialog.addEventListener('close', finish, { once:true });
    stamp.oncancel = finish;
    setTimeout(finish, 310);
  });
}
