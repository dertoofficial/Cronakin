import { canBreachWall, decks, defaultDeck, maxDeckCards, units, validDeckCards } from '../data/units.js';
import { createCardPortrait } from './card-portrait.js';
import { cardPreview, profiles } from '../data/profiles.js';
import { createStatIcon } from './stat-icons.js';
import { dealCards, rememberCards, saveFeedback } from './deck-motion.js';
import { setupExchange } from './deck-exchange.js';
import { setupDiscardPrompt } from './deck-discard.js';

const choices = { ...decks, custom: { name: 'Своя колода' } };
const averageFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
const storageKey = owner => 'kingdom-active-deck:' + owner;

export function savedLocalDeck(owner) {
  try {
    const previous = JSON.parse(localStorage.getItem(storageKey(owner)));
    if (validDeckCards(previous)) return { type: 'deck', deckId: 'custom', cards: previous };
    if (typeof previous === 'string' && Object.hasOwn(decks, previous)) {
      return { type: 'deck', deckId: previous };
    }
  } catch { /* Storage may be unavailable. */ }
  return null;
}

function saveLocalDeck(owner, command) {
  try {
    localStorage.setItem(storageKey(owner), JSON.stringify(command.cards ?? command.deckId));
    if (command.cards) localStorage.setItem(storageKey(owner) + ':custom', JSON.stringify(command.cards));
    return { ok: true };
  } catch { return { ok: false, message: 'Не удалось сохранить колоду на этом устройстве.' }; }
}

function savedCustomCards(owner) {
  try {
    const cards = JSON.parse(localStorage.getItem(storageKey(owner) + ':custom'));
    return validDeckCards(cards) ? cards : null;
  } catch { return null; }
}

function deckCommand(draft) {
  const command = { type: 'deck', deckId: draft.choice };
  if (command.deckId === 'custom') command.cards = draft.slots.filter(Boolean);
  return command;
}

// Keep both local drafts when a player customises two kingdoms in one visit.
// Match and room changes still send a single command for the current side.
function saveDefaults(owner, command, other) {
  const result = saveLocalDeck(owner, command);
  return result.ok && other?.dirty ? saveLocalDeck(1 - owner, deckCommand(other)) : result;
}

function symbol(id) {
  const icon = document.createElement('i');
  icon.className = 'deck-symbol';
  icon.dataset.symbol = id;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

// Slots and reserve cards feed the same swap command for clicks and dragging.
// A finger can lift the portrait. The rest of the card remains scrollable.
function setupDrag(dialog, workspace, slots, place, exchange) {
  let drag;
  let blockedPointer;
  let frame;

  function clear() {
    if (!drag) return;
    cancelAnimationFrame(frame);
    // Escape can cancel a press before the card has crossed the drag threshold.
    blockedPointer = drag.id;
    drag.source.classList.remove('deck-dragging');
    drag.target?.classList.remove('deck-drop');
    drag.ghost?.remove();
    const { id } = drag;
    if (drag.ghost) exchange.drag(null);
    drag = null;
    if (workspace.hasPointerCapture(id)) workspace.releasePointerCapture(id);
  }

  workspace.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    // A mouse released outside the window before capture may never send up.
    if (drag && drag.id !== event.pointerId) return;
    clear();
    blockedPointer = undefined;
    if (event.pointerType === 'touch' && !event.target.closest('.card-portrait')) return;
    const source = event.target.closest('.deck-slot:enabled, .collection-card:enabled');
    if (!source?.dataset.kind) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, source, kind: source.dataset.kind };
  });

  function slotAt(x, y) {
    const element = document.elementFromPoint(x, y);
    if (dialog.dataset.deckFormat === 'experimental' && drag.source.classList.contains('deck-slot')) {
      const reserve = element?.closest('.collection-card:enabled');
      if (reserve) return reserve;
    }
    return element?.closest('#deck-lineup li')?.querySelector('.deck-slot:enabled');
  }

  // Scrolling can move a different slot under a stationary pointer. Keep the
  // highlight synchronized with the actual drop point, including wheel input.
  function track(now) {
    const { x, y, source, kind } = drag;
    if (!dialog.open || source.disabled || source.dataset.kind !== kind || !source.getClientRects().length) {
      clear();
      return;
    }
    // In short landscape windows the whole editor panel scrolls instead.
    const viewport = workspace.scrollHeight > workspace.clientHeight ? workspace : workspace.parentElement;
    if (viewport.scrollHeight > viewport.clientHeight) {
      const area = viewport.getBoundingClientRect();
      const edge = Math.min(44, area.height / 4);
      if (edge && x >= area.left && x <= area.right) {
        const offset = Math.max(0, y - area.bottom + edge) - Math.max(0, area.top + edge - y);
        const elapsed = Math.min(40, now - (drag.lastFrame ?? now));
        const speed = Math.min(1, Math.abs(offset) / edge);
        if (speed) viewport.scrollTop += Math.sign(offset) * Math.max(1, speed * elapsed * .68);
      }
    }
    drag.lastFrame = now;
    const slot = slotAt(x, y);
    if (slot !== drag.target) {
      drag.target?.classList.remove('deck-drop');
      drag.target = slot;
      if (slot && slot.dataset.kind !== kind) slot.classList.add('deck-drop');
      exchange.drag(source, slot);
    }
    frame = requestAnimationFrame(track);
  }

  function move(event) {
    if (event.pointerId !== drag?.id) return;
    if (!(event.buttons & 1)) return clear();
    const { clientX: x, clientY: y } = event;
    if (!drag.ghost) {
      if (Math.hypot(x - drag.x, y - drag.y) < 7) return;
      workspace.setPointerCapture(drag.id);
      const ghost = createCardPortrait(drag.kind);
      ghost.classList.add('deck-float');
      ghost.dataset.kind = drag.kind;
      dialog.append(ghost);
      drag.ghost = ghost;
      drag.source.classList.add('deck-dragging');
      exchange.drag(drag.source);
      frame = requestAnimationFrame(track);
    }
    drag.x = x;
    drag.y = y;
    drag.ghost.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%, -52%) rotate(5deg)';
  }

  // Listen on the window until the pointer crosses threshold, so a click on a
  // card still goes to its own button and a release outside leaves no drag.
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', event => {
    if (event.pointerId !== drag?.id) return;
    const { source, kind, ghost } = drag;
    const target = ghost && slotAt(event.clientX, event.clientY);
    const bounds = ghost?.getBoundingClientRect();
    clear();
    if (!ghost) {
      blockedPointer = undefined; // A normal tap should still select the card.
      return;
    }
    if (source.disabled || source.dataset.kind !== kind || !dialog.open) return;
    const index = slots.indexOf(target);
    if (index >= 0 && target.dataset.kind !== kind) place(index, kind, { kind, bounds });
    else if (target && index < 0 && slots.includes(source)) place(slots.indexOf(source), target.dataset.kind, { kind, bounds });
    else if (!target) exchange.reject(source, bounds);
  });
  workspace.addEventListener('click', event => {
    if (blockedPointer != null && event.detail && (event.pointerId == null || event.pointerId === blockedPointer)) {
      event.preventDefault();
      event.stopPropagation();
      blockedPointer = undefined;
    }
  }, true);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  // On touch, capture transfers from the pressed portrait to the workspace.
  // Ignore the former's bubbling lostpointercapture and unrelated fingers.
  workspace.addEventListener('lostpointercapture', event => {
    if (event.target === workspace && event.pointerId === drag?.id) clear();
  });
  window.addEventListener('pointercancel', event => {
    if (event.pointerId === drag?.id) clear();
  });
  dialog.addEventListener('close', clear);
  return () => {
    if (!drag) return false;
    clear();
    return true;
  };
}

function cardParts(kind) {
  const portrait = createCardPortrait(kind);
  const name = document.createElement('strong');
  const cost = document.createElement('span');
  cost.className = 'card-price';
  if (kind) {
    name.textContent = units[kind].name;
    const amount = document.createElement('span');
    amount.textContent = units[kind].cost;
    cost.append(createStatIcon('mana'), amount);
    cost.setAttribute('aria-label', units[kind].cost + ' маны');
  } else {
    name.textContent = 'Пустой слот';
    cost.hidden = true;
  }
  return [portrait, name, cost];
}

// The button stays put while its illustrated face can lift or rock.
function face(...parts) {
  const node = document.createElement('span');
  node.className = 'deck-face';
  node.append(...parts);
  return node;
}

function battleStats(kind, research) {
  const stats = document.createElement('span');
  stats.className = 'slot-stats';
  if (kind) {
    const { hp, passive } = units[kind];
    const { damage, income, rangedDamage, unarmedDamage } = cardPreview(kind, research);
    const second = rangedDamage ?? unarmedDamage;
    const value = document.createElement('span');
    value.textContent = passive ? '+' + income : averageFormat.format(damage) +
      (second != null ? ' / ' + averageFormat.format(second) : '');
    if (passive ? income > 1 : damage > units[kind].damage) value.className = 'upgraded-stat';
    stats.title = hp + ' HP · ' + (passive ? 'Доход ' + value.textContent + ' за ход' : 'Урон ' + value.textContent);
    if (unarmedDamage != null) stats.title = hp + ' HP · щит ' + units[kind].equipmentHp +
      ' HP · урон со щитом ' + averageFormat.format(damage) + ', без щита ' + averageFormat.format(unarmedDamage);
    stats.append(createStatIcon('health'), String(hp), createStatIcon(passive ? 'income' : 'damage'), value);
  }
  return stats;
}

const reserveTraits = {
  guard: 'Щит на ' + units.guard.equipmentHp + ' HP полностью поглощает удар, который его ломает. Без щита Страж бьёт сильнее и делает выпад на две клетки.',
  sword: 'Пробивает стену в ближнем бою. В стойке щита получает на 2 меньше урона от следующего удара.',
  bow: 'Стреляет по бойцам и стенам. Прицельный выстрел проходит сквозь деревья и камни.',
  potion: 'Лечит себя и союзников. Тратит действие на бросок по области 3 × 3.',
  miner: 'Добывает ману пять ходов подряд. Для призыва нужно свободное рабочее место.',
  spear: 'Бьёт вблизи и бросает копьё на две клетки. С «Перелётом» прыгает на третью клетку по прямой.',
};

function setupFormatPicker(dialog, onChange) {
  const preference = 'kingdom.deckFormat';
  let selected = 'classic';
  try { if (localStorage.getItem(preference) === 'experimental') selected = 'experimental'; }
  catch { /* The preference can still last for this session. */ }
  dialog.dataset.deckFormat = selected;
  const bar = document.createElement('div');
  bar.className = 'deck-library-bar';
  const tabs = dialog.querySelector('.guide-tabs');
  dialog.querySelector('#deck-close').before(bar);
  dialog.querySelector('#deck-menu-title').parentNode.classList.add('screen-reader');
  dialog.querySelector('.deck-dialog-foot').prepend(dialog.querySelector('#deck-side'));
  dialog.querySelector('#deck-owner-label').classList.add('screen-reader');
  dialog.querySelector('#deck-preview-title').after(dialog.querySelector('#deck-feedback'));
  const picker = document.createElement('details');
  picker.className = 'deck-format-picker';
  const summary = document.createElement('summary');
  const glyph = symbol('layout');
  dialog.querySelector('#deck-editor-tab').prepend(symbol('cards'));
  dialog.querySelector('#guide-tab').prepend(symbol('book'));
  const caption = document.createElement('span');
  caption.textContent = selected === 'experimental' ? 'Раскладка 2 × 2' : 'Раскладка';
  summary.setAttribute('aria-label', 'Раскладка редактора');
  summary.append(glyph, caption);
  const formats = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = 'Формат редактора';
  formats.append(legend);
  for (const [id, text] of [['classic', 'Классика'], ['experimental', 'Экспериментальный (beta)']]) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'deck-format';
    input.value = id;
    input.checked = selected === id;
    label.append(input, symbol(id), text);
    input.addEventListener('change', () => {
      dialog.dataset.deckFormat = id;
      caption.textContent = id === 'experimental' ? 'Раскладка 2 × 2' : 'Раскладка';
      onChange();
      dealCards([...dialog.querySelectorAll('#deck-lineup li')]);
      try { localStorage.setItem(preference, id); } catch { /* Use the selected view for now. */ }
      picker.open = false;
      summary.focus();
    });
    label.addEventListener('click', event => {
      if (event.target === input && input.value === dialog.dataset.deckFormat) {
        picker.open = false;
        summary.focus();
      }
    });
    formats.append(label);
  }
  picker.append(summary, formats);
  bar.append(tabs, picker);
  dialog.addEventListener('pointerdown', event => { if (!picker.contains(event.target)) picker.open = false; });
  dialog.addEventListener('close', () => { picker.open = false; });
  picker.addEventListener('keydown', event => {
    if (event.key === 'Escape' && picker.open) {
      event.preventDefault();
      event.stopPropagation();
      picker.open = false;
      summary.focus();
    }
  });
}

export function initDeckEditor({ getContext, getDeck, save }) {
  const dialog = document.querySelector('#deck-dialog');
  const askDiscard = setupDiscardPrompt(dialog);
  const options = document.querySelector('#deck-options');
  const lineup = document.querySelector('#deck-lineup');
  const collection = document.querySelector('#deck-collection');
  const libraryHeading = document.querySelector('#deck-collection-title');
  const experimental = () => dialog.dataset.deckFormat === 'experimental';
  const workspace = dialog.querySelector('.deck-workspace');
  const ownerField = document.querySelector('#deck-owner');
  const player = document.querySelector('#deck-player');
  const side = document.querySelector('#deck-side');
  const title = document.querySelector('#deck-preview-title');
  const average = document.querySelector('#deck-average');
  const slotActions = document.querySelector('#deck-slot-actions');
  const slotHint = document.querySelector('#deck-slot-hint');
  const remove = document.querySelector('#deck-remove');
  const feedback = document.querySelector('#deck-feedback');
  const confirm = document.querySelector('#deck-save');
  const exit = document.createElement('button');
  exit.type = 'button';
  exit.className = 'deck-return';
  exit.textContent = 'К матчу';
  exit.addEventListener('click', () => dialog.close());
  confirm.after(exit);
  side.setAttribute('role', 'status');
  const inputs = new Map();
  const collectionCards = new Map();
  const drafts = new Map();
  let owner = 0;
  let error = '';
  let pending = false;
  let session = 0;
  let defaults = false;
  let cardToPlace = null;

  const undo = document.createElement('button');
  undo.type = 'button';
  undo.className = 'deck-undo';
  undo.title = 'Отменить изменение в этой колоде (Ctrl+Z)';
  undo.setAttribute('aria-label', 'Отменить изменение в этой колоде');
  undo.setAttribute('aria-keyshortcuts', 'Control+Z Meta+Z');
  undo.append(symbol('undo'), 'Отменить');
  const cancelPick = document.createElement('button');
  cancelPick.type = 'button';
  cancelPick.className = 'deck-clear-pick';
  cancelPick.title = 'Снять выбор (Esc)';
  cancelPick.setAttribute('aria-label', 'Снять выбор');
  cancelPick.setAttribute('aria-keyshortcuts', 'Escape');
  cancelPick.append('Снять выбор');
  cancelPick.addEventListener('click', clearPick);
  const tools = document.createElement('div');
  tools.className = 'deck-edit-tools';
  tools.append(remove, undo, cancelPick);
  slotActions.append(tools);
  remove.replaceChildren(symbol('remove'), 'Убрать');
  remove.title = 'Убрать карту в резерв';
  remove.setAttribute('aria-label', remove.title);
  slotHint.setAttribute('aria-live', 'polite');
  setupFormatPicker(dialog, () => {
    workspace.scrollTop = 0;
    render();
  });

  function activeDeck(side) {
    if (!defaults) return getDeck(side);
    const command = savedLocalDeck(side);
    const id = command?.deckId ?? defaultDeck;
    return { editable: true, deck: { id, name: choices[id].name, cards: command?.cards ?? choices[id].cards } };
  }

  const kingdoms = ['Синие', 'Красные'].map((name, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'deck-kingdom';
    button.append(createStatIcon(index === 0 ? 'blue' : 'red'), name);
    button.addEventListener('click', () => {
      draftFor(owner).activeSlot = null;
      owner = index;
      cardToPlace = null;
      error = '';
      render();
      workspace.scrollTop = 0;
    });
    player.append(button);
    return button;
  });

  function draftFor(side) {
    if (!drafts.has(side)) {
      const deck = activeDeck(side).deck;
      const saved = defaults ? savedCustomCards(side) : null;
      const startingCards = deck.id === 'custom' ? deck.cards : saved ?? deck.cards;
      drafts.set(side, {
        choice: deck.id,
        history: [],
        get dirty() {
          const first = this.history[0];
          return Boolean(first && (first.choice !== this.choice ||
            (this.choice === 'custom' && this.slots.some((kind, i) => first.slots[i] !== kind))));
        },
        slots: Array.from({ length: maxDeckCards }, (_, index) => startingCards[index] ?? null),
        activeSlot: null,
      });
    }
    return drafts.get(side);
  }

  function remember() {
    const draft = draftFor(owner);
    draft.history.push({ choice: draft.choice, slots: [...draft.slots] });
    return draft;
  }

  function clearPick() {
    const draft = draftFor(owner);
    const source = cardToPlace ? collectionCards.get(cardToPlace).card : slots[draft.activeSlot];
    if (!source) return;
    draft.activeSlot = null;
    cardToPlace = null;
    render();
    source.focus({ preventScroll:true });
  }

  function undoChange() {
    if (undo.disabled || workspace.closest('[hidden]')) return;
    const draft = draftFor(owner);
    const previous = draft.history.pop();
    if (!previous) return;
    Object.assign(draft, previous, { activeSlot: null });
    cardToPlace = null;
    error = '';
    render();
    if (undo.disabled) slots[0].focus({ preventScroll: true });
  }

  undo.addEventListener('click', undoChange);
  dialog.addEventListener('keydown', event => {
    if (experimental() && !workspace.closest('[hidden]') && !dialog.querySelector('details[open]') &&
        !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      if (event.key.startsWith('Arrow') && exchange.navigate(event.target, event.key)) {
        event.preventDefault();
      }
    }
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyZ' && !event.shiftKey && !undo.disabled && !workspace.closest('[hidden]')) {
      event.preventDefault();
      undoChange();
    }
  });

  function editComposition() {
    const draft = remember();
    if (draft.choice !== 'custom') {
      const cards = choices[draft.choice].cards;
      draft.slots = Array.from({ length: maxDeckCards }, (_, i) => cards[i] ?? null);
      draft.choice = 'custom';
    }
    return draft;
  }

  let fromDrop;
  function placeCard(index, kind, dragOrigin) {
    if (slots[index].dataset.kind === kind) {
      draftFor(owner).activeSlot = null;
      cardToPlace = null;
      render();
      return;
    }
    const draft = editComposition();
    const previous = draft.slots.indexOf(kind);
    if (previous >= 0 && previous !== index) draft.slots[previous] = draft.slots[index];
    draft.slots[index] = kind;
    fromDrop = dragOrigin;
    draft.activeSlot = null;
    cardToPlace = null;
    error = '';
    render();
    exchange.placed(slots[index], previous >= 0);
    if (experimental()) slots[index].focus({ preventScroll:true });
    else slots[index].scrollIntoView({ block: 'nearest' });
  }

  for (const [id, choice] of Object.entries(choices)) {
    const label = document.createElement('label');
    label.className = 'deck-option';
    const input = document.createElement('input');
    input.className = 'screen-reader';
    input.type = 'radio';
    input.name = 'deck-preset';
    input.value = id;
    label.append(input, symbol(id), choice.name);
    input.addEventListener('change', () => {
      const draft = remember();
      draft.choice = id;
      draft.activeSlot = null;
      cardToPlace = null;
      error = '';
      render();
      workspace.scrollTop = 0;
    });
    options.append(label);
    inputs.set(id, input);
  }

  const slots = Array.from({ length: maxDeckCards }, (_, index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.className = 'deck-slot';
    button.type = 'button';
    button.addEventListener('click', () => {
      if (cardToPlace) {
        placeCard(index, cardToPlace);
        return;
      }
      const draft = draftFor(owner);
      const from = draft.activeSlot;
      if (from !== null && from !== index) {
        const kind = slots[from].dataset.kind;
        if (kind) return placeCard(index, kind);
        if (button.dataset.kind) return placeCard(from, button.dataset.kind);
      }
      draft.activeSlot = from === index ? null : index;
      error = '';
      render();
      if (!experimental() && draft.activeSlot !== null) collection.scrollIntoView({ block: 'nearest' });
    });
    const inspect = document.createElement('a');
    inspect.href = '#guide-panel';
    inspect.className = 'deck-inspect';
    inspect.append(symbol('inspect'));
    item.append(button, inspect);
    lineup.append(item);
    return button;
  });

  for (const [kind, spec] of Object.entries(units)) {
    const item = document.createElement('li');
    const card = document.createElement('button');
    card.className = 'collection-card';
    card.type = 'button';
    card.dataset.kind = kind;
    card.dataset.rarity = profiles[kind]?.rarity ?? '';
    const [portrait, name, cost] = cardParts(kind);
    const detail = document.createElement('span');
    const membership = document.createElement('span');
    membership.className = 'collection-membership';
    detail.append(name, membership);
    const trait = document.createElement('span');
    trait.className = 'reserve-trait';
    trait.textContent = reserveTraits[kind];
    const action = document.createElement('span');
    action.className = 'reserve-action';
    detail.className = 'collection-detail';
    card.append(face(portrait, detail, cost, trait, action));
    card.addEventListener('click', () => {
      if (!activeDeck(owner).editable || pending) return;
      const draft = draftFor(owner);
      const displayed = draft.choice === 'custom' ? draft.slots : choices[draft.choice].cards;
      const empty = Array.from({ length: maxDeckCards }, (_, i) => displayed[i]).findIndex(item => !item);
      const index = draft.activeSlot ?? empty;
      if (index === -1) {
        cardToPlace = cardToPlace === kind ? null : kind;
        error = '';
        render();
        if (cardToPlace && !experimental()) lineup.scrollIntoView({ block: 'nearest' });
        return;
      }
      placeCard(index, kind);
    });
    const inspect = document.createElement('a');
    inspect.className = 'deck-inspect';
    inspect.href = '#guide-panel';
    inspect.title = 'Открыть в справочнике · ' + spec.name;
    inspect.setAttribute('aria-label', inspect.title);
    inspect.dataset.inspect = kind;
    inspect.append(symbol('inspect'));
    item.append(card, inspect);
    collection.append(item);
    collectionCards.set(kind, { card, detail, membership, action, name: spec.name });
  }

  const exchange = setupExchange({ workspace, slots, collectionCards, average, averageFormat, slotHint, title });
  const cancelDrag = setupDrag(dialog, workspace, slots, placeCard, exchange);

  let renderedResearch;
  function render(opening = false) {
    if (!dialog.open) return;
    const { deck, editable, reason } = activeDeck(owner);
    const draft = draftFor(owner);
    const other = defaults && drafts.get(1 - owner);
    const isCustom = draft.choice === 'custom';
    const cards = !editable ? deck.cards : isCustom ? draft.slots : choices[draft.choice].cards;
    const finishFlight = opening === true ? null : rememberCards(slots, cards, collectionCards, fromDrop, experimental());
    fromDrop = null;
    const filled = cards.filter(Boolean);
    const reserveMode = experimental();
    const reserveSize = collectionCards.size - filled.length;
    collection.dataset.count = reserveSize;
    libraryHeading.textContent = reserveMode ? 'Резерв' : 'Коллекция';
    const changing = editable && !pending;
    if (!changing) {
      cardToPlace = null;
      draft.activeSlot = null;
    }
    lineup.classList.toggle('choosing-slot', Boolean(cardToPlace));
    cancelPick.hidden = !reserveMode || !(cardToPlace || draft.activeSlot !== null);
    undo.hidden = !cancelPick.hidden;
    undo.disabled = !changing || !draft.history.length;
    ownerField.hidden = !defaults;
    kingdoms.forEach((button, index) => {
      button.setAttribute('aria-pressed', index === owner);
      button.toggleAttribute('data-dirty', Boolean(drafts.get(index)?.dirty));
      button.disabled = pending;
    });
    const kingdom = owner === 0 ? 'Синие' : 'Красные';
    side.textContent = other?.dirty ? 'Изменения для обоих королевств' : defaults
      ? (owner === 0 ? 'По умолчанию для сети и синих на одном экране' : 'По умолчанию для красных на одном экране')
      : kingdom + ' · Колода этого матча';
    confirm.textContent = other?.dirty ? 'Сохранить обе' : defaults ? 'Сохранить колоду' : 'Применить к матчу';
    confirm.prepend(symbol('save'));
    exit.hidden = !reserveMode || editable;
    confirm.hidden = !exit.hidden;
    title.textContent = 'Боевая колода';
    const total = filled.reduce((sum, kind) => sum + units[kind].cost, 0);
    const mean = filled.length ? averageFormat.format(total / filled.length) : '—';
    average.replaceChildren('В среднем', createStatIcon('mana'), mean);
    average.title = 'Средняя стоимость призыва в мане';
    average.setAttribute('aria-label', average.title + ' ' + mean);

    for (const [id, input] of inputs) {
      input.checked = id === draft.choice;
      input.disabled = !changing;
    }
    const research = dialog.dataset.research.split(' ');
    const upgradesChanged = renderedResearch !== dialog.dataset.research;
    renderedResearch = dialog.dataset.research;
    slots.forEach((button, index) => {
      const kind = cards[index] ?? '';
      if (button.dataset.kind !== kind || upgradesChanged) {
        button.dataset.kind = kind;
        button.dataset.rarity = profiles[kind]?.rarity ?? '';
        const parts = cardParts(kind);
        const marker = document.createElement('span');
        marker.className = 'swap-marker';
        marker.setAttribute('aria-hidden', 'true');
        marker.append(symbol('swap'));
        button.replaceChildren(face(...parts, battleStats(kind, research), marker));
        if (kind) {
          const rarity = document.createElement('span');
          rarity.className = 'deck-rarity';
          rarity.append(symbol(button.dataset.rarity === 'Редкая' ? 'rare' : 'common'), button.dataset.rarity);
          rarity.title = 'Редкость · ' + button.dataset.rarity;
          parts[0].append(rarity);
        }
        const inspect = button.nextElementSibling;
        inspect.hidden = !kind;
        inspect.dataset.inspect = kind;
        inspect.title = kind ? 'Открыть в справочнике · ' + units[kind].name : '';
        inspect.setAttribute('aria-label', inspect.title);
      }
      button.disabled = !changing;
      button.setAttribute('aria-pressed', changing && draft.activeSlot === index);
      button.setAttribute('aria-label', 'Слот ' + (index + 1) + ': ' + (kind ? units[kind].name + ', ' + profiles[kind].rarity + ', ' + units[kind].cost + ' маны' : 'пусто'));
    });
    const index = draft.activeSlot;
    for (const [kind, { card, detail, membership, action, name }] of collectionCards) {
      const included = filled.includes(kind);
      card.parentElement.hidden = reserveMode && included;
      card.disabled = !changing;
      card.dataset.included = included;
      card.nextElementSibling.hidden = included;
      card.setAttribute('aria-pressed', cardToPlace === kind);
      card.setAttribute('aria-label', name + ', ' + units[kind].cost + ' маны' + (included ? ', в колоде' : ''));
      if (upgradesChanged) detail.querySelector('.slot-stats')?.remove();
      if (reserveMode && !included) {
        if (!detail.querySelector('.slot-stats')) {
          detail.append(battleStats(kind, research));
        }
        membership.replaceChildren(symbol(profiles[kind].rarity === 'Редкая' ? 'rare' : 'common'), profiles[kind].rarity);
        const label = cardToPlace === kind ? 'Снять выбор' : cards[index] ? 'Заменить' : 'В колоду';
        action.hidden = !editable;
        if (cardToPlace === kind) action.replaceChildren(symbol('check'), 'Выбрано');
        else action.replaceChildren(symbol('swap'), label);
        card.setAttribute('aria-label', name + ', ' + units[kind].cost + ' маны, в резерве' + (editable ? '. ' + label : ''));
      } else {
        membership.textContent = included ? 'В колоде' : 'В резерве';
        if (included) membership.prepend(symbol('check'));
      }
    }

    slotActions.hidden = !editable;
    if (reserveMode) {
      slotHint.textContent = filled.length < maxDeckCards ? 'Выбери карту из резерва'
        : 'Перетащи карту или нажми на две по очереди';
    } else if (cardToPlace) slotHint.textContent = units[cardToPlace].name + ' · выбери место в колоде';
    else if (index === null) slotHint.textContent = filled.length === maxDeckCards
      ? 'Перетащи портрет или выбери две карты для обмена.' : 'Выбери карту в коллекции, чтобы занять свободное место.';
    else slotHint.textContent = 'Слот ' + (index + 1) + ' · выбери карту в колоде или коллекции';
    slotHint.prepend(symbol('swap'));
    remove.hidden = index === null || !cards[index];
    remove.disabled = !changing || index === null || !cards[index];
    const missingSiege = !filled.some(canBreachWall);
    const otherMissingSiege = other?.dirty && other.choice === 'custom' && !other.slots.some(canBreachWall);
    confirm.disabled = !editable || pending || missingSiege || otherMissingSiege || Boolean(cardToPlace);
    const warning = error || reason || (missingSiege && 'Для осады добавь мечника, лучника, копьеносца или стража.')
      || (otherMissingSiege && 'Добавь бойца для осады в колоду ' + (owner ? 'синих.' : 'красных.'));
    side.classList.toggle('deck-warning', Boolean(reserveMode && warning));
    if (!warning && filled.length && !filled.includes('miner')) {
      side.textContent = 'Обоз · +4 маны с 4-го раунда без шахтёров';
      side.title = 'Нужна колода без карты шахтёра и ни одного своего шахтёра на поле. При блокаде обоз не приходит.';
    } else side.removeAttribute('title');
    if (reserveMode && warning) side.textContent = warning;
    feedback.classList.toggle('deck-warning', Boolean(!reserveMode && warning));
    feedback.textContent = pending ? 'Сохраняем…' : (!reserveMode && warning) || filled.length + ' / ' + maxDeckCards;
    exchange.render(reserveMode && changing, { total, count:filled.length });
    finishFlight?.();
  }

  function open(editDefaults) {
    session++;
    defaults = editDefaults;
    owner = defaults ? 0 : getContext().owner;
    cardToPlace = null;
    drafts.clear();
    error = '';
    pending = false;
    dialog.dataset.research = defaults ? '' : getContext().research.join(' ');
    dialog.showModal();
    render(true);
    dealCards(slots.map(button => button.parentElement));
    workspace.scrollTop = 0;
    const selected = inputs.get(draftFor(owner).choice);
    (selected.disabled ? document.querySelector('#deck-editor-tab') : selected).focus();
  }

  remove.addEventListener('click', () => {
    const draft = draftFor(owner);
    const index = draft.activeSlot;
    if (remove.disabled || index === null) return;
    editComposition().slots[index] = null;
    if (experimental()) draft.activeSlot = null;
    error = '';
    render();
    slots[index].focus();
  });
  confirm.addEventListener('click', async () => {
    if (confirm.disabled) return;
    const activeSession = session;
    const selectedOwner = owner;
    const command = deckCommand(draftFor(owner));
    pending = true;
    error = '';
    render();
    let result;
    try {
      result = defaults ? saveDefaults(selectedOwner, command, drafts.get(1 - selectedOwner)) : await save(command, selectedOwner);
    } catch {
      result = { ok: false, message: 'Не удалось сохранить колоду. Попробуй ещё раз.' };
    }
    if (activeSession !== session) return;
    if (result.ok && dialog.open) await saveFeedback(confirm);
    if (activeSession !== session) return;
    pending = false;
    if (result.ok) dialog.close();
    else error = result.message;
    render();
  });
  function requestClose() {
    if (pending) return;
    if (experimental() && [...drafts.values()].some(draft => draft.dirty)) askDiscard();
    else dialog.close();
  }
  function back() {
    if (cancelDrag() || pending) return;
    if (experimental() && workspace.closest('[hidden]')) {
      document.querySelector('#deck-editor-tab').click();
      document.querySelector('#deck-editor-tab').focus();
    }
    else if (cardToPlace || (experimental() && draftFor(owner).activeSlot !== null)) clearPick();
    else requestClose();
  }
  // Chromium can make consecutive native dialog cancel events non-cancelable.
  // Escape must first leave a drag, selection or the guide without losing edits.
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) back();
  });
  dialog.addEventListener('cancel', event => {
    if (event.target !== dialog) return;
    event.preventDefault();
    back();
  });
  document.querySelector('#deck-close').addEventListener('click', requestClose);
  document.querySelector('#deck-menu').addEventListener('click', () => open(false));
  document.querySelector('#start-deck').addEventListener('click', () => open(true));
  return { render, close: () => dialog.close() };
}
