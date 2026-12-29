import { recruitmentCost } from '../game/siege.js';
import { units } from '../data/units.js';
import { owns } from '../game/research.js';
import { deckFor } from '../game/match.js';
import {
  assetList, bankSites, barracksPlot, barracksSites, canRelease, capacity, courierPosition, estate,
  exitSites, expansionClear, expansionCost, houses, remainingShifts, staff, towers, transferLimits,
} from '../game/infrastructure.js';
import { cellKey, distance, minesPerKingdom, thrones, workplaceRow } from '../map/board.js';
import { createStatIcon } from './stat-icons.js';
import { createCardPortrait } from './card-portrait.js';
import { createBarracksLayer } from './barracks.js';

function make(tag, cls, text) {
  const item = document.createElement(tag);
  if (cls) item.className = cls;
  if (text != null) item.textContent = text;
  return item;
}

function icon(id) {
  const el = make('i', 'estate-icon');
  el.dataset.art = id;
  el.setAttribute('aria-hidden', 'true');
  return el;
}


export function estateTargets(state, mode) {
  const owner = state.turn;
  const list = new Map();
  const add = (cell, command) => list.set(cellKey(cell), { marker: 'summon', previewCell: cell, command });
  if (mode.order === 'barracks') {
    for (const cell of barracksSites(state, owner)) {
      const plot = barracksPlot(cell);
      for (let y = plot.y; y < plot.y + plot.height; y++) {
        for (let x = plot.x; x < plot.x + plot.width; x++) add({ x, y }, { ...mode, cell });
      }
    }
    return list;
  }
  if (mode.order === 'bank') {
    for (const cell of bankSites(state, owner)) add(cell, { ...mode, cell });
  } else if (mode.order === 'deploy') {
    const house = houses(state, owner).find(h => distance(h, mode.cell) === 0);
    if (house?.reserve?.[mode.slot]) {
      for (const to of exitSites(state, owner, house)) add(to, { ...mode, to });
    }
  }
  return list;
}

export const orderHint = mode => mode.order === 'bank' ? 'Выбери площадку за своей стеной. Банк и маноноситель займут две клетки.'
  : mode.order === 'barracks' ? 'Выбери участок 4 × 3 с башней. Перетащи карту в казарму, чтобы спрятать бойца.'
  : 'Выбери свободную клетку возле башни. Противник увидит эту казарму до конца матча.';

export function setupEstates({ context, send, choose, place, layer, motion }) {
  const dialog = document.querySelector('#estate-dialog');
  const trigger = document.querySelector('#estate-open');
  const cards = dialog.querySelector('.estate-cards');
  const status = dialog.querySelector('[role=status]');
  const purse = dialog.querySelector('output');
  let amount = 1, busy = false, painted, tab, lastView;
  const pieces = new Map();
  const barracks = createBarracksLayer(place);

  async function submit(order, data = {}, pick = false) {
    if (busy || !context().canAct) return;
    const action = { type: 'estate', order, ...data };
    if (pick) {
      if (!estateTargets(context().match, action).size) {
        status.textContent = 'Нет свободных клеток. Освободи место рядом с башней.';
        return;
      }
      dialog.close();
      choose(action);
      return;
    }
    busy = true;
    const result = await send(action);
    busy = false;
    if (dialog.open) {
      amount = 1;
      show();
      status.textContent = result.ok ? result.state?.lastEvent ?? 'Боец занял место в гарнизоне.' : result.message;
    }
  }

  function show() {
    const { match, owner, canAct } = context();
    const side = estate(match, owner);
    const funds = match.mana[owner];
    const owned = id => owns(match, owner, id);
    const orderButton = (label, art, cost, action, blocked = false) => {
      const button = make('button', 'estate-order');
      button.type = 'button';
      button.disabled = !canAct || blocked || cost > funds;
      if (art) button.append(icon(art));
      button.append(make('span', '', label));
      if (cost) button.append(createStatIcon('mana'), String(cost));
      button.addEventListener('click', action);
      return button;
    };
    function section(title, art, info) {
      const section = make('section', 'estate-card');
      const header = make('h3', '', title);
      header.prepend(icon(art));
      section.append(header, make('p', '', info));
      cards.append(section);
      return section;
    }
    cards.replaceChildren();
    purse.replaceChildren(createStatIcon('mana'), String(funds));
    status.textContent = canAct ? '' : 'Распоряжения доступны в свой ход.';
    if (owned('mineExpansion')) {
      const cost = expansionCost(match, owner);
      const miners = staff(match, owner);
      const open = capacity(match, owner);
      const shifts = side.site && remainingShifts(side.site, match.turnNumber);
      const card = section('Шахта · ' + miners.length + '/' + open, 'mine',
        side.site ? (shifts ? 'Пропуски добычи до открытия · ' + shifts + '. Срок работы заморожен.' : 'В начале следующего хода шахта возобновит работу.')
        : side.expanded ? 'Открыты три новых места за рудой. Призывай шахтёров картой.'
        : 'Ещё три рабочих места за рудой. На время стройки шахта пропустит три начисления.');
      const places = make('div', 'estate-slots');
      for (let i = 0; i < open; i++) places.append(icon(i < miners.length ? 'mine' : 'empty'));
      card.append(places);
      if (owned('teamSpirit')) card.append(make('p', 'estate-perk', 'Командный дух · полная смена даёт каждому шахтёру один дополнительный ход.'));
      if (!side.site && !side.expanded) {
        const blocked = !expansionClear(match, owner);
        card.append(orderButton('Расширить', 'site', cost, () => submit('expand'), blocked));
        if (blocked) card.append(make('p', '', 'Освободи три клетки за рудой.'));
      }
    }
    if (owned('manaBank')) {
      const { bank, courier } = side;
      const card = section(bank ? 'Манобанк · ' + bank.stored + '/10' : 'Манобанк', 'bank',
        bank ? 'Прочность банка ' + bank.hp + '/15 HP. При разрушении запас достанется врагу.'
          : 'Храни до 10 маны вне обычного запаса. Первая постройка включает маноносителя.');
      if (!bank) {
        const blocked = !bankSites(match, owner, true).length;
        card.append(orderButton('Построить', 'bank', 6, () => submit('bank', {}, true), blocked));
        if (blocked) card.append(make('p', '', courier ? 'Освободи место для банка.' : 'Нужны две свободные клетки для банка и маноносителя.'));
      }
      if (bank && !courier) {
        const blocked = !courierPosition(match, owner, bank);
        card.append(orderButton('Нанять заново', 'courier', 5, () => submit('hire'), blocked));
        if (blocked) card.append(make('p', '', 'Освободи место для маноносителя.'));
      }
      if (courier) {
        const text = make('p', 'cargo-note', 'Маноноситель · ' + courier.hp + '/10 HP');
        text.prepend(icon('courier'));
        card.append(text);
        if (courier.cargo) {
          const cargo = courier.cargo;
          card.append(make('p', 'estate-perk', cargo.arrives <= match.turnNumber
            ? 'У носителя ' + cargo.amount + ' маны. Освободи место в запасе к следующему ходу.'
            : 'В пути ' + cargo.amount + ' ед. маны' + (cargo.deposit ? ' в банк.' : ' в запас.') + ' Доставка в начале твоего хода.'));
        } else if (bank) {
          const { deposit: put, withdraw: take } = transferLimits(match, owner);
          amount = Math.min(amount, Math.max(1, put, take));
          const range = make('div', 'cargo-range');
          range.setAttribute('role', 'group');
          range.setAttribute('aria-label', 'Размер груза в единицах маны');
          const deposit = orderButton('Положить', 'in', 0, () => submit('deposit', { amount }), amount > put);
          const withdraw = orderButton('Забрать', 'out', 0, () => submit('withdraw', { amount }), amount > take);
          for (let i = 1; i <= 5; i++) {
            const button = orderButton(String(i), null, 0, () => {
              amount = i;
              for (const item of range.children) item.setAttribute('aria-pressed', String(item === button));
              deposit.disabled = !canAct || amount > put;
              withdraw.disabled = !canAct || amount > take;
            }, i > Math.max(put, take));
            button.setAttribute('aria-pressed', String(i === amount));
            range.append(button);
          }
          const controls = make('div', 'cargo-controls');
          controls.append(deposit, withdraw);
          card.append(make('p', '', 'Выбери груз на один ход'), range, controls);
        }
      }
    }
    if (owned('hiddenSupport')) {
      const list = houses(match, owner);
      const card = section('Казармы · ' + list.length + '/3', 'barracks',
        'Перетащи карту в казарму или призови бойца здесь. Два места на башню. Выпустить резерв можно, когда враг в четырёх клетках от участка. Выход или дальний выстрел раскроет казарму.');
      if (list.length < 3) {
        const blocked = !barracksSites(match, owner).length;
        card.append(orderButton('Выбрать башню', 'banner', 0, () => submit('barracks', {}, true), blocked));
        if (blocked) card.append(make('p', '', 'Нет свободного участка 4 × 3 с башней.'));
      }
      for (const house of list) {
        const cell = { x: house.x, y: house.y };
        const number = towers(owner).findIndex(t => distance(t, cell) === 0) + 1;
        const nearby = canRelease(match, owner, house);
        const ready = nearby && house.reserve.length && exitSites(match, owner, house).length > 0;
        const container = make('div', 'garrison');
        container.dataset.tower = cellKey(cell);
        container.append(make('h4', '', 'Башня ' + number + ' · ' +
          (house.revealed ? 'Раскрыта' : nearby ? 'Враг рядом' : 'Скрыта') + ' · ' + house.reserve.length + '/2'));
        if (nearby && house.reserve.length && !ready) container.append(make('p', '', 'Все выходы заняты.'));
        house.reserve.forEach(({ kind }, slot) => {
          const button = orderButton(units[kind].name + (ready ? ' · Вывести' : ' · В резерве'), null, 0,
            () => submit('deploy', { cell, slot }, true), !ready);
          button.prepend(createCardPortrait(kind));
          container.append(button);
        });
        if (house.reserve.length < 2) {
          const recruits = make('div', 'recruits');
          for (const kind of deckFor(match, owner).cards) {
            if (units[kind].passive) continue;
            const price = recruitmentCost(match, kind);
            if (!Number.isFinite(price)) continue;
            const button = orderButton('', null, price, () => submit('recruit', { cell, kind }));
            button.setAttribute('aria-label', 'В резерв · ' + units[kind].name + ' · ' + price);
            button.title = button.getAttribute('aria-label');
            button.prepend(createCardPortrait(kind));
            recruits.append(button);
          }
          container.append(make('p', '', 'Призвать в резерв'), recruits);
        }
        card.append(container);
      }
    }
  }
  function open(tower) {
    amount = 1;
    show();
    dialog.showModal();
    if (tower) {
      const panel = cards.querySelector('[data-tower="' + cellKey(tower) + '"]');
      if (panel) {
        panel.dataset.focused = '';
        panel.scrollIntoView({ block:'nearest' });
        panel.querySelector('button:enabled')?.focus({ preventScroll:true });
      }
    }
  }
  trigger.addEventListener('click', () => open());
  function draw(state, viewer) {
    const seen = new Set();
    const mark = (id, pos, art, label, extra = '') => {
      seen.add(id);
      let el = pieces.get(id);
      if (!el) {
        el = make('span', 'estate-piece');
        el.append(icon(art), make('b'));
        pieces.set(id, el);
        layer.append(el);
      }
      el.dataset.piece = art;
      el.dataset.side = pos.owner ?? viewer;
      el.className = 'estate-piece ' + extra;
      el.lastChild.textContent = label;
      el.lastChild.hidden = !label;
      place(el, pos);
      return el;
    };
    for (const a of assetList(state)) {
      const side = estate(state, a.owner);
      const shifts = a.kind === 'site' && remainingShifts(a, state.turnNumber);
      const label = a.kind === 'site' ? (shifts ? shifts + (shifts === 1 ? ' смена' : ' смены') : 'Скоро')
        : a.cargo ? '+' + a.cargo.amount : a.hp + ' HP';
      mark(a.kind + a.owner, a, a.kind, label, a.cargo ? 'travelling' : '');
      if (a.kind === 'courier' && a.cargo && !estate(painted ?? {}, a.owner).courier?.cargo && !motion.matches) {
        const ghost = icon('courier');
        ghost.classList.add('delivery');
        layer.append(ghost);
        place(ghost, a.cargo.deposit ? thrones[a.owner] : side.bank ?? a);
        const start = { left: ghost.style.left, top: ghost.style.top };
        place(ghost, a.cargo.deposit ? side.bank ?? a : thrones[a.owner]);
        const animation = ghost.animate([start, { left: ghost.style.left, top: ghost.style.top }], { duration: 1350, easing: 'ease-in-out' });
        animation.onfinish = animation.oncancel = () => ghost.remove();
      }
      if (a.kind === 'site' && staff(state, a.owner).length) {
        for (let x = 0; x < minesPerKingdom; x++) {
          mark('camp' + a.owner + x, { owner:a.owner, x, y:workplaceRow(a.owner) }, 'camp', '');
        }
      }
    }
    barracks.render(state, viewer);
    for (const [id, element] of pieces) if (!seen.has(id)) {
      if (element.dataset.piece === 'camp' && state.estates && !motion.matches) {
        const fold = element.animate([{ scale: '1 1', opacity:1 }, { scale: '.55 .08', opacity:0 }],
          { duration:340, easing:'ease-in', fill:'forwards' });
        fold.onfinish = fold.oncancel = () => element.remove();
      } else element.remove();
      pieces.delete(id);
    }
    painted = state;
  }
  return {
    open,
    preview: barracks.ghost,
    render() {
      const { owner, match, canAct, visible } = context();
      trigger.hidden = !visible || !['mineExpansion','manaBank','hiddenSupport'].some(id => owns(match, owner, id));
      if (dialog.open && trigger.hidden) dialog.close();
      if (dialog.open && (lastView !== match || tab !== canAct) && !busy) show();
      if (visible) draw(match, owner);
      else if (painted) draw({}, owner);
      lastView = match;
      tab = canAct;
    },
  };
}
