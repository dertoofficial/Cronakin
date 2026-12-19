import { canBreachWall, decks, defaultDeck, units, validDeckCards } from '../data/units.js';
import {
  canSummonAt, cellKey, createOre, distance, inside, isMine, isWallPost, minesPerKingdom, size, thrones,
  wallBlocksShot, wallOwner, wallRows, wallStrength,
} from '../map/board.js';
import { abilities, abilityError, applyAbility } from './abilities.js';
import { attackDamage, finishCombatTurn, hitUnit, previewHit, startCombatTurn } from './combat.js';
import { chance, createTerrain, weatherFor } from '../map/terrain.js';
import { buyResearch, manaCapacity, minerYield, owns } from './research.js';
import { planMove, resolveMove, vaultPlan } from './movement.js';

export const minerTenure = 5;
export const siegeStartRound = 21;
export const lastRound = 40;
export const roundNumber = state => Math.ceil(state.turnNumber / 2);
export const canUseUnits = (state, owner = state.turn) => state.winner === null &&
  !state.pendingCounterattack && state.turn === owner && state.turnNumber > 2;
export function deckFor(state, owner) {
  const selection = state.decks?.[owner];
  if (validDeckCards(selection)) return { id: 'custom', name: 'Своя колода', cards: selection };
  const id = typeof selection === 'string' && Object.hasOwn(decks, selection) ? selection : defaultDeck;
  const deck = decks[id];
  return { id, ...deck, cards: state.lockedDeckCards?.[owner] ?? deck.cards };
}
export const canChooseDeck = (state, owner) => state.winner === null && !state.pendingCounterattack &&
  (state.turn === owner ? !state.acted : state.turnNumber <= 2 && state.deckLocked?.[owner] === false);
export const minerCount = (state, owner) =>
  state.units.filter(unit => unit.owner === owner && unit.kind === 'miner').length;
const isWorking = unit => unit.kind === 'miner' && unit.hp > 0 &&
  unit.worked < minerTenure && isMine(unit, unit.owner);
export const turnIncome = (state, owner) =>
  1 + state.units.filter(unit => unit.owner === owner && isWorking(unit)).length * minerYield(state, owner);
export const nextOwnerTurn = (state, owner) => state.turnNumber + (state.turn === owner ? 2 : 1);
export function nextMana(state, owner, turn = nextOwnerTurn(state, owner)) {
  const income = turn > 2 ? turnIncome(state, owner) : 0;
  return Math.min(manaCapacity(state, owner, turn), state.mana[owner] + income);
}

function startTurn(state, owner) {
  state.turn = owner;
  state.acted = false;
  state.weather = weatherFor(state.seed, state.turnNumber);
  state.mana[owner] = nextMana(state, owner, state.turnNumber);
  for (const unit of state.units) {
    if (unit.owner !== owner) continue;
    startCombatTurn(unit);
    unit.spent = false;
    delete unit.guarding;
    delete unit.aimed;
    delete unit.usedVault;
    for (const skill of Object.keys(unit.cooldowns)) {
      unit.cooldowns[skill] = Math.max(0, unit.cooldowns[skill] - 1);
    }
    if (isWorking(unit)) unit.worked++;
  }
  state.units = state.units.filter(unit => unit.kind !== 'miner' || unit.worked < minerTenure);
  return state;
}

export function createMatch(seed = Date.now()) {
  const first = (seed >>> 8) % 2;
  return {
    seed, turn: first, turnNumber: 1, mana: [5, 5], walls: [10, 10], units: [], ore: createOre(), nextId: 1,
    terrain: createTerrain(seed), weather: null, throneHolders: [null, null],
    holds: [0, 0], wallDamage: [0, 0], acted: false, winner: null,
    decks: [defaultDeck, defaultDeck], deckLocked: [false, false], lockedDeckCards: [null, null], research: [[], []],
  };
}

export const unitAt = (state, cell) => state.units.find(unit => distance(unit, cell) === 0);
const invalid = message => ({ ok: false, message });

function unitAttack(state, actor, target, rawDamage) {
  const range = distance(actor, target);
  const middle = { x: (actor.x + target.x) / 2, y: (actor.y + target.y) / 2 };
  const cover = actor.kind === 'bow' && !actor.aimed && range === 2 && inside(middle)
    ? state.terrain?.[cellKey(middle)]?.feature : null;
  const miss = cover === 'tree' ? 50 : cover === 'rock' ? 25 : 0;
  const hit = previewHit(target, rawDamage);
  const healing = actor.kind === 'potion' && owns(state, actor.owner, 'alchemy')
    ? Math.min(hit.damage, Math.round((units.potion.hp - actor.hp) * 10) / 10) : 0;
  return { actorId: actor.id, targetId: target.id, rawDamage, miss, healing, ...hit };
}

function counterattackAvailable(state, defender, attacker) {
  if (!defender || !attacker || defender.hp <= 0 || attacker.hp <= 0 || defender.owner === attacker.owner) return false;
  const spec = units[defender.kind];
  const range = distance(defender, attacker);
  return Boolean(state.turnNumber > 2 && spec.damage && range > 0 && range <= spec.range && !wallBlocksShot(state, defender, attacker)
    && defender.counterattackTurn !== state.turnNumber && owns(state, defender.owner, 'counterattack'));
}

export function counterattackPreview(state) {
  const pending = state.pendingCounterattack;
  if (!pending) return null;
  const defender = state.units.find(unit => unit.id === pending.defenderId);
  const attacker = state.units.find(unit => unit.id === pending.attackerId);
  if (!counterattackAvailable(state, defender, attacker)) return null;
  return { ...unitAttack(state, defender, attacker, attackDamage(state, defender, distance(defender, attacker))),
    marker: 'attack', defender, attacker };
}

function indexPositions(state) {
  return {
    units: new Map(state.units.map(unit => [cellKey(unit), unit])),
    actors: new Map(state.units.map(unit => [unit.id, unit])),
    ore: new Set(state.ore.map(cellKey)),
    miners: minerCount(state, state.turn),
  };
}

function inspectedAction(state, action, index) {
  if (state.winner !== null) return invalid('Матч завершён.');
  const { type, cell, id, kind } = action;
  if (type === 'end') return { ok: true };

  const owner = state.turn;
  const unit = index.actors.get(id);
  const actor = unit?.owner === owner ? unit : null;
  if (type !== 'summon' && !canUseUnits(state)) return invalid('Первый ход — подготовка. Бойцы действуют со следующего своего хода.');
  if (type === 'ability') {
    const error = abilityError(actor, action);
    if (!error && action.skill === 'vault') {
      if (!cell || !inside(cell)) return invalid('Выбери клетку на поле.');
      if (actor.summonedOnTurn === state.turnNumber) return invalid('Перелёт доступен со следующего своего хода.');
      const movement = vaultPlan(state, index, actor, cell);
      return movement.error ? invalid(movement.error) : { ok: true, actorId: actor.id, movement };
    }
    if (!error && action.skill === 'splash' && wallBlocksShot(state, actor, cell)) return invalid('Целая стена перекрывает бросок.');
    return error ? invalid(error) : { ok: true, actorId: actor.id,
      rawDamage: action.skill === 'splash' ? attackDamage(state, actor) : undefined,
      splashDamage: action.skill === 'splash' ? attackDamage(state, actor, 1, 3) : undefined };
  }

  if (!cell || !inside(cell)) return invalid('Выбери клетку на поле.');
  const key = cellKey(cell);
  const target = index.units.get(key);
  const ore = index.ore.has(key);
  if (type === 'summon') {
    if (!Object.hasOwn(units, kind)) return invalid('Выбери юнита.');
    if (!deckFor(state, owner).cards.includes(kind)) return invalid('Этого юнита нет в твоей колоде.');
    if (kind === 'miner' && index.miners >= minesPerKingdom) {
      return invalid('Достигнут лимит шахтёров в твоём королевстве.');
    }
    if (target || ore || !canSummonAt(cell, owner, kind)) {
      return invalid('Выбери свободную клетку в зоне призыва.');
    }
    if (state.mana[owner] < units[kind].cost) return invalid('Не хватает маны.');
    return { ok: true };
  }

  if (!actor) return invalid('Выбери своего бойца.');
  if (units[actor.kind].passive) return invalid('Шахтёр остаётся на шахте и пассивно приносит ману.');
  const repeatAttack = actor.spent && type === 'attack' && target != null && actor.onslaughtTargetId === target.id;
  if (actor.spent && !repeatAttack) return invalid('Этот боец уже сделал шаг или атаковал.');

  const range = distance(actor, cell);
  const wall = wallOwner(cell);
  const enemyWall = wall === 1 - owner && state.walls[wall] > 0;
  if (type === 'climb') {
    if (actor.kind !== 'bow' || !owns(state, owner, 'borderArchers')) return invalid('Для подъёма нужен лучник с технологией «Пограничные стрелки».');
    if (actor.onWall) return invalid('Лучник уже занимает пост.');
    if (actor.summonedOnTurn === state.turnNumber) return invalid('Лучник сможет подняться на стену со своего следующего хода.');
    if (range > 1 || wall !== owner || state.walls[owner] <= 0 || !isWallPost(cell)) {
      return invalid('Выбери ближайший пост на своей целой стене.');
    }
    if (target && target !== actor) return invalid('Этот пост занят.');
    return { ok: true, actorId: actor.id };
  }
  if (type === 'move') {
    if (actor.usedVault) return invalid('После Перелёта можно атаковать, но шагать уже нельзя.');
    const movement = planMove(state, index, actor, cell);
    return movement ? { ok: true, actorId: actor.id, movement } : invalid('На эту клетку нельзя перейти.');
  }
  if (type !== 'attack') return invalid('Неизвестное действие.');

  const spec = units[actor.kind];
  if (!spec.damage || range === 0 || range > spec.range) return invalid('Цель вне дистанции атаки.');
  const rawDamage = attackDamage(state, actor, range);
  if (enemyWall && !(target?.owner === 1 - owner && target.onWall)) {
    const strength = range > 1 ? spec.rangedStrength ?? spec.strength : spec.strength;
    if (!canBreachWall(actor.kind) || strength < wallStrength || repeatAttack) return invalid('Эту позицию защищает стена.');
    if (wallBlocksShot(state, actor, cell)) return invalid('Целая стена перекрывает атаку.');
    const remaining = Math.max(0, Math.round((state.walls[wall] - rawDamage) * 10) / 10);
    return { ok: true, actorId: actor.id, wall, damage: Math.min(rawDamage, state.walls[wall]), remaining };
  }
  if (target?.owner === 1 - owner) {
    if (wallBlocksShot(state, actor, target)) return invalid('Целая стена перекрывает атаку.');
    const plan = unitAttack(state, actor, target, rawDamage);
    return { ok: true, ...plan, repeatAttack,
      counterRisk: counterattackAvailable(state, { ...target, hp: plan.remaining }, actor) };
  }
  return invalid('Эта атака не действует на выбранную цель.');
}

// The renderer asks the same validator used for a submitted command, without changing the match.
export function listBoardTargets(state, { unitId, summonKind, skill, climb = false } = {}) {
  const targets = new Map();
  if (state.winner !== null || state.pendingCounterattack || (!summonKind && unitId == null)) return targets;
  const index = indexPositions(state);
  const actor = index.actors.get(unitId);
  if (!summonKind && (!actor || actor.owner !== state.turn)) return targets;
  if (!summonKind && !skill && ((actor.spent && actor.onslaughtTargetId == null) || units[actor.kind].passive)) return targets;
  const spec = units[actor?.kind];
  const range = climb ? 1 : skill ? (abilities[skill]?.range ?? 0) : Math.max(spec?.range ?? 1, spec?.moveRange ?? 1);
  const left = summonKind ? 0 : Math.max(0, actor.x - range);
  const right = summonKind ? size - 1 : Math.min(size - 1, actor.x + range);
  const top = summonKind ? 0 : Math.max(0, actor.y - range);
  const bottom = summonKind ? size - 1 : Math.min(size - 1, actor.y + range);

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const cell = { x, y };
      const key = cellKey(cell);
      let command;
      if (summonKind) {
        command = { type: 'summon', kind: summonKind, cell };
      } else if (skill) {
        command = { type: 'ability', id: unitId, skill, cell };
      } else if (climb) {
        command = { type: 'climb', id: unitId, cell };
      } else {
        const wall = wallOwner(cell);
        const attack = index.units.has(key) || (wall === 1 - state.turn && state.walls[wall] > 0);
        command = { type: attack ? 'attack' : 'move', id: unitId, cell };
      }
      const plan = inspectedAction(state, command, index);
      if (plan.ok) {
        targets.set(key, { marker: skill ?? command.type, command,
          damage: plan.damage, remaining: plan.remaining, miss: plan.miss,
          rawDamage: plan.rawDamage, splashDamage: plan.splashDamage, shieldDamage: plan.shieldDamage, repeatAttack: plan.repeatAttack,
          healing: plan.healing, wall: plan.wall, counterRisk: plan.counterRisk });
      }
    }
  }
  return targets;
}

export function unitActionKind(state, unit) {
  if (!unit || !canUseUnits(state, unit.owner) || units[unit.kind].passive) return null;
  if (listBoardTargets(state, { unitId: unit.id }).size) return 'attackOrMove';
  if (unit.kind === 'bow' && listBoardTargets(state, { unitId: unit.id, climb: true }).size) return 'climb';
  for (const [skill, spec] of Object.entries(abilities)) {
    if (spec.kind !== unit.kind) continue;
    if (spec.range ? listBoardTargets(state, { unitId: unit.id, skill }).size : !abilityError(unit, { skill, cell: unit })) {
      return 'skill';
    }
  }
  return null;
}

export function availableUnitAction(state, unit) {
  switch (unitActionKind(state, unit)) {
    case 'attackOrMove': return 'У тебя ещё есть доступный шаг или атака.';
    case 'climb': return 'Лучник может подняться на стену.';
    case 'skill': return 'У твоего бойца готова способность.';
    default: return null;
  }
}

export function hasSummon(state) {
  if (state.winner !== null || state.pendingCounterattack) return false;
  const owner = state.turn;
  const affordable = deckFor(state, owner).cards.filter(kind => units[kind].cost <= state.mana[owner]);
  if (!affordable.length) return false;
  const index = indexPositions(state);
  // All fighters share placement rules. Miners require a workplace.
  const fighter = affordable.find(kind => kind !== 'miner');
  const first = owner === 0 ? 0 : wallRows[1] + 1;
  const limit = owner === 0 ? wallRows[0] : size;
  for (let y = first; y < limit; y++) {
    for (let x = 0; x < size; x++) {
      const cell = { x, y };
      const kind = isMine(cell, owner) ? 'miner' : fighter;
      if (affordable.includes(kind) && inspectedAction(state, { type: 'summon', kind, cell }, index).ok) return true;
    }
  }
  return false;
}

export function skippedAction(state) {
  if (state.acted || state.mana[state.turn] <= 0 || !canUseUnits(state)) return null;
  for (const unit of state.units) {
    const reason = availableUnitAction(state, unit);
    if (reason) return reason;
  }
  return null;
}

function finishAction(state) {
  state.units = state.units.filter(unit => unit.hp > 0);
  for (const unit of state.units) {
    if (unit.onslaughtTargetId != null && !state.units.some(target => target.id === unit.onslaughtTargetId)) {
      delete unit.onslaughtTargetId;
    }
  }
  for (const player of [0, 1]) {
    const occupant = unitAt(state, thrones[1 - player]);
    if (occupant?.owner !== player || (state.throneHolders && state.throneHolders[player] !== occupant.id)) {
      state.holds[player] = 0;
      if (state.throneHolders) state.throneHolders[player] = null;
    }
  }
  return { ok: true, state };
}

export function applyCommand(previous, command, player = previous.turn) {
  if (player !== 0 && player !== 1) return invalid('Неизвестное королевство.');
  if (command.type === 'surrender') {
    if (previous.winner !== null) return invalid('Матч завершён.');
    const state = { ...previous, winner: 1 - player, resultReason: 'surrender', lastEvent: 'Королевство сложило оружие.' };
    delete state.pendingCounterattack;
    return { ok: true, state };
  }
  if (command.type === 'counterattack') return resolveCounterattack(previous, command, player);
  if (previous.pendingCounterattack) return invalid('Дождись решения о контратаке.');
  if (command.type === 'research') return buyResearch(previous, player, command.direction);
  if (command.type === 'deck') {
    if (!canChooseDeck(previous, player)) return invalid('Колоду можно изменить в начале своего хода, до первого действия.');
    const selection = command.deckId === 'custom'
      ? (validDeckCards(command.cards) ? [...command.cards] : null)
      : (typeof command.deckId === 'string' && Object.hasOwn(decks, command.deckId) ? command.deckId : null);
    if (!selection) return invalid('Выбери хотя бы одного бойца. В колоде каждая карта может быть только один раз.');
    if (Array.isArray(selection) && !selection.some(canBreachWall)) {
      return invalid('Добавь лучника, мечника или копьеносца, чтобы пробить стену.');
    }
    const chosen = [...previous.decks];
    chosen[player] = selection;
    const lockedDeckCards = [...(previous.lockedDeckCards ?? [null, null])];
    lockedDeckCards[player] = null;
    return { ok: true, state: { ...previous, decks: chosen, lockedDeckCards } };
  }
  if (player !== previous.turn) return invalid('Дождись своего хода.');
  const plan = inspectedAction(previous, command, indexPositions(previous));
  if (!plan.ok) return plan;
  const state = structuredClone(previous);
  const owner = state.turn;
  const { type, cell } = command;
  if (state.deckLocked) state.deckLocked[owner] = true;
  state.lastEvent = null;
  delete state.impactCell;
  if (type === 'end') {
    const occupier = unitAt(state, thrones[1 - owner]);
    state.throneHolders ??= [null, null];
    if (occupier?.owner === owner) {
      if (state.throneHolders[owner] !== occupier.id) state.holds[owner] = 0;
      state.throneHolders[owner] = occupier.id;
    }
    if (occupier?.owner === owner && ++state.holds[owner] === 3) {
      state.winner = owner;
      state.resultReason = 'throne';
      return { ok: true, state };
    }
    if (state.turnNumber >= lastRound * 2 && state.turnNumber % 2 === 0) {
      const score = state.holds[0] - state.holds[1] || (state.wallDamage?.[0] ?? 0) - (state.wallDamage?.[1] ?? 0);
      state.winner = score === 0 ? 'draw' : score > 0 ? 0 : 1;
      state.resultReason = 'round-limit';
      return { ok: true, state };
    }
    finishCombatTurn(state, owner);
    for (const unit of state.units) if (unit.owner === owner) delete unit.onslaughtTargetId;
    state.turnNumber++;
    if (state.turnNumber % 2 === 1 && roundNumber(state) >= siegeStartRound) {
      for (const side of [0, 1]) damageWall(state, side, Math.min(1, state.walls[side]));
      if (previous.walls.some(Boolean) && !state.walls.some(Boolean)) state.lastEvent = 'Долгая осада разрушила последние укрепления.';
    }
    return { ok: true, state: startTurn(state, 1 - owner) };
  }
  // Used for the empty-turn prompt. Each fighter tracks their own action in spent.
  state.acted = true;
  if (type === 'summon') {
    const { kind } = command;
    const spec = units[kind];
    state.mana[owner] -= spec.cost;
    state.units.push({ id: state.nextId++, kind, owner, hp: spec.hp, worked: 0, spent: false,
      summonedOnTurn: state.turnNumber, cooldowns: {}, x: cell.x, y: cell.y });
    return { ok: true, state };
  }
  const actor = state.units.find(unit => unit.id === plan.actorId);
  if (type === 'attack' || (type === 'ability' && !plan.movement)) {
    const destination = cell ?? actor;
    state.combatCue = {
      seq: (previous.combatCue?.seq ?? 0) + 1,
      kind: type === 'ability' ? command.skill : actor.kind,
      actorId: actor.id,
      repeatAttack: Boolean(plan.repeatAttack),
      from: { x: actor.x, y: actor.y },
      to: { x: destination.x, y: destination.y },
    };
  }
  if (type === 'ability') {
    applyAbility(state, actor, command);
    if (plan.movement) {
      actor.usedVault = true;
      applyMovement(state, actor, resolveMove(previous, indexPositions(previous), actor, plan.movement));
    }
    return finishAction(state);
  }

  if (type === 'climb') {
    actor.x = cell.x;
    actor.y = cell.y;
    actor.onWall = true;
    state.lastEvent = 'Лучник занял пост на стене. Урон выстрела увеличен на 3.';
  } else if (type === 'move') {
    delete actor.onWall;
    applyMovement(state, actor, resolveMove(previous, indexPositions(previous), actor, plan.movement));
  } else if (plan.targetId != null) {
    delete actor.onslaughtTargetId;
    const target = state.units.find(unit => unit.id === plan.targetId);
    if (strikeUnit(state, actor, target, plan)) {
      if (!plan.repeatAttack && owns(state, owner, 'onslaught') && target.hp >= units[target.kind].hp / 2) {
        actor.onslaughtTargetId = target.id;
      }
      if (counterattackAvailable(state, target, actor)) {
        state.pendingCounterattack = {
          owner: target.owner, defenderId: target.id, attackerId: actor.id, seq: state.combatCue.seq,
        };
      }
    }
  } else {
    state.wallDamage ??= [0, 0];
    state.wallDamage[owner] = Math.round((state.wallDamage[owner] + plan.damage) * 10) / 10;
    damageWall(state, plan.wall, plan.damage);
    state.impactCell = cell;
    state.lastEvent = state.walls[plan.wall] ? 'Стена получила ' + plan.damage + ' урона.' : 'Вражеская стена разрушена!';
  }
  actor.spent = true;
  actor.idleTurns = 0;
  return finishAction(state);
}

function damageWall(state, side, damage) {
  if (damage <= 0) return;
  state.walls[side] = Math.max(0, Math.round((state.walls[side] - damage) * 10) / 10);
  if (state.walls[side] > 0) return;
  state.breachedAt ??= [null, null];
  state.breachedAt[side] = roundNumber(state);
  for (const unit of state.units) {
    if (unit.owner !== side || !unit.onWall) continue;
    delete unit.onWall;
    unit.idleTurns = 0;
  }
}

function applyMovement(state, actor, { cell, motion, drowned, failed }) {
  const from = { x: actor.x, y: actor.y };
  actor.x = cell.x;
  actor.y = cell.y;
  if (drowned) {
    actor.hp = 0;
    state.lastEvent = units[actor.kind].name + ' провалился в скрытое болото.';
  } else if (failed) {
    state.lastEvent = 'Копьеносец отступил: впереди вода, а места для приземления нет.';
  } else if (motion) {
    state.lastEvent = { bridge: 'Копьеносец переправился через воду.', mountain: 'Копьеносец перепрыгнул гору.',
      vault: 'Копьеносец выполнил Перелёт.' }[motion];
  }
  if (motion && distance(from, cell)) {
    state.combatCue = { seq: (state.combatCue?.seq ?? 0) + 1, kind: motion, actorId: actor.id,
      from, to: { x: cell.x, y: cell.y } };
  }
}

function strikeUnit(state, actor, target, plan) {
  delete actor.aimed;
  const offset = state.combatCue.counterattack ? 2 : plan.repeatAttack ? 1 : 0;
  const shotKey = cellKey(target) + offset * size * size;
  if (plan.miss && chance(state.seed, state.turnNumber, actor.id, shotKey) * 100 < plan.miss) {
    state.combatCue.blocked = true;
    state.lastEvent = 'Стрела попала в укрытие.';
    return false;
  }
  const hit = hitUnit(state, actor, target, plan.rawDamage);
  if (plan.healing > 0) {
    actor.hp = Math.round((actor.hp + plan.healing) * 10) / 10;
    state.combatCue.healing = plan.healing;
  }
  state.lastEvent = [
    hit.shieldDamage > 0 ? 'Щит −' + hit.shieldDamage : '',
    hit.damage > 0 ? 'Урон −' + hit.damage + ' HP' : '',
  ].filter(Boolean).join(' · ') || 'Удар заблокирован';
  return true;
}

function resolveCounterattack(previous, command, player) {
  const pending = previous.pendingCounterattack;
  if (previous.winner !== null || !pending || pending.seq !== command.seq) return invalid('Ответ больше недоступен.');
  if (pending.owner !== player) return invalid('Решение о контратаке принимает защитник.');
  if (typeof command.strike !== 'boolean') return invalid('Выбери ответный удар или пропуск.');
  const plan = command.strike ? counterattackPreview(previous) : null;
  if (command.strike && !plan) return invalid('Ответный удар больше недоступен.');
  const state = structuredClone(previous);
  delete state.pendingCounterattack;
  if (!plan) {
    state.lastEvent = 'Защитник пропустил контратаку.';
    return { ok: true, state };
  }
  const actor = state.units.find(unit => unit.id === plan.actorId);
  const target = state.units.find(unit => unit.id === plan.targetId);
  actor.counterattackTurn = state.turnNumber;
  actor.idleTurns = 0;
  state.combatCue = {
    seq: pending.seq + 1, kind: actor.kind, actorId: actor.id, counterattack: true,
    from: { x: actor.x, y: actor.y }, to: { x: target.x, y: target.y },
  };
  strikeUnit(state, actor, target, plan);
  state.lastEvent = 'Контратака · ' + state.lastEvent;
  return finishAction(state);
}
