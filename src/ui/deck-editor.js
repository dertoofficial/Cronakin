import { canBreachWall, decks, defaultDeck, maxDeckCards, units, validDeckCards } from '../data/units.js';
import { createCardPortrait } from './card-portrait.js';
import { profiles } from '../data/profiles.js';
import { createStatIcon } from './stat-icons.js';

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

function cardParts(kind) {
  const portrait = createCardPortrait(kind);
  const name = document.createElement('strong');
  const cost = document.createElement('span');
  cost.className = 'card-price';
  if (kind) {
    name.textContent = units[kind].name;
    cost.append(createStatIcon('mana'), String(units[kind].cost));
    cost.setAttribute('aria-label', units[kind].cost + ' маны');
  } else {
    name.textContent = 'Пустой слот';
    cost.hidden = true;
  }
  return [portrait, name, cost];
}

function setupFormatPicker(dialog, onChange) {
  const preference = 'kingdom.deckFormat';
  let selected = 'classic';
  try { if (localStorage.getItem(preference) === 'experimental') selected = 'experimental'; }
  catch { /* The preference can still last for this session. */ }
  dialog.dataset.deckFormat = selected;
  const bar = document.createElement('div');
  bar.className = 'deck-library-bar';
  const tabs = dialog.querySelector('.guide-tabs');
  tabs.before(bar);
  const picker = document.createElement('details');
  picker.className = 'deck-format-picker';
  const summary = document.createElement('summary');
  const glyph = document.createElement('i');
  glyph.className = 'ui-icon';
  glyph.dataset.icon = 'deck';
  glyph.setAttribute('aria-hidden', 'true');
  summary.append(glyph, 'Вид колоды');
  const formats = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = 'Формат редактора';
  formats.append(legend);
  for (const [id, caption] of [['classic', 'Классика'], ['experimental', 'Экспериментальный (beta)']]) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'deck-format';
    input.value = id;
    input.checked = selected === id;
    label.append(input, caption);
    input.addEventListener('change', () => {
      dialog.dataset.deckFormat = id;
      try { localStorage.setItem(preference, id); } catch { /* Use the selected view for now. */ }
      onChange();
      picker.open = false;
      summary.focus();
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
  const options = document.querySelector('#deck-options');
  const lineup = document.querySelector('#deck-lineup');
  const collection = document.querySelector('#deck-collection');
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
  const inputs = new Map();
  const collectionCards = new Map();
  const drafts = new Map();
  let owner = 0;
  let error = '';
  let pending = false;
  let session = 0;
  let defaults = false;
  let cardToPlace = null;

  slotHint.setAttribute('aria-live', 'polite');
  setupFormatPicker(dialog, () => {
    cardToPlace = null;
    error = '';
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
      owner = index;
      cardToPlace = null;
      error = '';
      render();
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
        slots: Array.from({ length: maxDeckCards }, (_, index) => startingCards[index] ?? null),
        activeSlot: null,
      });
    }
    return drafts.get(side);
  }

  function editComposition() {
    const draft = draftFor(owner);
    if (draft.choice !== 'custom') {
      const cards = choices[draft.choice].cards;
      draft.slots = Array.from({ length: maxDeckCards }, (_, i) => cards[i] ?? null);
      draft.choice = 'custom';
    }
    return draft;
  }

  function placeCard(index, kind) {
    const draft = editComposition();
    const previous = draft.slots.indexOf(kind);
    if (previous >= 0 && previous !== index) draft.slots[previous] = draft.slots[index];
    draft.slots[index] = kind;
    draft.activeSlot = null;
    cardToPlace = null;
    error = '';
    render();
  }

  for (const [id, choice] of Object.entries(choices)) {
    const label = document.createElement('label');
    label.className = 'deck-option';
    const input = document.createElement('input');
    input.className = 'screen-reader';
    input.type = 'radio';
    input.name = 'deck-preset';
    input.value = id;
    label.append(input, choice.name);
    input.addEventListener('change', () => {
      const draft = draftFor(owner);
      draft.choice = id;
      draft.activeSlot = null;
      cardToPlace = null;
      error = '';
      render();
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
      editComposition().activeSlot = index;
      error = '';
      render();
    });
    item.append(button);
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
    card.append(portrait, detail, cost);
    card.addEventListener('click', () => {
      if (!activeDeck(owner).editable || pending) return;
      const draft = draftFor(owner);
      const displayed = draft.choice === 'custom' ? draft.slots : choices[draft.choice].cards;
      const empty = Array.from({ length: maxDeckCards }, (_, i) => displayed[i]).findIndex(item => !item);
      const index = draft.activeSlot ?? empty;
      if (index === -1) {
        if (dialog.dataset.deckFormat === 'experimental') {
          cardToPlace = cardToPlace === kind ? null : kind;
          error = '';
        } else error = 'Выбери слот, чтобы поменять бойца.';
        render();
        return;
      }
      placeCard(index, kind);
    });
    item.append(card);
    collection.append(item);
    collectionCards.set(kind, { card, membership, name: spec.name });
  }

  function render() {
    if (!dialog.open) return;
    const { deck, editable, reason } = activeDeck(owner);
    const draft = draftFor(owner);
    const isCustom = draft.choice === 'custom';
    const cards = !editable ? deck.cards : isCustom ? draft.slots : choices[draft.choice].cards;
    const filled = cards.filter(Boolean);
    const changing = editable && !pending;
    if (!changing) cardToPlace = null;
    lineup.classList.toggle('choosing-slot', Boolean(cardToPlace));
    ownerField.hidden = !defaults;
    kingdoms.forEach((button, index) => {
      button.setAttribute('aria-pressed', index === owner);
      button.disabled = pending;
    });
    const kingdom = owner === 0 ? 'Синие' : 'Красные';
    side.textContent = defaults
      ? (owner === 0 ? 'Колода по умолчанию для сетевой игры и синих в игре на одном экране.' : 'Колода по умолчанию для красных в игре на одном экране.')
      : kingdom + ' · Колода этого матча';
    confirm.textContent = defaults ? 'Сохранить по умолчанию' : 'Применить к матчу';
    title.textContent = choices[draft.choice].name;
    const total = filled.reduce((sum, kind) => sum + units[kind].cost, 0);
    average.textContent = filled.length ? 'Ср. мана ' + averageFormat.format(total / filled.length) : 'Ср. мана —';

    for (const [id, input] of inputs) {
      input.checked = id === draft.choice;
      input.disabled = !changing;
    }
    slots.forEach((button, index) => {
      const kind = cards[index] ?? '';
      if (button.dataset.kind !== kind) {
        button.dataset.kind = kind;
        button.dataset.rarity = profiles[kind]?.rarity ?? '';
        button.replaceChildren(...cardParts(kind));
      }
      button.disabled = !changing;
      button.setAttribute('aria-pressed', isCustom && draft.activeSlot === index);
      button.setAttribute('aria-label', 'Слот ' + (index + 1) + ': ' + (kind ? units[kind].name + ', ' + profiles[kind].rarity + ' редкость, ' + units[kind].cost + ' маны' : 'пусто'));
    });
    for (const [kind, { card, membership, name }] of collectionCards) {
      const included = filled.includes(kind);
      card.disabled = !changing;
      card.dataset.included = included;
      if (dialog.dataset.deckFormat === 'experimental') card.setAttribute('aria-pressed', cardToPlace === kind);
      else card.removeAttribute('aria-pressed');
      card.setAttribute('aria-label', name + ', ' + units[kind].cost + ' маны' + (included ? ', в колоде' : ''));
      membership.textContent = included ? 'В колоде' : 'В коллекции';
    }

    slotActions.hidden = !editable;
    const index = draft.activeSlot;
    if (cardToPlace) slotHint.textContent = units[cardToPlace].name + ' · выбери место в колоде.';
    else if (index === null) slotHint.textContent = dialog.dataset.deckFormat === 'experimental'
      ? 'Выбери карту из коллекции, затем место в колоде.' : 'Выбери слот и карту из коллекции.';
    else slotHint.textContent = 'Слот ' + (index + 1) + ' выбран. Нажми на карту.';
    remove.hidden = index === null;
    remove.disabled = !changing || index === null || !draft.slots[index];
    const missingSiege = !filled.some(canBreachWall);
    confirm.disabled = !editable || pending || missingSiege || Boolean(cardToPlace);
    feedback.textContent = pending ? 'Сохраняем…' : error || reason ||
      (missingSiege ? 'Для осады добавь мечника, лучника или копьеносца.'
        : filled.length + ' из ' + maxDeckCards + ' карт');
  }

  function open(editDefaults) {
    session++;
    defaults = editDefaults;
    owner = defaults ? 0 : getContext().owner;
    cardToPlace = null;
    drafts.clear();
    error = '';
    pending = false;
    dialog.showModal();
    render();
    const selected = inputs.get(draftFor(owner).choice);
    (selected.disabled ? document.querySelector('#deck-editor-tab') : selected).focus();
  }

  remove.addEventListener('click', () => {
    const draft = draftFor(owner);
    const index = draft.activeSlot;
    if (remove.disabled || index === null) return;
    draft.slots[index] = null;
    error = '';
    render();
    slots[index].focus();
  });
  confirm.addEventListener('click', async () => {
    if (confirm.disabled) return;
    const activeSession = session;
    const selectedOwner = owner;
    const draft = draftFor(owner);
    const command = { type: 'deck', deckId: draft.choice };
    if (draft.choice === 'custom') command.cards = draft.slots.filter(Boolean);
    pending = true;
    error = '';
    render();
    let result;
    try {
      result = defaults ? saveLocalDeck(selectedOwner, command) : await save(command, selectedOwner);
    } catch {
      result = { ok: false, message: 'Не удалось сохранить колоду. Попробуй ещё раз.' };
    }
    if (activeSession !== session) return;
    pending = false;
    if (result.ok) dialog.close();
    else error = result.message;
    render();
  });
  dialog.addEventListener('cancel', event => {
    if (pending) event.preventDefault();
    else if (cardToPlace) {
      event.preventDefault();
      const card = collectionCards.get(cardToPlace).card;
      cardToPlace = null;
      render();
      card.focus();
    }
  });
  document.querySelector('#deck-close').addEventListener('click', () => { if (!pending) dialog.close(); });
  document.querySelector('#deck-menu').addEventListener('click', () => open(false));
  document.querySelector('#start-deck').addEventListener('click', () => open(true));
  return { render, close: () => dialog.close() };
}
