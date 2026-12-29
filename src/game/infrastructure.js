import { recruitmentCost } from './siege.js';
import { cellKey, distance, inside, isHall, isMine, kingdomOwner, minesPerKingdom, size, wallRows } from '../map/board.js';
import { equipmentFor, units } from '../data/units.js';
import { manaCapacity, owns } from './research.js';
import { nextState } from './state.js';

export const estate = (state, owner) => state.estates?.[owner] ?? {};
export const capacity = (state, owner) => minesPerKingdom * (estate(state, owner).expanded ? 2 : 1);
export const shiftLength = miner => 5 + Number(Boolean(miner.inspired));
export const staff = (state, owner) => state.units.filter(u => u.owner === owner && u.kind === 'miner');
export const mineCell = owner => ({ x: 1, y: owner ? 18 : 1 });
export const towers = owner => [5, 13, 17].map(x => ({ x, y: owner ? 18 : 1 }));
export const houses = (state, owner) => estate(state, owner).houses ?? [];
// A tower anchors the inner edge of a four-by-three plot facing the wall.
// Its coordinates stay stable in saved matches and in both camera directions.
export const barracksPlot = tower => ({
  x: tower.x - 1, y: tower.y < size / 2 ? tower.y : tower.y - 2, width: 4, height: 3,
});
export function barracksDistance(tower, cell) {
  const { x, y, width, height } = barracksPlot(tower);
  return Math.max(0, x - cell.x, cell.x - x - width + 1, y - cell.y, cell.y - y - height + 1);
}
export const barracksAt = (state, owner, cell) => houses(state, owner).find(h => barracksDistance(h, cell) === 0);
export function barracksSites(state, owner) {
  const assets = assetList(state);
  return towers(owner).filter(t => !barracksAt(state, owner, t) && !assets.some(a => barracksDistance(t, a) === 0));
}
export const assetList = state => (state.estates ?? []).flatMap(s => [s.bank, s.site, s.courier].filter(Boolean));
export const assetAt = (state, cell) => assetList(state).find(a => cellKey(a) === cellKey(cell));
export const assetNames = { site: 'Стройка', courier: 'Маноноситель', bank: 'Манобанк' };
export const constructionStrength = 10;
export const disruptionThreshold = 50;
export const remainingShifts = (site, turn) => Math.max(0, Math.floor((site.finishes - turn - 1) / 2));
export const assetDescription = asset => asset.kind === 'site'
  ? 'Стройка · прочность ' + constructionStrength + '% · срыв оружием прочнее ' + disruptionThreshold + '%'
  : assetNames[asset.kind] + ' · ' + asset.hp + ' HP';

export function inspire(state, owner) {
  if (!owns(state, owner, 'teamSpirit')) return;
  const miners = staff(state, owner);
  if (miners.length === capacity(state, owner)) for (const unit of miners) unit.inspired = true;
}

export const miningPaused = (state, owner, turn = state.turnNumber) =>
  estate(state, owner).site?.finishes > turn;

export function supportedShot(state, actor, cell) {
  return actor.kind === 'bow' && actor.owner === state.turn && distance(actor, cell) === 3 &&
    owns(state, actor.owner, 'hiddenSupport') &&
    estate(state, actor.owner).shotTurn !== state.turnNumber &&
    houses(state, actor.owner).some(h => h.reserve?.length);
}
export function consumeSupport(state, actor) {
  const house = houses(state, actor.owner).find(h => h.reserve?.length);
  if (house) {
    house.revealed = true;
    estate(state, actor.owner).shotTurn = state.turnNumber;
  }
}

// Never send the opponent the location of unopened barracks or the occupants.
export function visibleEstates(state, viewer) {
  return state.estates?.map((side, owner) => owner === viewer ? side : ({
    ...side, houses: (side.houses ?? []).filter(h => h.revealed)
      .map(({ x, y }) => ({ x, y, revealed: true })),
  }));
}

export function hitAsset(state, cell, damage) {
  const target = assetAt(state, cell);
  if (!target) return;
  const { owner, kind } = target;
  const side = estate(state, owner);
  state.impactCell = { x: target.x, y: target.y };
  if (kind !== 'site') {
    target.hp = Math.max(0, Math.round((target.hp - damage) * 10) / 10);
    if (target.hp) {
      state.lastEvent = assetNames[kind] + ' · осталось ' + target.hp + ' HP.';
      return;
    }
  }
  delete side[kind];
  if (kind === 'site') {
    side.disrupted = true;
    state.lastEvent = 'Стройка сорвана. Повторное расширение стоит 5 маны.';
  } else if (kind === 'bank') {
    const enemy = 1 - owner;
    const loot = Math.min(target.stored, manaCapacity(state, enemy) - state.mana[enemy]);
    state.mana[enemy] += loot;
    if (side.courier?.cargo) side.courier.cargo.deposit = false;
    state.lastEvent = 'Банк разрушен. Добыча — ' + loot + ' ед. маны.';
  } else {
    state.lastEvent = target.cargo ? 'Маноноситель погиб вместе с грузом.' : 'Маноноситель погиб.';
  }
}

export function returnAmount(state, owner, turn) {
  const cargo = estate(state, owner).courier?.cargo;
  return cargo && !cargo.deposit && cargo.arrives <= turn ? cargo.amount : 0;
}

export function startEstateTurn(state, owner) {
  const side = estate(state, owner);
  if (side.site && side.site.finishes <= state.turnNumber) {
    delete side.site;
    side.expanded = true;
    state.lastEvent = 'Шахта расширена. Открыты ещё три рабочих места.';
  }
  const cargo = side.courier?.cargo;
  if (!cargo || cargo.arrives > state.turnNumber) return;
  const deposit = cargo.deposit && side.bank;
  const amount = Math.min(cargo.amount, deposit ? 10 - side.bank.stored : manaCapacity(state, owner) - state.mana[owner]);
  if (deposit) side.bank.stored += amount;
  else state.mana[owner] += amount;
  cargo.amount -= amount;
  if (!cargo.amount) delete side.courier.cargo;
  state.lastEvent = cargo.amount ? 'Маноноситель ждёт свободного места в запасе.'
    : 'Доставлено ' + amount + ' ед. маны ' + (deposit ? 'в банк.' : 'в запас.');
}

const free = (state, cell) => {
  const occupied = a => a.x === cell.x && a.y === cell.y;
  return !state.ore.some(occupied) && !state.units.some(occupied) && !assetList(state).some(occupied);
};

export const expansionCost = (state, owner) => estate(state, owner).disrupted ? 5 : 4;
export function expansionClear(state, owner) {
  const { y } = mineCell(owner);
  return [0, 1, 2].every(x => free(state, { x, y }));
}

export function transferLimits(state, owner) {
  const { bank, courier } = estate(state, owner);
  if (!bank || !courier || courier.cargo) return { deposit: 0, withdraw: 0 };
  const funds = state.mana[owner];
  return {
    deposit: Math.min(funds, 10 - bank.stored, 5),
    withdraw: Math.min(bank.stored, manaCapacity(state, owner) - funds, 5),
  };
}
export function buildingCell(state, owner, cell) {
  return cell && inside(cell) && kingdomOwner(cell) === owner && !isHall(cell) &&
    !isMine(cell, owner, true) && free(state, cell) &&
    !towers(owner).some(t => distance(t, cell) === 0) &&
    !barracksAt(state, owner, cell);
}

function* buildingSites(state, owner) {
  const end = owner ? size : wallRows[0];
  for (let y = owner ? wallRows[1] + 1 : 0; y < end; y++) {
    for (let x = 0; x < size; x++) {
      const cell = { x, y };
      if (buildingCell(state, owner, cell)) yield cell;
    }
  }
}

// Bank and courier use the same legal terrain. If the courier survived
// a previous bank, the replacement needs only one free site.
export function bankSites(state, owner, firstOnly = false) {
  const { bank, courier } = estate(state, owner);
  if (bank) return [];
  const required = courier ? 1 : 2;
  const cells = [];
  for (const cell of buildingSites(state, owner)) {
    cells.push(cell);
    if (firstOnly && cells.length === required) return [cells[0]];
  }
  return cells.length >= required ? cells : [];
}

export function courierPosition(state, owner, bank) {
  let nearest;
  for (const cell of buildingSites(state, owner)) {
    const radius = distance(cell, bank);
    if (radius === 1) return cell;
    if (!nearest || radius < distance(nearest, bank)) nearest = cell;
  }
  return nearest;
}

export function canRelease(state, owner, house) {
  return house.revealed || state.units.some(u => u.owner !== owner && !units[u.kind].passive && barracksDistance(house, u) <= 4);
}

export function exitCell(state, owner, house, cell) {
  return cell && inside(cell) && distance(cell, house) <= 2 && distance(cell, house) > 0 &&
    kingdomOwner(cell) === owner && !isHall(cell) && free(state, cell) &&
    !isMine(cell, owner, estate(state, owner).expanded);
}

export function exitSites(state, owner, house) {
  if (!canRelease(state, owner, house)) return [];
  const exits = [];
  for (let y = house.y - 2; y <= house.y + 2; y++) {
    for (let x = house.x - 2; x <= house.x + 2; x++) {
      const cell = { x, y };
      if (exitCell(state, owner, house, cell)) exits.push(cell);
    }
  }
  return exits;
}


export function estateCommand(previous, command, deck) {
  const owner = previous.turn;
  const { order, cell, amount, kind, slot } = command;
  const reject = message => ({ ok: false, message });
  const required = { expand: 'mineExpansion', bank: 'manaBank', hire: 'manaBank', deposit: 'manaBank',
    withdraw: 'manaBank', barracks: 'hiddenSupport', recruit: 'hiddenSupport', deploy: 'hiddenSupport' };
  if (typeof order !== 'string' || !Object.hasOwn(required, order) || !owns(previous, owner, required[order])) {
    return reject('Сначала открой нужную технологию.');
  }
  const state = nextState(previous);
  state.estates ??= [{}, {}];
  const side = estate(state, owner);
  const { bank, courier } = side;
  const pay = (cost, text) => {
    if (state.mana[owner] < cost) return reject('Не хватает маны.');
    state.mana[owner] -= cost;
    state.lastEvent = text;
    state.acted = true;
    state.deckLocked[owner] = true;
    delete state.impactCell;
    return { ok: true, state };
  };
  if (order === 'expand') {
    if (side.site || side.expanded) return reject('Расширение уже заказано.');
    const pos = mineCell(owner);
    if (!expansionClear(state, owner)) return reject('Освободи три клетки за рудой.');
    side.site = { kind: 'site', owner, ...pos, strength: constructionStrength, finishes: state.turnNumber + 8 };
    return pay(expansionCost(state, owner), 'На шахте стройка. Три смены без добычи, срок работы приостановлен.');
  }
  if (order === 'bank' || order === 'hire') {
    if (order === 'bank') {
      if (bank || !buildingCell(state, owner, cell)) return reject('Выбери свободную клетку для банка.');
      side.bank = { kind: 'bank', owner, x: cell.x, y: cell.y, hp: 15, stored: 0 };
    } else if (!bank || courier) return reject('Маноноситель уже нанят или нет банка.');
    if (!courier) {
      const pos = courierPosition(state, owner, side.bank);
      if (!pos) return reject('Нет места для маноносителя.');
      side.courier = { kind: 'courier', owner, ...pos, hp: 10, id: state.nextId++ };
    }
    return order === 'bank' ? pay(6, 'Манобанк построен.') : pay(5, 'Маноноситель прибыл.');
  }
  if (order === 'deposit' || order === 'withdraw') {
    const deposit = order === 'deposit';
    if (!bank || !courier || courier.cargo) return reject('Для доставки нужен банк и свободный маноноситель.');
    const space = transferLimits(state, owner)[order];
    if (!Number.isInteger(amount) || amount < 1 || amount > space) return reject('Недопустимый объём груза.');
    if (!deposit) bank.stored -= amount;
    courier.cargo = { deposit, amount, arrives: state.turnNumber + 2 };
    return pay(deposit ? amount : 0, 'Маноноситель доставит груз в начале твоего следующего хода.');
  }

  // Closed barracks are a hidden layer. Walking across one never tests for its presence.
  side.houses ??= [];
  if (order === 'barracks') {
    if (!cell || !inside(cell) || !barracksSites(state, owner).some(t => distance(t, cell) === 0)) {
      return reject('Нужна свободная башня с участком 4 × 3.');
    }
    side.houses.push({ x: cell.x, y: cell.y, reserve: [], revealed: false });
    return pay(0, null);
  }
  const house = cell && inside(cell) && side.houses.find(h => distance(h, cell) === 0);
  if (!house) return reject('Выбери казарму.');
  if (order === 'recruit') {
    if (house.reserve.length >= 2 || !deck.includes(kind) || units[kind].passive) return reject('Выбери бойца из колоды и свободное место.');
    const price = recruitmentCost(state, kind);
    if (!Number.isFinite(price)) return reject('За ход можно призвать только двух бойцов.');
    state.recruits = (state.recruits ?? 0) + 1;
    house.reserve.push({ kind, summonedOnTurn: state.turnNumber });
    return pay(price, null);
  }
  if (!Number.isInteger(slot) || !house.reserve[slot] || !canRelease(state, owner, house) ||
      !exitCell(state, owner, house, command.to)) return reject('Выход из казармы пока недоступен.');
  const [member] = house.reserve.splice(slot, 1);
  house.revealed = true;
  state.units.push({ ...member, id: state.nextId++, owner, x: command.to.x, y: command.to.y,
    hp: units[member.kind].hp, ...equipmentFor(member.kind), worked: 0, spent: false, cooldowns: {} });
  return pay(0, 'Гарнизон вышел из казармы.');
}
