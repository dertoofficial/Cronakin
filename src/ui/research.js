import { directionCost, directionNames, owns, technologies } from '../game/research.js';
import { createStatIcon } from './stat-icons.js';

const branches = {
  economy: {
    icon: 'mining', benefit: 'Каждый шахтёр приносит 2 единицы маны за ход вместо одной.',
    paths: [
      [['Расширение шахты', 3, 'За дополнительные 4 маны можно построить три рабочих места.'], ['Командный дух', 5, 'Шахтёр, заставший полную смену, работает на ход дольше.']],
      [['manaReserve', 'Со следующего своего хода лимит маны вырастет с 15 до 20.'], ['Манобанк', 7, 'Строительство стоит 6 ед. маны. В банке поместится до 10, за рейс маноноситель перевозит до 5.']],
    ],
  },
  defense: {
    icon: 'fortress', benefit: 'Оставь бойца на земле без движения, атак и навыков на два своих хода. В начале третьего он получит щит на 20% от максимума здоровья.',
    paths: [
      [['shield2', 'Если боец убьёт врага и сохранит щит, тот будет получать на 50% меньше урона до разрушения.'], ['Щит третьего уровня', 8, 'После потери щита второго уровня следующий щит отражает 500% дополнительно поглощённого урона.']],
      [['borderArchers', 'На стене появятся три поста. На посту лучник получает +3 к урону и открыт для атак. Подъём стоит одно действие и доступен со следующего хода после призыва.'], ['Скрытая поддержка', 8, 'Если в казарме есть резерв, один лучник за ход может выстрелить на клетку дальше. Выстрел раскрывает казарму.']],
    ],
  },
  attack: {
    icon: 'aim', benefit: 'После убийства врага боец наносит на 50% больше урона два следующих своих хода. Новое убийство обновляет срок.',
    paths: [
      [['onslaught', 'Если после попадания обычной атакой у врага осталось 50% здоровья или больше, можно ударить его ещё раз в этот же ход.'], ['Неудержимость', 7, 'Порог снижается до 25%. Победа вторым ударом даёт ещё одно действие без нового «Натиска».']],
      [['counterattack', 'Если боец пережил обычную атаку и достаёт до врага, ты можешь ответить ударом. Один раз за ход противника для каждого бойца.'], ['Месть', 5, 'Воин может ответить на каждую подходящую атаку. Ответный удар не вызывает контратаку.']],
    ],
  },
  magic: {
    icon: 'alchemy', benefit: 'Маги наносят на 10% больше урона атаками и способностями.',
    paths: [
      [['alchemy', 'Обычная атака зельем лечит мага на столько HP, сколько потерял враг. Урон щиту и зелья из навыков не дают лечения.'], ['Свежая добыча', 5, 'Если у цели было полное здоровье, лечение от «Алхимии» увеличивается в полтора раза.']],
      [['magicReserve', 'Навыки магов перезаряжаются на ход быстрее. Навык с перезарядкой в один ход можно применять каждый ход.'], ['Восстановление', 8, 'Один раз за ход убийство способностью восстанавливает магу 50% максимального здоровья и даёт ещё одно применение этой способности.']],
    ],
  },
};

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

export function setupResearch({ getState, onBuy }) {
  const dialog = document.querySelector('#tech-dialog');
  const compass = dialog.querySelector('.research-compass');
  const heading = dialog.querySelector('#research-name');
  const benefit = dialog.querySelector('#research-benefit');
  const paths = dialog.querySelector('.research-paths');
  const wallet = dialog.querySelector('#research-wallet span');
  const kingdom = dialog.querySelector('#research-owner');
  const buy = dialog.querySelector('#research-buy');
  const status = dialog.querySelector('#research-status');
  wallet.previousElementSibling.replaceWith(createStatIcon('mana'));
  const roadmap = paths.closest('.research-roadmap');
  const planned = element('details', '', 'research-planned');
  const previews = element('ul');
  planned.append(element('summary', 'В разработке'), previews);
  roadmap.append(planned);
  const buttons = new Map();
  let selected = 'economy';
  let pending = false;
  let feedback = '';
  let layoutKey;
  let displayedOwner;

  function drawChildren(match, owner, canBuy, reason) {
    const opened = owns(match, owner, selected);
    const wallet = match.mana[owner];
    const key = JSON.stringify([selected, owner, match.research?.[owner], wallet, canBuy, reason, pending]);
    if (key === layoutKey) return;
    layoutKey = key;
    const focusId = paths.contains(document.activeElement) && document.activeElement.dataset.node;
    roadmap.hidden = !opened;
    paths.replaceChildren();
    previews.replaceChildren();
    if (!opened) return;
    for (const path of branches[selected].paths) {
      for (const [index, [id, priceOrText, preview]] of path.entries()) {
        const tech = technologies[id];
        if (!tech) {
          const parent = index ? technologies[path[index - 1][0]].name : directionNames[selected];
          const row = element('li');
          row.append(element('strong', id), element('small', 'После «' + parent + '» · планируемая цена ' + priceOrText + ' ед. маны'),
            element('p', preview));
          previews.append(row);
          break;
        }
        const bought = owns(match, owner, id);
        const { name, cost } = tech;
        const item = element('section', '', 'research-node');
        item.dataset.owned = String(bought);
        item.append(element('h4', name), element('p', priceOrText));
        if (bought) {
          item.append(element('strong', 'Изучено', 'research-learned'));
        } else {
          const price = element('span', '', 'research-price');
          price.append(createStatIcon('mana'), String(cost));
          const missing = cost - wallet;
          const caption = missing > 0 ? 'Не хватает ' + missing : 'Изучить';
          const button = element('button', caption, 'primary-button');
          button.type = 'button';
          button.dataset.node = id;
          button.disabled = pending || !canBuy || missing > 0;
          button.setAttribute('aria-label', name + ' · цена ' + cost + ' ед. маны · ' + caption);
          if (!canBuy && reason) button.title = reason;
          button.addEventListener('click', () => purchase(id));
          const action = element('div', '', 'research-action');
          action.append(price, button);
          item.append(action);
        }
        paths.append(item);
        if (!bought) break;
      }
    }
    planned.hidden = !previews.childElementCount;
    planned.querySelector('summary').textContent = 'В разработке · ' + previews.childElementCount;
    if (focusId) {
      const next = paths.querySelector('[data-node="' + focusId + '"]');
      if (next && !next.disabled) next.focus({ preventScroll: true });
    }
  }

  function refresh() {
    const { match, owner, canBuy, reason } = getState();
    if (displayedOwner !== owner) {
      feedback = '';
      planned.open = false;
    }
    displayedOwner = owner;
    const mana = match.mana[owner];
    const name = directionNames[selected];
    const unlocked = owns(match, owner, selected);
    for (const [key, button] of buttons) {
      const owned = owns(match, owner, key);
      button.dataset.owned = String(owned);
      button.setAttribute('aria-label', directionNames[key] + (owned ? ', открыто' : ''));
      button.setAttribute('aria-pressed', String(key === selected));
    }

    kingdom.textContent = owner === 0 ? 'Синее королевство' : 'Красное королевство';
    kingdom.dataset.owner = owner;
    compass.dataset.owner = owner;
    wallet.textContent = 'Мана · ' + mana;
    buy.hidden = unlocked;
    buy.textContent = 'Открыть за ' + directionCost + ' ед. маны';
    buy.setAttribute('aria-busy', String(pending));
    buy.setAttribute('aria-label', 'Открыть направление «' + name + '» за ' + directionCost + ' ед. маны');
    buy.disabled = pending || unlocked || !canBuy || mana < directionCost;
    let message = feedback;
    if (!message) {
      if (pending) message = 'Покупка…';
      else if (!canBuy) message = reason || (match.winner !== null ? 'Матч завершён.' : 'Покупки доступны в свой ход.');
      else if (!unlocked && mana < directionCost) message = 'Для покупки нужно ещё ' + (directionCost - mana) + ' ед. маны.';
    }
    if (status.textContent !== message) status.textContent = message;
    drawChildren(match, owner, canBuy, reason);
  }

  function choose(key) {
    if (selected !== key) planned.open = false;
    selected = key;
    feedback = '';
    dialog.dataset.branch = key;
    heading.textContent = directionNames[key];
    benefit.textContent = branches[key].benefit;
    refresh();
  }
  for (const [key, branch] of Object.entries(branches)) {
    const button = element('button');
    button.type = 'button';
    button.dataset.branch = key;
    const icon = element('i', '', 'ui-icon');
    icon.dataset.icon = branch.icon;
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, element('strong', directionNames[key]));
    button.addEventListener('click', () => choose(key));
    buttons.set(key, button);
    compass.append(button);
  }
  async function purchase(key) {
    if (pending) return;
    const branch = selected;
    const owner = getState().owner;
    feedback = '';
    pending = true;
    refresh();
    let message;
    try {
      const result = await onBuy(key);
      message = result?.ok === false ? result.message : '';
    } catch {
      message = 'Не удалось подтвердить покупку. Попробуй ещё раз.';
    } finally {
      pending = false;
      const sameView = selected === branch && getState().owner === owner && dialog.open;
      if (sameView) feedback = message;
      refresh();
      if (sameView && document.activeElement === document.body) {
        buttons.get(branch).focus({ preventScroll: true });
      }
    }
  }
  buy.addEventListener('click', () => purchase(selected));
  dialog.addEventListener('close', () => { feedback = ''; planned.open = false; });
  choose(selected);
  return refresh;
}
