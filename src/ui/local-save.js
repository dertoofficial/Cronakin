import { canBreachWall, decks, units, validDeckCards } from '../data/units.js';
import { abilities } from '../game/abilities.js';
import { barracksDistance, constructionStrength, estate, mineCell, shiftLength, towers } from '../game/infrastructure.js';
import { overtimeLimit } from '../game/siege.js';
import { counterattackPreview, lastRound } from '../game/match.js';
import { directionNames, manaCapacity, owns, technologies } from '../game/research.js';
import {
  cellKey, createOre, distance, inside, isHall, isMine, isWallPost, kingdomOwner, size, thrones, wallOwner,
} from '../map/board.js';
import { createTerrain, weatherFor } from '../map/terrain.js';

// The key versions the rules and terrain generator. Store the seed once instead
// of writing all 400 tiles, including the hidden marshes, after each command.
const storageKey = 'cronakin.local.v1';
const demo = () => globalThis.document?.documentElement?.hasAttribute('data-static-demo');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const range = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const pair = (list, valid) => Array.isArray(list) && list.length === 2 && list.every(valid);
const bool = value => typeof value === 'boolean';
const flags = (object, ...names) => names.every(name => object[name] === undefined || bool(object[name]));
const cards = selection => validDeckCards(selection) && selection.some(canBreachWall);

function validResearch(ids) {
  return Array.isArray(ids) && ids.length === new Set(ids).size && ids.every(id =>
    typeof id === 'string' && (Object.hasOwn(directionNames, id) ||
      (Object.hasOwn(technologies, id) && ids.includes(technologies[id].branch) &&
        (!technologies[id].parent || ids.includes(technologies[id].parent)))));
}

function validHouses(match, owner, houses) {
  if (!Array.isArray(houses)) return false;
  const available = new Set(towers(owner).map(cellKey));
  return houses.every(house => record(house) && inside(house) && available.delete(cellKey(house)) &&
    bool(house.revealed) && Array.isArray(house.reserve) && house.reserve.length <= 2 &&
    house.reserve.every(member => record(member) && typeof member.kind === 'string' &&
      Object.hasOwn(units, member.kind) && !units[member.kind].passive &&
      integer(member.summonedOnTurn, 1, match.turnNumber)));
}

function validEstate(match, side, owner, occupied, byId) {
  if (!record(side) || !flags(side, 'expanded', 'disrupted')) return false;
  const { site, bank, courier, houses, shotTurn } = side;
  if ((side.expanded || side.disrupted || site) && !owns(match, owner, 'mineExpansion')) return false;
  if ((bank || courier) && !owns(match, owner, 'manaBank')) return false;
  if (houses !== undefined && (!owns(match, owner, 'hiddenSupport') || !validHouses(match, owner, houses))) return false;
  if (shotTurn !== undefined && (!integer(shotTurn, 1, match.turnNumber) || !houses?.some(h => h.revealed))) return false;

  // Barracks are passable. Only the mine site, bank and courier reserve map cells.
  for (const [kind, maxHp] of [['site', 1], ['bank', 15], ['courier', 10]]) {
    const asset = side[kind];
    if (asset === undefined) continue;
    if (!record(asset) || asset.kind !== kind || asset.owner !== owner || (kind !== 'site' && !range(asset.hp, .1, maxHp)) ||
        !inside(asset) || kingdomOwner(asset) !== owner || occupied.has(cellKey(asset))) return false;
    occupied.add(cellKey(asset));
    if (kind === 'site') {
      // The older preview stored a 1 HP placeholder on construction sites.
      if (site.strength === undefined ? site.hp !== 1 : site.strength !== constructionStrength || 'hp' in site) return false;
      if (side.expanded || distance(asset, mineCell(owner)) !== 0 ||
          !integer(site.finishes, match.turnNumber + 1, match.turnNumber + 8)) return false;
    } else if (isMine(asset, owner, true) || isHall(asset) ||
        towers(owner).some(t => distance(t, asset) === 0) ||
        // Legacy 3×3 saves may have a bank on the newly extended perimeter.
        houses?.some(h => barracksDistance(h, asset) === 0 && distance(h, asset) <= 1)) return false;
  }
  if (bank && !integer(bank.stored, 0, 10)) return false;
  if (courier) {
    if (!integer(courier.id, 1, match.nextId - 1) || byId.has(courier.id)) return false;
    byId.set(courier.id, courier);
    // A return trip may wait for room in the wallet even after its original due turn.
    const cargo = courier.cargo;
    if (cargo !== undefined && (!record(cargo) || !bool(cargo.deposit) || !integer(cargo.amount, 1, 5) ||
        !integer(cargo.arrives, 1, match.turnNumber + 2) ||
        (cargo.deposit && (!bank || bank.stored + cargo.amount > 10)))) return false;
  }
  return true;
}

function validBonuses(match, unit) {
  if (unit.woodenShield !== undefined && (unit.woodenShield !== true || unit.kind !== 'guard' ||
      !unit.shield || unit.shieldLevel || unit.shield3Pending)) return false;
  const has = id => owns(match, unit.owner, id);
  if (!flags(unit, 'shield3Pending', 'recoveryUsed', 'unstoppableAction', 'inspired', 'attackBonusPending') ||
      !range(unit.shield ?? 0, 0, units[unit.kind].hp) || !integer(unit.shieldLevel ?? 1, 1, 3) ||
      !integer(unit.attackBonusTurns ?? 0, 0, 2) || !integer(unit.idleTurns ?? 0, 0, 2) ||
      !integer(unit.counterattackTurn ?? 0, 0, match.turnNumber)) return false;
  if (unit.shieldLevel >= 2 && (!unit.shield || !has('shield2'))) return false;
  if ((unit.shieldLevel === 3 || unit.shield3Pending) && !has('shield3')) return false;
  if (unit.shield3Pending && unit.shield) return false;
  if (unit.inspired && (unit.kind !== 'miner' || !has('teamSpirit'))) return false;
  if (unit.recoveryUsed && (unit.kind !== 'potion' || !has('recovery'))) return false;
  if (unit.unstoppableAction && (unit.owner !== match.turn || unit.spent || !has('unstoppable'))) return false;
  return true;
}

function validUnits(match) {
  if (!Array.isArray(match.units) || match.units.length > size * size) return false;
  const occupied = new Set(match.ore.map(cellKey));
  const byId = new Map();
  // A save from before infrastructure was introduced has no estates.
  if (match.estates !== undefined && !pair(match.estates,
    (side, owner) => validEstate(match, side, owner, occupied, byId))) return false;
  for (const unit of match.units) {
    if (!record(unit) || !inside(unit) || occupied.has(cellKey(unit)) ||
        !integer(unit.id, 1, match.nextId - 1) || byId.has(unit.id) ||
        typeof unit.kind !== 'string' || !Object.hasOwn(units, unit.kind) || !integer(unit.owner, 0, 1)) return false;

    const spec = units[unit.kind];
    const tile = match.terrain[cellKey(unit)];
    if (tile?.water || tile?.feature === 'mountain' || !range(unit.hp, .1, spec.hp) ||
        !bool(unit.spent) || !integer(unit.worked, 0, shiftLength(unit) - 1) ||
        !integer(unit.summonedOnTurn, 1, match.turnNumber) ||
        (unit.kind === 'miner' && !isMine(unit, unit.owner, estate(match, unit.owner).expanded)) ||
        (unit.onWall && (unit.kind !== 'bow' || !isWallPost(unit) ||
          wallOwner(unit) !== unit.owner || !match.walls[unit.owner]))) return false;

    if (!record(unit.cooldowns) || !Object.entries(unit.cooldowns).every(([name, value]) =>
      Object.hasOwn(abilities, name) && abilities[name].kind === unit.kind &&
      integer(value, 0, abilities[name].cooldown + 1))) return false;
    if (!validBonuses(match, unit)) return false;
    occupied.add(cellKey(unit));
    byId.set(unit.id, unit);
  }
  for (const unit of match.units) {
    if (unit.onslaughtTargetId != null && (!unit.spent || unit.owner !== match.turn ||
        !owns(match, unit.owner, 'onslaught') || byId.get(unit.onslaughtTargetId)?.owner !== 1 - unit.owner)) return false;
  }
  return pair(match.throneHolders, (id, owner) => {
    if (match.holds[owner] === 0) return id === null;
    const unit = byId.get(id);
    return unit?.owner === owner && cellKey(unit) === cellKey(thrones[1 - owner]);
  });
}

function validMatch(match) {
  if (!record(match) || match.winner !== null || !Number.isSafeInteger(match.seed) ||
      !integer(match.turnNumber, 1, overtimeLimit * 2) ||
      (match.turnNumber > lastRound * 2 && !match.holds?.some?.(Boolean) && match.winner === null) ||
      (match.siegeTurns !== undefined && !pair(match.siegeTurns, n => integer(n, 0, 5))) ||
      (match.blockade != null && !integer(match.blockade, 0, 1)) ||
      (match.territory !== undefined && !pair(match.territory, n => integer(n, 0, 40))) ||
      !integer(match.recruits ?? 0, 0, 20) ||
      !integer(match.splashCaster ?? 0, 0, match.nextId) || !integer(match.turn, 0, 1) ||
      !integer(match.nextId, 1, Number.MAX_SAFE_INTEGER) || !bool(match.acted) ||
      match.weather !== weatherFor(match.seed, match.turnNumber)) return false;

  if (!pair(match.decks, deck => typeof deck === 'string' ? Object.hasOwn(decks, deck) : cards(deck)) ||
      !pair(match.lockedDeckCards, deck => deck === null || cards(deck)) || !pair(match.deckLocked, bool) ||
      !pair(match.research, validResearch) ||
      !pair(match.mana, (value, owner) => integer(value, 0, manaCapacity(match, owner))) ||
      !pair(match.walls, value => range(value, 0, 10)) || !pair(match.wallDamage, value => range(value, 0, 10)) ||
      !pair(match.holds, value => integer(value, 0, 2)) || !validUnits(match)) return false;

  if (match.lastBreachStrike && !pair(match.lastBreachStrike, n => n === null || integer(n, 1, match.turnNumber))) return false;
  if (match.manaReserveAt && !pair(match.manaReserveAt, n => n === null || integer(n, 1, match.turnNumber + 2))) return false;
  if (match.breachedAt && !pair(match.breachedAt, n => n === null || integer(n, 1, lastRound))) return false;
  if (match.lastEvent != null && typeof match.lastEvent !== 'string') return false;
  if (match.impactCell && !inside(match.impactCell)) return false;
  const cue = match.combatCue;
  if (match.helmets !== undefined && (!Array.isArray(match.helmets) || match.helmets.length > size * size ||
      !match.helmets.every(cell => record(cell) && inside(cell)))) return false;
  if (cue && (!integer(cue.seq, 1, Number.MAX_SAFE_INTEGER) || typeof cue.kind !== 'string' ||
      !cue.from || !cue.to || !inside(cue.from) || !inside(cue.to) ||
      !flags(cue, 'support', 'recovery', 'unstoppable'))) return false;
  if (cue?.reflections !== undefined && (!Array.isArray(cue.reflections) || cue.reflections.length > 9 ||
      !cue.reflections.every(hit => record(hit) && record(hit.from) && inside(hit.from) &&
        range(hit.damage, 0, 10) && range(hit.shieldDamage, 0, 10)))) return false;
  // Never resume a prompt that neither player can resolve.
  const reply = match.pendingCounterattack;
  if (!reply) return true;
  return reply.owner === 1 - match.turn && reply.seq === cue?.seq &&
    reply.attackerId === cue?.actorId && counterattackPreview(match)?.defender.owner === reply.owner;
}

export function loadLocalMatch() {
  try {
    if (demo()) return null;
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const state = JSON.parse(raw);
    if (!Number.isSafeInteger(state?.seed) || 'terrain' in state || 'ore' in state) return null;
    // Beta 5 saves can contain a five-HP alchemist.
    for (const unit of state.units) {
      if (unit.woodenShield && typeof unit.shield === 'number' && unit.shield > units.guard.equipmentHp && unit.shield <= 4) unit.shield = units.guard.equipmentHp;
      if (unit.kind === 'potion' && unit.hp > units.potion.hp && unit.hp <= 5) unit.hp = units.potion.hp;
    }
    const match = { ...state, terrain: createTerrain(state.seed), ore: createOre() };
    return validMatch(match) ? match : null;
  } catch {
    // Storage may be disabled or an older save may be incomplete.
    return null;
  }
}

export function saveLocalMatch(match) {
  try {
    // Room snapshots omit the seed. Training uses a fixed board without terrain.
    if (demo() || !Number.isSafeInteger(match?.seed) || !Array.isArray(match.terrain) ||
        match.terrain.length !== size * size) return false;
    if (match.winner !== null) {
      if (![0, 1, 'draw'].includes(match.winner)) return false;
      localStorage.removeItem(storageKey);
    } else {
      if (!validMatch(match)) return false;
      const { terrain, ore, ...state } = match;
      localStorage.setItem(storageKey, JSON.stringify(state));
    }
    return true;
  } catch {
    // A failed write must leave the last usable save and live match intact.
    return false;
  }
}
