import { units } from '../data/units.js';
import { bounceBack, cueExchange } from './deck-motion.js';

// A click, keyboard focus and a pointer held over a card share a preview.
// Only the editor commits the exchange or changes the undo history.
export function setupExchange({ workspace, slots, collectionCards, average, averageFormat, slotHint, title }) {
  const reserve = Array.from(collectionCards.values(), entry => entry.card);
  const all = [...slots, ...reserve];
  const projected = document.createElement('span');
  projected.className = 'projected-cost';
  projected.title = 'Средняя стоимость после замены';
  const kind = button => button?.dataset.kind;
  const name = button => units[kind(button)]?.name || 'Пустой слот';
  let enabled, total, count, baseLabel, baseHint;
  let selected, dragging, source, target;
  let feedbackTimer;

  function preview(next) {
    if (!source) return;
    if (!next?.hasAttribute('data-exchange')) next = null;
    if (next === target) return;
    target?.removeAttribute('data-aim');
    target = next;
    target?.toggleAttribute('data-aim', true);
    let hint = 'Выбери замену или поменяй карты местами';
    const fromReserve = reserve.includes(source);
    const slot = fromReserve ? target : source;
    const incoming = fromReserve ? source : target;
    // With only one reserve card its cost is already known on the first tap.
    const single = !fromReserve && !target && reserve.length - count === 1;
    const bench = single ? reserve.find(button => !button.parentElement.hidden) : incoming;
    if (slot && reserve.includes(bench)) {
      const previous = kind(slot);
      const cost = total - (units[previous]?.cost ?? 0) + units[kind(bench)].cost;
      const mean = averageFormat.format(cost / (count + (previous ? 0 : 1)));
      projected.textContent = '→ ' + mean;
      average.append(projected);
      average.setAttribute('aria-label', baseLabel + ', после замены ' + mean);
      if (target) hint = previous ? name(slot) + ' → ' + name(bench) : name(bench) + ' в колоду';
    } else {
      projected.remove();
      average.setAttribute('aria-label', baseLabel);
      if (target) hint = name(source) + ' ↔ ' + name(target);
      else if (fromReserve) hint = 'Нажми на карту в колоде';
      else if (!kind(source)) hint = 'Выбери карту для слота';
    }
    if (!target && dragging) hint = 'Отпусти над другой картой';
    slotHint.lastChild.textContent = hint;
  }

  function point(first, next, refresh = false) {
    if (first !== source || refresh) {
      clearTimeout(feedbackTimer);
      workspace.removeAttribute('data-placed');
      source = first;
      target = undefined;
      const fromReserve = reserve.includes(source);
      const targets = [];
      for (const card of all) {
        const valid = source && card !== source && !card.disabled && !card.parentElement.hidden &&
          (!fromReserve || slots.includes(card)) && (kind(source) || kind(card));
        card.toggleAttribute('data-source', card === source);
        card.removeAttribute('data-aim');
        card.removeAttribute('data-rejected');
        card.toggleAttribute('data-exchange', Boolean(valid));
        if (valid) targets.push(card);
      }
      workspace.toggleAttribute('data-exchanging', Boolean(source));
      projected.remove();
      average.setAttribute('aria-label', baseLabel);
      title.textContent = !source ? 'Боевая колода' :
        fromReserve ? 'Кого заменить?' : kind(source) ? 'Куда поставить?' : 'Кого добавить?';
      slotHint.lastChild.textContent = baseHint;
      cueExchange(source, targets, all);
    }
    preview(next);
  }

  const aim = event => {
    if (enabled && !dragging && source && event.pointerType !== 'touch') {
      preview(event.target.closest('.deck-slot, .collection-card'));
    }
  };
  workspace.addEventListener('pointerover', aim);
  workspace.addEventListener('focusin', aim);
  workspace.addEventListener('pointerleave', () => { if (!dragging) preview(null); });
  workspace.addEventListener('focusout', () => { if (!dragging) preview(null); });

  function feedback(text) {
    slotHint.lastChild.textContent = text;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => point(selected, target, true), 1550);
  }

  return {
    // The reserve moves below the formation in portrait windows. Navigate
    // by the fixed button edges, even when the artwork is mid-animation.
    navigate(button, key) {
      if (!enabled || !all.includes(button)) return false;
      const horizontal = key === 'ArrowRight' || key === 'ArrowLeft';
      const forward = key === 'ArrowRight' || key === 'ArrowDown';
      const axis = horizontal ? 'x' : 'y';
      const cross = horizontal ? 'y' : 'x';
      const size = horizontal ? 'width' : 'height';
      const span = horizontal ? 'height' : 'width';
      const start = button.getBoundingClientRect();
      let nearest, distance = Infinity;
      for (const candidate of all) {
        if (candidate === button || candidate.parentElement.hidden || candidate.disabled) continue;
        const box = candidate.getBoundingClientRect();
        const gap = forward ? box[axis] - start[axis] - start[size] : start[axis] - box[axis] - box[size];
        if (gap < 0) continue;
        const offset = Math.abs(start[cross] + start[span] / 2 - box[cross] - box[span] / 2);
        if (gap + offset < distance) {
          nearest = candidate;
          distance = gap + offset;
        }
      }
      nearest?.focus();
      return Boolean(nearest);
    },
    render(active, stats) {
      enabled = active;
      total = stats.total;
      count = stats.count;
      baseLabel = average.getAttribute('aria-label');
      baseHint = slotHint.lastChild.textContent;
      selected = enabled ? all.find(card => card.matches('[aria-pressed=true]')) : null;
      if (!enabled) dragging = null;
      point(dragging || selected, target, true);
    },
    drag(button, over) {
      if (!enabled) return;
      dragging = button;
      point(dragging || selected, over);
    },
    placed(button, reordered) {
      if (!enabled) return;
      workspace.toggleAttribute('data-placed', true);
      feedback(reordered ? 'Порядок карт изменён' : name(button) + ' теперь в колоде');
    },
    reject(button, bounds) {
      if (!enabled) return;
      bounceBack(button, bounds);
      button.toggleAttribute('data-rejected', true);
      feedback('Отпусти над другой картой');
    },
  };
}
