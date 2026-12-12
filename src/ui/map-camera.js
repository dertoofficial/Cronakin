import { project, view } from './map-art.js';

const magnifications = [1, 1.28, 1.6, 2, 2.45];
const descendingMagnifications = [...magnifications].reverse();
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const elastic = value => value * .36 / (1 + Math.abs(value) / 180);

export function setupMapCamera({ viewport, surface, zoomButton, dragHint, reducedMotion, clearPreview }) {
  let scale = magnifications[0];
  let pan = { x: 0, y: 0 };
  let drag = null;
  const touches = new Map();
  let pinch = null;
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
    if (!drag && !pinch && !transition && viewport.clientWidth) move(limited(pan));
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

  function zoomAt(next, anchor, destination = anchor) {
    if (next === scale && destination === anchor) return;
    interrupt();
    const before = surface.getBoundingClientRect();
    const frame = viewport.getBoundingClientRect();
    const cx = frame.left + frame.width / 2;
    const cy = frame.top + frame.height / 2;
    const x = anchor?.x ?? cx;
    const y = anchor?.y ?? cy;
    const zoomed = next > magnifications[0];
    if (next !== scale) {
      scale = next;
      viewport.classList.toggle('zoomed', zoomed);
      surface.style.setProperty('--zoom-scale', scale);
      zoomButton.setAttribute('aria-pressed', String(zoomed));
      zoomButton.setAttribute('aria-label', zoomed
        ? 'Отдалить карту · ' + Math.round(scale * 100) + '%' : 'Приблизить карту');
      icon.dataset.icon = zoomed ? 'zoom-out' : 'zoom-in';
    }
    if (before.width && before.height) {
      const after = surface.getBoundingClientRect();
      move(limited({ x: (destination?.x ?? x) - cx - ((x - before.left) / before.width - .5) * after.width,
        y: (destination?.y ?? y) - cy - ((y - before.top) / before.height - .5) * after.height }));
    }
    clearPreview();
  }

  function zoom(level, anchor, focus, behavior) {
    zoomAt(magnifications[clamp(level, 0, magnifications.length - 1)],
      anchor && { x: anchor.clientX, y: anchor.clientY });
    if (focus) center(focus, behavior);
  }

  zoomButton.addEventListener('click', () => zoom(scale > 1 ? 0 : 2));
  viewport.addEventListener('wheel', event => {
    if (!event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    if (drag || pinch) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1);
    if (event.timeStamp - lastWheel > 160 || Math.sign(wheelDistance) !== Math.sign(delta)) wheelDistance = 0;
    lastWheel = event.timeStamp;
    wheelDistance += delta;
    if (Math.abs(wheelDistance) >= 30) {
      const steps = wheelDistance < 0 ? magnifications : descendingMagnifications;
      const next = steps.find(step => wheelDistance < 0 ? step > scale + .001 : step < scale - .001);
      if (next !== undefined) zoomAt(next, { x: event.clientX, y: event.clientY });
      wheelDistance = 0;
    }
  }, { passive: false });

  function pinchMetrics() {
    const [first, second] = touches.values();
    return {
      center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
      distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
    };
  }

  viewport.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') {
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size >= 2) {
        interrupt();
        drag = null;
        pinch = pinchMetrics();
        suppressClick = true;
        viewport.classList.add('panning');
        for (const id of touches.keys()) viewport.setPointerCapture(id);
        clearPreview();
        return;
      }
    }
    if (drag || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    interrupt();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: pan, active: false };
  });
  window.addEventListener('pointermove', event => {
    if (touches.has(event.pointerId)) {
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch) {
        const next = pinchMetrics();
        const target = clamp(scale * next.distance / pinch.distance, magnifications[0], magnifications.at(-1));
        zoomAt(target, pinch.center, next.center);
        pinch = next;
        return;
      }
    }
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
    if (touches.delete(event.pointerId) && pinch) {
      if (touches.size >= 2) {
        pinch = pinchMetrics();
        return;
      }
      pinch = null;
      if (touches.size === 1) {
        const [[id, point]] = touches.entries();
        drag = { id, x: point.x, y: point.y, start: pan, active: true };
        return;
      }
      viewport.classList.remove('panning');
      return;
    }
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
