import { directionCost, directionNames, owns, technologies } from '../game/research.js';

const branches = {
  economy: {
    icon: 'mining', benefit: 'Каждый шахтёр добывает 2 маны за ход.',
    paths: [
      [['Расширение шахты', 3, 'За дополнительные 4 маны можно построить три рабочих места.'], ['Командный дух', 5, 'Шахтёр, заставший полную смену, работает на ход дольше.']],
      [['manaReserve', 'Со следующего своего хода можно хранить до 20 маны.'], ['Манобанк', 7, 'Банк за 6 маны хранит до 10 маны. Маноноситель перевозит до 5 за раз.']],
    ],
  },
  defense: {
    icon: 'fortress', benefit: 'После двух своих ходов без движения, атак и способностей воин получает щит на 20% максимального здоровья в начале третьего.',
    paths: [
      [['shield2', 'Убийство врага при сохранённом щите усиливает его. Щит получает на 50% меньше урона.'], ['Щит третьего уровня', 8, 'Потеряв щит второго уровня, воин за новый ритуал получает щит, отражающий 500% дополнительно поглощённого урона.']],
      [['borderArchers', 'На стене появляются три поста. Со следующего хода после призыва лучник может потратить действие на подъём. На посту он наносит на 3 урона больше и сам доступен для атаки. Новый щит можно получить только на земле.'], ['Скрытая поддержка', 8, 'Если в казарме есть резерв, один лучник за ход может выстрелить на клетку дальше. Выстрел раскрывает казарму.']],
    ],
  },
  attack: {
    icon: 'aim', benefit: 'Убийство воина даёт +50% к урону на два следующих своих хода. Новое убийство обновляет срок.',
    paths: [
      [['onslaught', 'Если после попадания обычной атакой у врага осталось хотя бы 50% здоровья, можно ещё раз ударить его в этом ходу.'], ['Неудержимость', 7, 'Порог снижается до 25%. Победа вторым ударом даёт ещё одно действие без нового «Натиска».']],
      [['counterattack', 'Пережив попадание обычной атакой, воин может ответить в пределах своей дистанции один раз за ход противника. Ответ или пропуск выбирает защитник.'], ['Месть', 5, 'Воин может ответить на каждую подходящую атаку. Ответный удар не вызывает контратаку.']],
    ],
  },
  magic: {
    icon: 'alchemy', benefit: 'Маги наносят на 10% больше урона атаками и способностями.',
    paths: [
      [['alchemy', 'Маг лечится на фактически снятое здоровье живой цели обычной атакой зельем.'], ['Свежая добыча', 5, 'Если у цели было полное здоровье, лечение от «Алхимии» увеличивается в полтора раза.']],
      [['magicReserve', 'Перезарядка способностей сокращается на ход. При нулевой перезарядке способность доступна каждый ход.'], ['Восстановление', 8, 'Один раз за ход убийство способностью восстанавливает магу 50% максимального здоровья и даёт ещё одно применение этой способности.']],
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
    paths.closest('.research-roadmap').hidden = !opened;
    paths.replaceChildren();
    if (!opened) return;
    for (const path of branches[selected].paths) {
      const list = element('ol');
      for (const [id, priceOrText, preview] of path) {
        const tech = technologies[id];
        const bought = owns(match, owner, id);
        const name = tech?.name ?? id;
        const price = tech?.cost ?? priceOrText;
        const item = element('li');
        item.append(element('strong', name), element('span', price + ' маны', 'research-price'), element('p', tech ? priceOrText : preview));
        if (!tech) item.append(element('small', 'В разработке'));
        else {
          const button = element('button', bought ? 'Изучено' : wallet < price ? 'Не хватает ' + (price - wallet) + ' маны' : 'Изучить');
          button.type = 'button';
          button.dataset.node = id;
          button.disabled = bought || pending || !canBuy || wallet < price;
          button.setAttribute('aria-label', name + ' · ' + button.textContent + ' · ' + price + ' маны');
          if (!canBuy && reason) button.title = reason;
          button.addEventListener('click', () => purchase(id));
          item.append(button);
        }
        list.append(item);
        if (!bought) break;
      }
      paths.append(list);
    }
    if (focusId) {
      const next = paths.querySelector('[data-node="' + focusId + '"]');
      if (next && !next.disabled) next.focus({ preventScroll: true });
    }
  }

  function refresh() {
    const { match, owner, canBuy, reason } = getState();
    if (displayedOwner !== owner) feedback = '';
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
    wallet.textContent = 'Мана · ' + mana;
    buy.textContent = unlocked ? 'Направление открыто' : 'Открыть за ' + directionCost + ' маны';
    buy.dataset.owned = String(unlocked);
    buy.setAttribute('aria-busy', String(pending));
    buy.setAttribute('aria-label', unlocked
      ? name + ', направление открыто'
      : 'Открыть направление «' + name + '» за ' + directionCost + ' маны');
    buy.disabled = pending || unlocked || !canBuy || mana < directionCost;
    let message = feedback;
    if (!message && !unlocked) {
      if (pending) message = 'Покупка…';
      else if (!canBuy) message = reason || (match.winner !== null ? 'Матч завершён.' : 'Покупки доступны в свой ход.');
      else if (mana < directionCost) message = 'Для покупки нужно ещё ' + (directionCost - mana) + ' ед. маны.';
    }
    if (status.textContent !== message) status.textContent = message;
    drawChildren(match, owner, canBuy, reason);
  }

  function choose(key) {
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
      message = result?.ok === false ? result.message : technologies[key]
        ? 'Изучена технология «' + technologies[key].name + '».' : 'Направление «' + directionNames[key] + '» открыто.';
    } catch {
      message = 'Не удалось подтвердить покупку. Попробуй ещё раз.';
    } finally {
      pending = false;
      if (selected === branch && getState().owner === owner && dialog.open) feedback = message;
      refresh();
    }
  }
  buy.addEventListener('click', () => purchase(selected));
  dialog.addEventListener('close', () => { feedback = ''; });
  choose(selected);
  return refresh;
}
