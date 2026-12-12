import { project, view } from './map-art.js';

const magnifications = [1, 1.28, 1.6, 2, 2.45];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const elastic = value => value * .36 / (1 + Math.abs(value) / 180);

export function setupMapCamera({ viewport, surface, zoomButton, dragHint, reducedMotion, clearPreview }) {
  let level = 0;
  let pan = { x: 0, y: 0 };
  let drag = null;
  let transition = null;
  let suppressClick = false;
  let wheelDistance = 0;
  let lastWheel = -Infinity;
  let panned = false;
  const icon = zoomButton.querySelector('.ui-icon');
  const offset = point => point.x + 'px ' + point.y + 'px';

  function bounds() {
    const range = (map, frame) => Math.max(0, (map - frame) / 2) + Math.min(map, frame) * .22;
    return { x: range(surface.offsetWidth, viewport.clientWidth), y: range(surface.offsetHeight, viewport.clientHeight) };
  }

  function limited(point) {
    const limit = bounds();
    return { x: clamp(point.x, -limit.x, limit.x), y: clamp(point.y, -limit.y, limit.y) };
  }

  function interrupt() {
    if (!transition) return;
    const rect = surface.getBoundingClientRect();
    const frame = viewport.getBoundingClientRect();
    transition.cancel();
    transition = null;
    pan = { x: rect.left + rect.width / 2 - frame.left - frame.width / 2,
      y: rect.top + rect.height / 2 - frame.top - frame.height / 2 };
    surface.style.translate = offset(pan);
  }

  function move(next, smooth = false) {
    const from = pan;
    pan = next;
    surface.style.translate = offset(next);
    if (smooth && !reducedMotion.matches && Math.hypot(from.x - next.x, from.y - next.y) > .5) {
      transition = surface.animate([{ translate: offset(from) }, { translate: offset(next) }],
        { duration: 400, easing: 'cubic-bezier(.19,1,.26,1)' });
      const active = transition;
      active.onfinish = () => { if (transition === active) transition = null; };
    }
  }

  function updatePan() {
    viewport.classList.add('can-pan');
    dragHint.hidden = panned;
    if (!drag && !transition && viewport.clientWidth) move(limited(pan));
  }

  function resetOverview() {
    interrupt();
    move({ x: 0, y: 0 });
  }

  function center(cell, behavior = 'smooth') {
    interrupt();
    const [x, y] = project(cell.x + .5, cell.y + .5);
    const rect = surface.getBoundingClientRect();
    move(limited({ x: (.5 - x / view.width) * rect.width, y: (.5 - y / view.height) * rect.height }), behavior === 'smooth');
  }

  function zoom(next, anchor, focus, behavior) {
    next = clamp(next, 0, magnifications.length - 1);
    if (next === level) {
      if (focus) center(focus, behavior);
      return;
    }
    interrupt();
    const before = surface.getBoundingClientRect();
    const frame = viewport.getBoundingClientRect();
    const cx = frame.left + frame.width / 2;
    const cy = frame.top + frame.height / 2;
    const x = anchor?.clientX ?? cx;
    const y = anchor?.clientY ?? cy;
    level = next;
    viewport.classList.toggle('zoomed', level > 0);
    surface.style.setProperty('--zoom-scale', magnifications[level]);
    zoomButton.setAttribute('aria-pressed', String(level > 0));
    zoomButton.setAttribute('aria-label', level > 0
      ? 'Отдалить карту · ' + Math.round(magnifications[level] * 100) + '%' : 'Приблизить карту');
    icon.dataset.icon = level > 0 ? 'zoom-out' : 'zoom-in';
    if (focus) center(focus, behavior);
    else if (before.width && before.height) {
      const after = surface.getBoundingClientRect();
      move(limited({ x: x - cx - ((x - before.left) / before.width - .5) * after.width,
        y: y - cy - ((y - before.top) / before.height - .5) * after.height }));
    }
    clearPreview();
  }

  zoomButton.addEventListener('click', () => zoom(level ? 0 : 2));
  viewport.addEventListener('wheel', event => {
    if (!event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    if (drag) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1);
    if (event.timeStamp - lastWheel > 160 || Math.sign(wheelDistance) !== Math.sign(delta)) wheelDistance = 0;
    lastWheel = event.timeStamp;
    wheelDistance += delta;
    if (Math.abs(wheelDistance) >= 30) {
      zoom(level - Math.sign(wheelDistance), event);
      wheelDistance = 0;
    }
  }, { passive: false });

  viewport.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    interrupt();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: pan, active: false };
  });
  window.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.active) {
      if (Math.hypot(dx, dy) < 5) return;
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add('panning');
      panned = true;
      dragHint.hidden = true;
      drag.active = true;
      clearPreview();
    }
    event.preventDefault();
    const desired = { x: drag.start.x + dx, y: drag.start.y + dy };
    const stop = limited(desired);
    move(reducedMotion.matches ? stop : { x: stop.x + elastic(desired.x - stop.x), y: stop.y + elastic(desired.y - stop.y) });
  }, { passive: false });

  function release(event) {
    if (event.pointerId !== drag?.id) return;
    suppressClick = drag.active;
    drag = null;
    viewport.classList.remove('panning');
    if (suppressClick) move(limited(pan), true);
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  viewport.addEventListener('lostpointercapture', release);
  viewport.addEventListener('click', event => {
    if (!event.detail || !suppressClick) return;
    suppressClick = false;
    event.stopImmediatePropagation();
  }, true);
  new ResizeObserver(updatePan).observe(viewport);
  return { center, updatePan, resetOverview, zoom };
}
