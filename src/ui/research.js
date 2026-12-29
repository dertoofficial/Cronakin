import { directionCost, directionNames, owns, technologies } from '../game/research.js';
import { createStatIcon } from './stat-icons.js';

export const effects = {
  economy: 'Каждый шахтёр приносит 2 единицы маны за ход вместо одной.',
  mineExpansion: 'В «Владениях» можно построить ещё три рабочих места за 4 единицы маны. Стройка займёт три хода. Шахтёры на это время отдыхают. Если враг сорвёт работы, новая стройка стоит 5 единиц маны.',
  teamSpirit: 'Когда заняты все рабочие места, каждый шахтёр работает на ход дольше. Бонус даётся один раз за смену.',
  manaReserve: 'Со следующего своего хода ты можешь накопить до 20 единиц маны вместо 15.',
  manaBank: 'Построй банк в «Владениях» за 6 единиц маны. Он хранит до 10 единиц. Маноноситель перевозит до 5 за рейс в любую сторону. При разрушении банка враг заберёт столько маны, сколько поместится в его запасе.',

  defense: 'Два своих хода не двигайся, не атакуй и не используй навыки. В начале третьего хода боец на земле получит щит на 20% от максимума здоровья.',
  shield2: 'Если боец убьёт врага и сохранит щит первого уровня, тот будет получать вдвое меньше урона до разрушения.',
  shield3: 'После потери щита второго уровня следующий щит сохранит его защиту. За каждую дополнительную единицу урона, поглощённую благодаря защите, враг получит 5 урона.',
  borderArchers: 'На стене появятся три поста. На посту лучник получает +3 к урону и открыт для атак. Подъём стоит одно действие и доступен со следующего хода после призыва.',
  hiddenSupport: 'В «Владениях» выбери башню для казармы 4 × 3. Перетаскивай карты внутрь, чтобы спрятать до двух бойцов. Всего три казармы. Пока есть резерв, один лучник за ход может выстрелить на клетку дальше. Выстрел навсегда выдаст казарму.',

  attack: 'После убийства врага боец наносит на 50% больше урона два следующих своих хода. Новое убийство обновляет срок.',
  onslaught: 'Если после попадания обычной атакой у врага осталось не меньше половины здоровья, ударь его ещё раз в этот же ход.',
  unstoppable: 'Для «Натиска» хватит 25% здоровья у цели. Убив врага вторым ударом, боец получает ещё одно действие без нового «Натиска».',
  counterattack: 'Если боец пережил обычную атаку и достаёт до врага, ты можешь ответить ударом. Один раз за ход противника для каждого бойца.',
  revenge: 'Боец может отвечать на каждую обычную атаку в пределах досягаемости. Ответный удар не вызывает контратаку.',

  magic: 'Маги наносят на 10% больше урона атаками и способностями.',
  alchemy: 'Обычная атака зельем лечит мага на столько HP, сколько потерял враг. Урон щиту и зелья из навыков не дают лечения.',
  freshPrey: 'Если до удара у врага было полное здоровье, «Алхимия» лечит мага в полтора раза сильнее.',
  magicReserve: 'Навыки магов перезаряжаются на ход быстрее. Навык с перезарядкой в один ход можно применять каждый ход.',
  recovery: 'Убив врага способностью, маг восстанавливает 50% максимального здоровья и может повторить эту способность. Один раз за жизнь мага.',
};

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function illustration(id) {
  const icon = element('i', '', 'research-art');
  icon.dataset.art = id;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

// Coordinates and roads use the same 100 × 100 space. Each branch forks
// sideways and follows its own axis, so even all 20 discoveries fit at once.
const axes = { economy: [0,-1], defense: [-1,0], attack: [1,0], magic: [0,1] };
const routes = new Map();
const entries = Object.entries(technologies);
for (const branch of Object.keys(directionNames)) {
  const starts = entries.filter(([, tech]) => tech.branch === branch && !tech.parent);
  routes.set(branch, starts.map(([id]) => [id, ...entries.filter(([, tech]) => tech.parent === id).map(([key]) => key)]));
}

function makeTree(compass, choose) {
  const ns = 'http://www.w3.org/2000/svg';
  const roads = document.createElementNS(ns, 'svg');
  roads.setAttribute('viewBox', '0 0 100 100');
  roads.setAttribute('preserveAspectRatio', 'none');
  roads.setAttribute('aria-hidden', 'true');
  const hub = element('span', '', 'research-hub');
  hub.append(illustration('castle'));
  compass.append(roads, hub);
  const nodes = new Map();

  function add(id, x, y) {
    const tech = technologies[id];
    const branch = tech?.branch ?? id;
    const parent = tech?.parent ?? tech?.branch;
    const origin = nodes.get(parent) ?? { x: 50, y: 50 };
    const road = document.createElementNS(ns, 'line');
    for (const [attr, val] of Object.entries({ x1: origin.x, y1: origin.y, x2: x, y2: y })) {
      road.setAttribute(attr, val);
    }
    const button = element('button');
    button.type = 'button';
    button.style.setProperty('--x', x + '%');
    button.style.setProperty('--y', y + '%');
    button.dataset.sector = branch;
    button.append(illustration(id));
    const name = tech?.name ?? directionNames[id];
    if (tech) {
      button.dataset.leaf = id;
      button.title = name;
      const badge = element('span', '', 'map-price');
      button.toggleAttribute('data-left', x < 50);
      button.toggleAttribute('data-top', y < 50);
      badge.append(createStatIcon('mana'), String(tech.cost));
      button.append(badge);
    } else {
      button.dataset.branch = id;
      button.append(element('strong', name));
    }
    button.addEventListener('click', () => choose(branch, tech ? id : null));
    roads.append(road);
    compass.append(button);
    nodes.set(id, { x, y, button, road, parent, name, branch });
  }

  for (const [branch, paths] of routes) {
    const [dx, dy] = axes[branch];
    add(branch, 50 + dx * 20, 50 + dy * 20);
    for (const [index, path] of paths.entries()) {
      const side = index ? 1 : -1;
      path.forEach((id, level) => {
        const [along, across] = level ? [42, 27] : [33, 12];
        add(id, 50 + dx * along + Math.abs(dy) * across * side,
          50 + dy * along + Math.abs(dx) * across * side);
      });
    }
  }

  function update(match, owner, selected, active) {
    for (const [id, node] of nodes) {
      const { parent, button, road, name, branch } = node;
      const visible = !parent || owns(match, owner, parent);
      button.hidden = !visible;
      road.toggleAttribute('hidden', !visible);
      if (!visible) continue;
      const bought = owns(match, owner, id);
      const cost = technologies[id]?.cost ?? directionCost;
      button.dataset.owned = String(bought);
      button.setAttribute('aria-label', name + (bought ? ', изучено' : ', цена ' + cost + ' ед. маны'));
      button.setAttribute('aria-pressed', String(parent ? id === active : id === selected));
      road.toggleAttribute('data-open', bought);
      road.toggleAttribute('data-current', branch === selected);
    }
  }
  return { update, nodes };
}

function makeCard(id, bought, purchase) {
  const { name, cost } = technologies[id];
  const card = element('section', '', 'research-node');
  card.dataset.tech = id;
  card.dataset.owned = String(bought);
  card.tabIndex = -1;
  card.setAttribute('aria-label', name);
  const title = element('h4', name);
  const icon = illustration(id);
  const description = element('p', effects[id]);
  if (bought) {
    const details = element('details');
    const summary = element('summary');
    summary.append(icon, title, illustration('tick'));
    details.append(summary, description);
    if (['manaBank','mineExpansion','hiddenSupport'].includes(id)) {
      const open = element('button', 'К владениям', 'quiet-button estate-shortcut');
      open.type = 'button';
      open.prepend(illustration('castle'));
      open.addEventListener('click', () => {
        document.querySelector('#tech-dialog').close();
        document.querySelector('#estate-open').click();
      });
      details.append(open);
    }
    card.append(details);
  } else {
    const command = element('button', '', 'primary-button');
    command.type = 'button';
    command.dataset.node = id;
    command.append('Изучить за ', createStatIcon('mana'), String(cost));
    command.setAttribute('aria-label', 'Изучить «' + name + '» за ' + cost + ' ед. маны');
    command.addEventListener('click', () => purchase(id));
    const action = element('div', '', 'research-action');
    action.append(command, element('span'));
    card.append(icon, title, description, action);
  }
  return card;
}

export function setupResearch({ getState, onBuy }) {
  const dialog = document.querySelector('#tech-dialog');
  const compass = dialog.querySelector('.research-compass');
  const heading = dialog.querySelector('#research-name');
  const benefit = dialog.querySelector('#research-benefit');
  const paths = dialog.querySelector('.research-paths');
  const roadmap = paths.closest('.research-roadmap');
  const wallet = dialog.querySelector('#research-wallet span');
  const kingdom = dialog.querySelector('#research-owner');
  const buy = dialog.querySelector('#research-buy');
  const status = dialog.querySelector('#research-status');
  const stage = dialog.querySelector('.research-stage');
  const emblem = dialog.querySelector('.research-offer i');
  const hint = dialog.querySelector('.research-hint');
  const detail = dialog.querySelector('.research-detail');
  wallet.before(createStatIcon('mana'));
  const tree = makeTree(compass, choose);
  const announcement = element('span', '', 'screen-reader');
  announcement.setAttribute('role', 'status');
  dialog.append(announcement);
  let selected = 'economy';
  let active = null;
  let pending = false;
  let feedback = '';
  let layoutKey;
  let displayedOwner;

  function drawChildren(match, owner, canBuy, reason) {
    const opened = owns(match, owner, selected);
    const key = JSON.stringify([selected, owner, match.research?.[owner]]);
    if (key !== layoutKey) {
      layoutKey = key;
      roadmap.hidden = !opened;
      paths.replaceChildren();
      if (!opened) return;
      for (const path of routes.get(selected)) {
        const group = element('div', '', 'research-path');
        for (const id of path) {
          const bought = owns(match, owner, id);
          group.append(makeCard(id, bought, purchase));
          if (!bought) break;
        }
        paths.append(group);
      }
    }
    for (const card of paths.querySelectorAll('[data-tech]')) {
      const id = card.dataset.tech;
      card.toggleAttribute('data-current', active === id);
      const button = card.querySelector('[data-node]');
      if (!button) continue;
      const missing = technologies[id].cost - match.mana[owner];
      button.disabled = pending || !canBuy || missing > 0;
      button.nextElementSibling.textContent = missing > 0 ? 'Не хватает ' + missing : '';
      button.title = !canBuy && reason ? reason : '';
    }
  }

  function refresh() {
    const { match, owner, canBuy, reason } = getState();
    if (displayedOwner !== owner) {
      feedback = '';
      active = null;
      detail.scrollTop = 0;
    }
    displayedOwner = owner;
    const mana = match.mana[owner];
    const unlocked = owns(match, owner, selected);
    tree.update(match, owner, selected, active);
    kingdom.textContent = owner === 0 ? 'Синее королевство' : 'Красное королевство';
    kingdom.dataset.owner = owner;
    wallet.textContent = mana;
    wallet.parentElement.setAttribute('aria-label', 'Запас маны · ' + mana);
    hint.hidden = buy.hidden = unlocked;
    stage.textContent = unlocked ? 'Направление открыто' : 'Направление';
    stage.dataset.owned = String(unlocked);
    buy.setAttribute('aria-label', 'Открыть направление «' + directionNames[selected] + '» за ' + directionCost + ' ед. маны');
    buy.disabled = pending || unlocked || !canBuy || mana < directionCost;
    let message = feedback;
    if (!message) {
      if (pending) message = 'Покупка…';
      else if (!canBuy) message = reason || 'Покупки доступны в свой ход.';
      else if (!unlocked && mana < directionCost) message = 'Нужно ещё ' + (directionCost - mana) + ' ед. маны.';
    }
    if (status.textContent !== message) status.textContent = message;
    drawChildren(match, owner, canBuy, reason);
  }

  function choose(branch, target = null) {
    selected = branch;
    active = target;
    feedback = '';
    dialog.dataset.branch = branch;
    heading.textContent = directionNames[branch];
    emblem.dataset.art = branch;
    benefit.textContent = effects[branch];
    refresh();
    const card = target && paths.querySelector('[data-tech="' + target + '"]');
    if (card) {
      const details = card.querySelector('details');
      if (details) details.open = true;
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: 'nearest' });
    } else detail.scrollTop = 0;
  }

  async function purchase(id) {
    if (pending) return;
    const branch = selected;
    const owner = getState().owner;
    feedback = '';
    pending = true;
    refresh();
    let message;
    try {
      const result = await onBuy(id);
      message = result?.ok === false ? result.message : '';
    } catch {
      message = 'Не удалось подтвердить покупку. Попробуй ещё раз.';
    } finally {
      pending = false;
      const sameView = selected === branch && getState().owner === owner && dialog.open;
      if (sameView) {
        feedback = message;
        active = null;
      }
      refresh();
      if (sameView && !message && owns(getState().match, owner, id)) {
        const node = tree.nodes.get(id).button;
        announcement.textContent = technologies[id]
          ? 'Изучена технология «' + technologies[id].name + '».'
          : 'Открыто направление «' + directionNames[id] + '».';
        node.classList.add('research-unlocked');
        const card = paths.querySelector('[data-tech="' + id + '"]');
        if (card) {
          card.focus({ preventScroll: true });
          card.parentElement.scrollIntoView({ block: 'nearest' });
        } else node.focus({ preventScroll: true });
      }
    }
  }

  buy.append('Открыть за ', createStatIcon('mana'), String(directionCost));
  buy.addEventListener('click', () => purchase(selected));
  compass.addEventListener('animationend', event => {
    if (event.animationName === 'learned') event.target.classList.remove('research-unlocked');
  });
  dialog.addEventListener('close', () => {
    feedback = '';
    for (const node of compass.querySelectorAll('.research-unlocked')) node.classList.remove('research-unlocked');
  });
  choose(selected);
  return refresh;
}
