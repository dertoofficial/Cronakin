import { advanceCount, updateBlockade, siegeDamage, erosionRound, lastRound, roundNumber, siegeStartRound, recruitmentCost, resolveSiege, scorePosition } from './siege.js';
import { canBreachWall, decks, defaultDeck, equipmentFor, units, validDeckCards, weaponFor } from '../data/units.js';
import {
  canSummonAt, cellKey, createOre, distance, inside, isMine, isWallPost, kingdomOwner, size, thrones,
  wallBlocksShot, wallOwner, wallRows, wallStrength,
} from '../map/board.js';
import { abilities, abilityError, applyAbility } from './abilities.js';
import {
  alchemyHealing, attackDamage, finishCombatTurn, hitGarrison, hitUnit, livingMaxHp, previewHit, rewardKill, startCombatTurn,
} from './combat.js';
import {
  assetAt, assetList, barracksAt, capacity, consumeSupport, estate, estateCommand, hitAsset, inspire, miningPaused,
  disruptionThreshold, returnAmount, shiftLength, startEstateTurn, supportedShot,
} from './infrastructure.js';
import { chance, createTerrain, weatherFor } from '../map/terrain.js';
import { buyResearch, manaCapacity, minerYield, owns } from './research.js';
import { planMove, resolveMove, vaultPlan } from './movement.js';
import { nextState } from './state.js';

export const minerTenure = 5;
export const assaultRound = 16;
export { lastRound, roundNumber, siegeStartRound };
export function wallMomentum(state, owner = state.turn) {
  return roundNumber(state) >= assaultRound && state.lastBreachStrike?.[owner] !== state.turnNumber;
}
export function contestedSummon(state, owner, cell) {
  return !state.walls[owner] &&
    state.units.some(u => u.owner !== owner && !units[u.kind].passive &&
      (owner ? u.y > wallRows[owner] : u.y < wallRows[owner]) && distance(u, cell) <= 1);
}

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
const isWorking = (state, unit, turn) => unit.kind === 'miner' && unit.hp > 0 &&
  unit.worked < shiftLength(unit) && !miningPaused(state, unit.owner, turn) &&
  isMine(unit, unit.owner, estate(state, unit.owner).expanded);
export function incomeSources(state, owner, turn = state.turnNumber) {
  const workers = state.units.filter(u => u.owner === owner && isWorking(state, u, turn)).length;
  const blockaded = state.blockade === owner;
  const mining = blockaded ? Math.min(1, workers) : workers * minerYield(state, owner);
  const front = Number(!blockaded && advanceCount(state, owner) > 0);
  // A deck without miners can live off its supply train. Switching the deck
  // cannot combine this payment with active workers or paused construction shifts.
  let relief = 0;
  if (!blockaded && !minerCount(state, owner)) {
    if (!deckFor(state, owner).cards.includes('miner')) relief = turn >= 7 ? 4 : 0;
    else if (turn >= 11) relief = 1;
  }
  // Even turns belong to the second player, regardless of colour.
  return { mining, front, relief, blockaded, initiative: Number(turn === 8 || turn === 14) };
}

export function turnIncome(state, owner, turn = state.turnNumber) {
  const { mining, front, relief, initiative } = incomeSources(state, owner, turn);
  return 1 + mining + front + relief + initiative;
}
export const nextOwnerTurn = (state, owner) => state.turnNumber + (state.turn === owner ? 2 : 1);
export function nextMana(state, owner, turn = nextOwnerTurn(state, owner)) {
  const income = turn > 2 ? turnIncome(state, owner, turn) : 0;
  return Math.min(manaCapacity(state, owner, turn), state.mana[owner] + income + returnAmount(state, owner, turn));
}

function startTurn(state, owner) {
  state.turn = owner;
  state.acted = false;
  state.recruits = 0;
  delete state.splashCaster;
  scorePosition(state, owner);
  state.weather = weatherFor(state.seed, state.turnNumber);
  state.mana[owner] = Math.min(manaCapacity(state, owner), state.mana[owner] +
    (state.turnNumber > 2 ? turnIncome(state, owner) : 0));
  // The penalty was earned at the start of the opponent's turn. Pay it once,
  // then evaluate the other side. Never apply damage from a preview or a poll.
  updateBlockade(state, owner);
  if (state.blockade !== null) {
    for (const u of state.units) {
      if (u.owner === state.blockade && !units[u.kind].passive && kingdomOwner(u) === u.owner) hitGarrison(state, u);
    }
    removeDefeated(state);
    state.lastEvent = `Блокада · удар по гарнизону на ${siegeDamage(state, state.blockade)} HP. Шахта даст до 1 маны.`;
  }
  // Bank withdrawals may wait for space, but an earned shift cannot be carried over.
  startEstateTurn(state, owner);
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
    if (isWorking(state, unit, state.turnNumber)) unit.worked++;
  }
  state.units = state.units.filter(unit => unit.kind !== 'miner' || unit.worked < shiftLength(unit));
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

function coverChance(state, actor, target) {
  const range = distance(actor, target);
  if (actor.kind !== 'bow' || actor.aimed || range < 2) return 0;
  // Only obstacles directly on the firing line count. A supported shot can
  // pass through two intervening cells, each with its own cover chance.
  const dx = (target.x - actor.x) / range;
  const dy = (target.y - actor.y) / range;
  if (!Number.isInteger(dx) || !Number.isInteger(dy)) return 0;
  let chanceToHit = 100;
  for (let i = 1; i < range; i++) {
    const key = cellKey({ x: actor.x + i * dx, y: actor.y + i * dy });
    const cover = state.terrain?.[key]?.feature;
    if (cover === 'tree') chanceToHit *= 0.5;
    if (cover === 'rock') chanceToHit *= 0.75;
  }
  return 100 - chanceToHit;
}

function unitAttack(state, actor, target, rawDamage) {
  const miss = coverChance(state, actor, target);
  const hit = previewHit(target, rawDamage);
  const reflected = hit.reflection ? previewHit(actor, hit.reflection) : null;
  const actorHp = reflected?.remaining ?? actor.hp;
  const healing = alchemyHealing(state, actor, target, hit, actorHp);
  return { actorId: actor.id, targetId: target.id, rawDamage, miss, healing, ...hit,
    breaksWoodenShield: Boolean(target.woodenShield && hit.remainingShield === 0),
    reflectedDamage: reflected?.damage ?? 0, reflectedShieldDamage: reflected?.shieldDamage ?? 0 };
}

function inReach(state, actor, target) {
  const range = distance(actor, target);
  if (!range || range > weaponFor(actor).range) return false;
  if (actor.kind !== 'guard' || range === 1) return true;
  if (actor.x !== target.x && actor.y !== target.y) return false;
  // A lunge needs room to step forward. Never inspect hidden marshes in a targeting query.
  const mid = { x:(actor.x + target.x) / 2, y:(actor.y + target.y) / 2 };
  return !unitAt(state, mid) && !assetAt(state, mid) && !state.ore.some(ore => distance(mid, ore) === 0) &&
    state.terrain?.[cellKey(mid)]?.feature !== 'mountain';
}

const strikeCue = actor => actor.kind === 'guard' ? (actor.woodenShield ? 'bash' : 'lunge') : actor.kind;

function counterattackAvailable(state, defender, attacker) {
  if (!defender || !attacker || defender.hp <= 0 || attacker.hp <= 0 || defender.owner === attacker.owner) return false;
  const spec = units[defender.kind];
  return Boolean(state.turnNumber > 2 && spec.damage && inReach(state, defender, attacker) && !wallBlocksShot(state, defender, attacker)
    && owns(state, defender.owner, 'counterattack')
    && (defender.counterattackTurn !== state.turnNumber || owns(state, defender.owner, 'revenge')));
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
  const assets = new Map(assetList(state).map(asset => [cellKey(asset), asset]));
  const positions = new Map(), actors = new Map();
  let miners = 0;
  for (const unit of state.units) {
    positions.set(cellKey(unit), unit);
    actors.set(unit.id, unit);
    if (unit.owner === state.turn && unit.kind === 'miner') miners++;
  }
  const ore = new Set(state.ore.map(cellKey));
  for (const key of assets.keys()) ore.add(key);
  return { assets, units: positions, actors, ore, miners };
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
    if (!error && action.skill === 'shieldThrow') {
      if (actor.summonedOnTurn === state.turnNumber) return invalid('Бросок щита доступен со следующего своего хода.');
      const key = cellKey(cell);
      const asset = index.assets.get(key);
      const target = index.units.get(key) ?? (asset?.kind === 'courier' ? asset : null);
      if (!target || target.owner === owner) return invalid('Для броска выбери вражеского бойца.');
      if (wallBlocksShot(state, actor, target)) return invalid('Целая стена перекрывает бросок.');
      const damage = attackDamage(state, actor, 1, abilities.shieldThrow.damage);
      return { ok: true, ...unitAttack(state, actor, target, damage), asset: target.kind === 'courier' };
    }
    if (!error && action.skill === 'vault') {
      if (!cell || !inside(cell)) return invalid('Выбери клетку на поле.');
      if (actor.summonedOnTurn === state.turnNumber) return invalid('Перелёт доступен со следующего своего хода.');
      const movement = vaultPlan(state, index, actor, cell);
      return movement.error ? invalid(movement.error) : { ok: true, actorId: actor.id, movement };
    }
    if (!error && action.skill === 'splash') {
      // Recovery refreshes only this spell. It never grants a move or a normal attack.
      if (actor.spent && state.splashCaster !== actor.id) return invalid('На бросок нужно действие.');
      if (state.splashCaster != null && state.splashCaster !== actor.id) return invalid('В этом ходу зелье по области уже бросил другой алхимик.');
      if (actor.summonedOnTurn === state.turnNumber) return invalid('Бросок по области доступен со следующего хода.');
    }
    if (!error && action.skill === 'splash' && wallBlocksShot(state, actor, cell)) return invalid('Целая стена перекрывает бросок.');
    return error ? invalid(error) : { ok: true, actorId: actor.id,
      rawDamage: action.skill === 'splash' ? attackDamage(state, actor, 1, abilities.splash.damage) : undefined,
      splashDamage: action.skill === 'splash' ? attackDamage(state, actor, 1, abilities.splash.edgeDamage) : undefined };
  }

  if (!cell || !inside(cell)) return invalid('Выбери клетку на поле.');
  const key = cellKey(cell);
  const target = index.units.get(key);
  const ore = index.ore.has(key);
  if (type === 'summon') {
    if (!Object.hasOwn(units, kind)) return invalid('Выбери юнита.');
    if (!deckFor(state, owner).cards.includes(kind)) return invalid('Этого юнита нет в твоей колоде.');
    if (kind === 'miner' && miningPaused(state, owner)) return invalid('На шахте идёт стройка.');
    if (kind === 'miner' && index.miners >= capacity(state, owner)) {
      return invalid('Все рабочие места заняты.');
    }
    if (target || ore || !canSummonAt(cell, owner, kind, estate(state, owner).expanded)) {
      return invalid('Выбери свободную клетку в зоне призыва.');
    }
    if (!Number.isFinite(recruitmentCost(state, kind))) return invalid('За ход можно призвать только двух бойцов.');
    if (state.mana[owner] < recruitmentCost(state, kind)) return invalid('Не хватает маны.');
    const house = !units[kind].passive && barracksAt(state, owner, cell);
    if (house) {
      if (house.reserve.length >= 2) return invalid('Казарма заполнена. Выбери другую казарму или клетку за её стенами.');
      return { ok: true, garrison: { x: house.x, y: house.y } };
    }
    if (kind !== 'miner' && contestedSummon(state, owner, cell)) {
      return invalid('После прорыва нельзя призывать бойцов вплотную к захватчику.');
    }
    return { ok: true };
  }

  if (!actor) return invalid('Выбери своего бойца.');
  if (units[actor.kind].passive) return invalid('Шахтёр остаётся на шахте и пассивно приносит ману.');
  const asset = type === 'attack' && !target ? index.assets.get(key) : null;
  const subject = target ?? asset;
  const repeatAttack = actor.spent && type === 'attack' && subject?.id != null && actor.onslaughtTargetId === subject.id;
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
  if (type === 'attack' && actor.summonedOnTurn === state.turnNumber && !state.walls[owner]) {
    return invalid('После прорыва подкрепление атакует со следующего хода.');
  }
  if (type !== 'attack') return invalid('Неизвестное действие.');

  const spec = weaponFor(actor);
  const support = range > spec.range && supportedShot(state, actor, cell);
  if (!spec.damage || (!inReach(state, actor, cell) && !support)) return invalid('Цель вне дистанции атаки или путь перекрыт.');
  const rawDamage = attackDamage(state, actor, range);
  if (enemyWall && !(target?.owner === 1 - owner && target.onWall)) {
    const strength = range > 1 ? spec.rangedStrength ?? spec.strength : spec.strength;
    if (!canBreachWall(actor.kind) || strength < wallStrength || repeatAttack) return invalid('Эту позицию защищает стена.');
    if (wallBlocksShot(state, actor, cell)) return invalid('Целая стена перекрывает атаку.');
    const momentum = wallMomentum(state, owner);
    const total = rawDamage + Number(momentum);
    const remaining = Math.max(0, Math.round((state.walls[wall] - total) * 10) / 10);
    return { ok: true, actorId: actor.id, wall, damage: Math.min(total, state.walls[wall]), remaining,
      support, momentum, miss: coverChance(state, actor, cell) };
  }
  if (subject?.owner === 1 - owner) {
    if (asset?.kind === 'site' && (range > 1 ? spec.rangedStrength ?? spec.strength : spec.strength) <= disruptionThreshold) {
      return invalid('Для срыва стройки нужно оружие прочнее 50%.');
    }
    if (asset && asset.kind !== 'courier' && (actor.kind === 'potion' || repeatAttack)) {
      return invalid('Эта атака не действует на постройки.');
    }
    if (wallBlocksShot(state, actor, subject)) return invalid('Целая стена перекрывает атаку.');
    if (asset?.kind === 'site') return { ok: true, actorId: actor.id, asset: true, disrupt: true };
    const plan = unitAttack(state, actor, subject, rawDamage);
    const survives = plan.reflectedDamage < actor.hp;
    return { ok: true, ...plan, repeatAttack, support, asset: Boolean(asset),
      grantsAction: Boolean(repeatAttack && !plan.remaining && survives && owns(state, owner, 'unstoppable')),
      counterRisk: !asset && survives && counterattackAvailable(state, {
        ...target, hp: plan.remaining, woodenShield: target.woodenShield && plan.remainingShield > 0,
      }, actor) };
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
  const range = climb ? 1 : skill ? (abilities[skill]?.range ?? 0)
    : actor?.kind === 'guard' ? 2
    : actor?.kind === 'bow' && owns(state, actor.owner, 'hiddenSupport') ? 3 : Math.max(2, spec?.range ?? 1, spec?.moveRange ?? 1);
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
        const attack = index.units.has(key) || index.assets.has(key) || (wall === 1 - state.turn && state.walls[wall] > 0);
        command = { type: attack ? 'attack' : 'move', id: unitId, cell };
      }
      const plan = inspectedAction(state, command, index);
      if (plan.ok) {
        targets.set(key, { marker: skill === 'shieldThrow' ? 'attack' : skill ?? command.type, command, garrison: plan.garrison,
          damage: plan.damage, remaining: plan.remaining, miss: plan.miss,
          rawDamage: plan.rawDamage, splashDamage: plan.splashDamage, shieldDamage: plan.shieldDamage, repeatAttack: plan.repeatAttack,
          breaksWoodenShield: plan.breaksWoodenShield,
          healing: plan.healing, wall: plan.wall, counterRisk: plan.counterRisk,
          asset: plan.asset, disrupt: plan.disrupt, support: plan.support, grantsAction: plan.grantsAction, momentum: plan.momentum,
          reflectedDamage: plan.reflectedDamage, reflectedShieldDamage: plan.reflectedShieldDamage });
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
  const affordable = deckFor(state, owner).cards.filter(kind => recruitmentCost(state, kind) <= state.mana[owner]);
  if (!affordable.length) return false;
  const index = indexPositions(state);
  // All fighters share placement rules. Miners require a workplace.
  const fighter = affordable.find(kind => kind !== 'miner');
  const first = owner === 0 ? 0 : wallRows[1] + 1;
  const limit = owner === 0 ? wallRows[0] : size;
  for (let y = first; y < limit; y++) {
    for (let x = 0; x < size; x++) {
      const cell = { x, y };
      const kind = isMine(cell, owner, estate(state, owner).expanded) ? 'miner' : fighter;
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

function removeDefeated(state) {
  for (const unit of state.units) {
    if (unit.kind !== 'guard' || unit.hp > 0) continue;
    state.helmets ??= [];
    if (!state.helmets.some(cell => cellKey(cell) === cellKey(unit))) state.helmets.push({x:unit.x, y:unit.y});
  }
  state.units = state.units.filter(unit => unit.hp > 0);
  for (const unit of state.units) {
    if (unit.onslaughtTargetId != null && state.estates?.[1 - unit.owner]?.courier?.id !== unit.onslaughtTargetId &&
        !state.units.some(target => target.id === unit.onslaughtTargetId)) {
      delete unit.onslaughtTargetId;
    }
  }
}

function finishAction(state) {
  removeDefeated(state);
  for (const player of [0, 1]) {
    const occupant = unitAt(state, thrones[1 - player]);
    if (occupant?.owner !== player || (state.throneHolders && state.throneHolders[player] !== occupant.id)) {
      state.holds[player] = 0;
      if (state.throneHolders) state.throneHolders[player] = null;
    }
  }
  if (state.turnNumber > lastRound * 2 && !state.holds.some(Boolean)) {
    delete state.pendingCounterattack;
    resolveSiege(state);
  }
  return { ok: true, state };
}

export function applyCommand(previous, command, player = previous.turn) {
  return execute(previous, command, player, nextState);
}

// Workers own their matches exclusively. Never keep or reuse an input snapshot
// after this call. Wall erosion and combat cues still read the previous values.
const consumeSnapshot = state => ({ ...state, walls: state.walls.slice() });
export function advanceSimulation(previous, command, player = previous.turn) {
  return execute(previous, command, player, consumeSnapshot);
}

function execute(previous, command, player, copy) {
  if (player !== 0 && player !== 1) return invalid('Неизвестное королевство.');
  if (command.type === 'surrender') {
    if (previous.winner !== null) return invalid('Матч завершён.');
    const state = { ...previous, winner: 1 - player, resultReason: 'surrender', lastEvent: 'Королевство сложило оружие.' };
    delete state.pendingCounterattack;
    return { ok: true, state };
  }
  if (command.type === 'counterattack') return resolveCounterattack(previous, command, player, copy);
  if (previous.pendingCounterattack) return invalid('Дождись решения о контратаке.');
  if (command.type === 'research') {
    const result = buyResearch(previous, player, command.direction);
    if (result.ok && command.direction === 'teamSpirit') inspire(result.state, player);
    return result;
  }
  if (command.type === 'deck') {
    if (!canChooseDeck(previous, player)) return invalid('Колоду можно изменить в начале своего хода, до первого действия.');
    const selection = command.deckId === 'custom'
      ? (validDeckCards(command.cards) ? [...command.cards] : null)
      : (typeof command.deckId === 'string' && Object.hasOwn(decks, command.deckId) ? command.deckId : null);
    if (!selection) return invalid('Выбери хотя бы одного бойца. В колоде каждая карта может быть только один раз.');
    if (Array.isArray(selection) && !selection.some(canBreachWall)) {
      return invalid('Для осады нужен мечник, лучник, копьеносец или страж.');
    }
    const chosen = [...previous.decks];
    chosen[player] = selection;
    const lockedDeckCards = [...(previous.lockedDeckCards ?? [null, null])];
    lockedDeckCards[player] = null;
    return { ok: true, state: { ...previous, decks: chosen, lockedDeckCards } };
  }
  if (player !== previous.turn) return invalid('Дождись своего хода.');
  if (previous.winner !== null) return invalid('Матч завершён.');
  if (command.type === 'estate') return estateCommand(previous, command, deckFor(previous, player).cards);
  const plan = inspectedAction(previous, command, command.type === 'end' ? null : indexPositions(previous));
  if (!plan.ok) return plan;
  if (plan.garrison) {
    return estateCommand(previous, { order: 'recruit', cell: plan.garrison, kind: command.kind }, deckFor(previous, player).cards);
  }
  const state = copy(previous);
  const owner = state.turn;
  const { type, cell } = command;
  if (state.deckLocked) state.deckLocked[owner] = true;
  state.lastEvent = null;
  delete state.impactCell;
  if (type === 'end') {
    const occupier = unitAt(state, thrones[1 - owner]);
    state.throneHolders ??= [null, null];
    const eligible = occupier?.owner === owner && (roundNumber(state) <= lastRound ||
      (state.holds[owner] > 0 && state.throneHolders[owner] === occupier.id));
    if (eligible) {
      if (state.throneHolders[owner] !== occupier.id) state.holds[owner] = 0;
      state.throneHolders[owner] = occupier.id;
    }
    if (eligible && ++state.holds[owner] === 3) {
      state.winner = owner;
      state.resultReason = 'throne';
      return { ok: true, state };
    }
    resolveSiege(state);
    if (state.winner !== null) return { ok: true, state };
    finishCombatTurn(state, owner);
    for (const unit of state.units) {
      if (unit.owner !== owner) continue;
      delete unit.onslaughtTargetId;
      delete unit.unstoppableAction;
    }
    state.turnNumber++;
    if (state.turnNumber % 2 === 1 && roundNumber(state) >= erosionRound) {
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
    state.mana[owner] -= recruitmentCost(state, kind);
    if (!spec.passive) state.recruits = (state.recruits ?? 0) + 1;
    state.units.push({ id: state.nextId++, kind, owner, hp: spec.hp, worked: 0, spent: false,
      summonedOnTurn: state.turnNumber, cooldowns: {}, ...equipmentFor(kind), x: cell.x, y: cell.y });
    if (kind === 'miner') inspire(state, owner);
    return { ok: true, state };
  }
  const actor = state.units.find(unit => unit.id === plan.actorId);
  if (type === 'attack' || (type === 'ability' && !plan.movement)) {
    const destination = cell ?? actor;
    state.combatCue = {
      seq: (previous.combatCue?.seq ?? 0) + 1,
      kind: type === 'ability' ? command.skill : strikeCue(actor),
      actorId: actor.id,
      repeatAttack: Boolean(plan.repeatAttack),
      from: { x: actor.x, y: actor.y },
      to: { x: destination.x, y: destination.y },
    };
  }
  if (type === 'ability') {
    applyAbility(state, actor, command);
    if (command.skill === 'shieldThrow') {
      actor.spent = true;
      delete actor.unstoppableAction;
      const target = plan.asset ? assetAt(state, cell) : state.units.find(unit => unit.id === plan.targetId);
      strikeUnit(state, actor, target, plan);
    }
    if (plan.movement) {
      actor.usedVault = true;
      applyMovement(state, actor, resolveMove(previous, indexPositions(previous), actor, plan.movement));
    }
    return finishAction(state);
  }

  const bonus = actor.unstoppableAction;
  delete actor.unstoppableAction;
  if (plan.support) {
    consumeSupport(state, actor);
    state.combatCue.support = true;
  }
  if (type === 'climb') {
    actor.x = cell.x;
    actor.y = cell.y;
    actor.onWall = true;
    state.lastEvent = 'Лучник занял пост на стене. Урон выстрела увеличен на 3.';
  } else if (type === 'move') {
    delete actor.onWall;
    applyMovement(state, actor, resolveMove(previous, indexPositions(previous), actor, plan.movement));
  } else if (plan.targetId != null || plan.asset) {
    delete actor.onslaughtTargetId;
    const target = plan.asset ? assetAt(state, cell) : state.units.find(unit => unit.id === plan.targetId);
    if (strikeUnit(state, actor, target, plan)) {
      const maxHp = livingMaxHp(target);
      const threshold = owns(state, owner, 'unstoppable') ? 0.25 : 0.5;
      if (!bonus && !plan.repeatAttack && maxHp && owns(state, owner, 'onslaught') && plan.remaining >= maxHp * threshold) {
        actor.onslaughtTargetId = target.id;
      }
      if (plan.grantsAction) {
        actor.unstoppableAction = true;
        state.combatCue.unstoppable = true;
        state.lastEvent += ' · Неудержимость даёт ещё одно действие.';
      }
      if (!plan.asset && counterattackAvailable(state, target, actor)) {
        state.pendingCounterattack = {
          owner: target.owner, defenderId: target.id, attackerId: actor.id, seq: state.combatCue.seq,
        };
      }
    }
  } else if (hitsTarget(state, actor, cell, plan)) {
    if (plan.momentum) {
      state.lastBreachStrike ??= [null, null];
      state.lastBreachStrike[owner] = state.turnNumber;
      state.combatCue.momentum = true;
    }
    state.wallDamage ??= [0, 0];
    state.wallDamage[owner] = Math.round((state.wallDamage[owner] + plan.damage) * 10) / 10;
    damageWall(state, plan.wall, plan.damage);
    state.impactCell = cell;
    state.lastEvent = state.walls[plan.wall] ? 'Стена получила ' + plan.damage + ' урона.' : 'Вражеская стена разрушена!';
  }
  actor.spent = !actor.unstoppableAction;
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
      march: 'Марш · две клетки вперёд.', vault: 'Копьеносец выполнил Перелёт.' }[motion];
  }
  if (motion && distance(from, cell)) {
    state.combatCue = { seq: (state.combatCue?.seq ?? 0) + 1, kind: motion, actorId: actor.id,
      from, to: { x: cell.x, y: cell.y } };
  }
}

function hitsTarget(state, actor, target, plan) {
  delete actor.aimed;
  const offset = state.combatCue.counterattack ? state.combatCue.seq + 2 : plan.repeatAttack ? 1 : 0;
  const shotKey = cellKey(target) + offset * size * size;
  if (plan.miss && chance(state.seed, state.turnNumber, actor.id, shotKey) * 100 < plan.miss) {
    state.combatCue.blocked = true;
    state.lastEvent = 'Стрела попала в укрытие.';
    return false;
  }
  return true;
}

function strikeUnit(state, actor, target, plan) {
  if (!hitsTarget(state, actor, target, plan)) return false;
  if (plan.asset) {
    if (target.kind === 'courier' && !plan.remaining) rewardKill(state, actor);
    hitAsset(state, target, plan.damage);
  } else {
    const hit = hitUnit(state, actor, target, plan.rawDamage);
    state.lastEvent = [
      hit.shieldDamage > 0 ? 'Щит −' + hit.shieldDamage : '',
      hit.damage > 0 ? 'Урон −' + hit.damage + ' HP' : '',
      hit.reflection > 0 ? 'Отражено ' + hit.reflection : '',
    ].filter(Boolean).join(' · ') || 'Удар заблокирован';
  }
  if (plan.healing > 0) {
    actor.hp = Math.round((actor.hp + plan.healing) * 10) / 10;
    state.combatCue.healing = plan.healing;
  }
  return true;
}

function resolveCounterattack(previous, command, player, copy) {
  const pending = previous.pendingCounterattack;
  if (previous.winner !== null || !pending || pending.seq !== command.seq) return invalid('Ответ больше недоступен.');
  if (pending.owner !== player) return invalid('Решение о контратаке принимает защитник.');
  if (typeof command.strike !== 'boolean') return invalid('Выбери ответный удар или пропуск.');
  const plan = command.strike ? counterattackPreview(previous) : null;
  if (command.strike && !plan) return invalid('Ответный удар больше недоступен.');
  const state = copy(previous);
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
    seq: pending.seq + 1, kind: strikeCue(actor), actorId: actor.id, counterattack: true,
    from: { x: actor.x, y: actor.y }, to: { x: target.x, y: target.y },
  };
  strikeUnit(state, actor, target, plan);
  state.lastEvent = 'Контратака · ' + state.lastEvent;
  return finishAction(state);
}
