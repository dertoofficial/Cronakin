import { units } from '../data/units.js';
import { advanceClock, clockAfter, turnSeconds } from './clock.js';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyCommand, createMatch } from '../game/match.js';
import { size, wallOwner } from '../map/board.js';
import { visibleEstates } from '../game/infrastructure.js';
import { visibleTerrain } from '../map/terrain.js';

const lifetime = 12 * 60 * 60 * 1000;
const capacity = 100;
const roomCode = /^[A-F0-9]{10}$/;
const actionTypes = new Set(['estate', 'summon', 'move', 'climb', 'attack', 'counterattack', 'ability', 'end', 'deck', 'research', 'surrender']);
const key = () => randomBytes(24).toString('hex');

const previousPresets = {
  siege: ['sword', 'bow', 'miner'],
  alchemy: ['sword', 'potion', 'miner'],
};

function restoreMatch(match) {
  for (const unit of match.units) {
    if (unit.woodenShield) unit.shield = Math.min(unit.shield, units.guard.equipmentHp);
    if (unit.kind === 'potion') unit.hp = Math.min(unit.hp, units.potion.hp);
  }
  match.lockedDeckCards ??= [0, 1].map(owner => {
    const preset = match.decks?.[owner];
    return match.deckLocked?.[owner] && typeof preset === 'string' && Object.hasOwn(previousPresets, preset)
      ? previousPresets[preset] : null;
  });
  match.wallDamage ??= [10 - match.walls[1], 10 - match.walls[0]];
  match.terrain?.forEach((_tile, key) => {
    if (wallOwner({ y: Math.floor(key / size) }) !== null) match.terrain[key] = null;
  });
}

export function createRoomStore(directory) {
  const file = directory ? join(directory, 'rooms.json') : null;
  let rooms = new Map();
  if (file) {
    mkdirSync(directory, { recursive: true });
    try {
      rooms = new Map(JSON.parse(readFileSync(file, 'utf8')));
      for (const room of rooms.values()) restoreMatch(room.match);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  function save(next) {
    if (!file) return;
    writeFileSync(file + '.tmp', JSON.stringify([...next]), { mode: 0o600 });
    renameSync(file + '.tmp', file);
  }
  return {
    rooms,
    commit(room) {
      save(new Map(rooms).set(room.code, room));
      rooms.set(room.code, room);
    },
    remove(code) {
      const next = new Map(rooms);
      next.delete(code);
      save(next);
      rooms.delete(code);
    },
  };
}

function reply(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Cronakin-Time': String(Date.now()),
  }).end(JSON.stringify(body));
}

function localAddresses(port) {
  const interfaces = Object.entries(networkInterfaces())
    .sort(([first], [second]) => Number(/wi.fi|wlan|ethernet/i.test(second)) -
      Number(/wi.fi|wlan|ethernet/i.test(first)));
  const addresses = interfaces.flatMap(([, entries]) => entries)
    .filter(entry => entry.family === 'IPv4' && !entry.internal &&
      /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(entry.address))
    .map(entry => 'http://' + entry.address + ':' + port);
  return [...new Set(addresses)];
}

function snapshot(room, player) {
  const { terrain, seed, ...match } = room.match;
  return {
    code: room.code,
    player,
    revision: room.revision,
    turnSeconds: turnSeconds(room.turnSeconds),
    inactive: room.inactive ?? [0, 0],
    deadline: room.match.winner === null ? room.deadline : null,
    ready: Boolean(room.started || room.tokens[1]),
    match: { ...match, estates: visibleEstates(match, player), terrain: visibleTerrain(terrain) },
  };
}

function findPlayer(request, room) {
  const header = request.headers.authorization;
  if (typeof header !== 'string' || !/^Bearer [a-f0-9]{48}$/.test(header)) return -1;
  const token = Buffer.from(header.slice(7), 'hex');
  return room.tokens.findIndex(candidate =>
    candidate && timingSafeEqual(token, Buffer.from(candidate, 'hex')));
}

async function jsonBody(request) {
  let bytes = 0;
  const chunks = [];
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 2048) return null;
    chunks.push(chunk);
  }
  if (!bytes) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

function startingDeck(match, owner, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, message: 'Не удалось прочитать колоду.' };
  if (body.deck === undefined) return { ok: true, state: match };
  if (body.deck?.type !== 'deck') return { ok: false, message: 'Выбери доступную колоду.' };
  return applyCommand(match, body.deck, owner);
}

export async function handleRooms(request, response, path, options) {
  const { rooms, commit } = options.store;
  const method = request.method;
  // Only a local client needs to distinguish a private launch from LAN hosting.
  if (path === '/api/rooms/access' && method === 'GET') {
    return reply(response, 200, { lan: Boolean(options.lan && localAddresses(options.port).length) });
  }
  if (method === 'POST' && request.headers['sec-fetch-site'] === 'cross-site') {
    return reply(response, 403, { message: 'Открой страницу игры, чтобы выполнить действие.' });
  }
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.touchedAt > lifetime) rooms.delete(code);
  }

  if (path === '/api/rooms' && method === 'POST') {
    const body = await jsonBody(request);
    if (rooms.size >= capacity) {
      return reply(response, 503, { message: 'Все комнаты заняты. Попробуй позже.' });
    }
    let code;
    do { code = randomBytes(5).toString('hex').toUpperCase(); } while (rooms.has(code));
    const deck = startingDeck(createMatch(randomInt(2 ** 32)), 0, body);
    if (!deck.ok) return reply(response, 422, { message: deck.message });
    const room = {
      code, tokens: [key(), null], revision: 0, turnSeconds: turnSeconds(body.turnSeconds),
      match: deck.state, touchedAt: now,
    };
    commit(room);
    return reply(response, 201, {
      ...snapshot(room, 0), token: room.tokens[0],
      addresses: options.lan ? localAddresses(options.port) : [],
    });
  }

  const [, api, collection, code, operation, extra] = path.split('/');
  if (api !== 'api' || collection !== 'rooms' || !roomCode.test(code ?? '') || extra !== undefined) {
    return reply(response, 404, { message: 'Проверь код комнаты.' });
  }
  const currentRoom = () => {
    const saved = rooms.get(code);
    const updated = advanceClock(saved, Date.now());
    if (updated !== saved) commit(updated);
    return updated;
  };
  let room = currentRoom();
  if (!room) return reply(response, 404, { message: 'Комната не найдена. Попроси новую ссылку.' });

  if (operation === 'join' && method === 'POST') {
    const body = await jsonBody(request);
    room = currentRoom();
    if (!room) return reply(response, 404, { message: 'Комната закрыта.' });
    const player = findPlayer(request, room);
    if (player !== -1) return reply(response, 200, { ...snapshot(room, player), token: room.tokens[player] });
    if (room.started || room.tokens[1]) return reply(response, 409, { message: 'Свободных мест нет.' });
    const deck = startingDeck(room.match, 1, body);
    if (!deck.ok) return reply(response, 422, { message: deck.message });
    room = { ...room, match: deck.state, started: true, tokens: [room.tokens[0], key()], touchedAt: now, revision: room.revision + 1 };
    room = advanceClock(room, Date.now());
    commit(room);
    return reply(response, 200, { ...snapshot(room, 1), token: room.tokens[1] });
  }

  const player = findPlayer(request, room);
  if (player === -1) return reply(response, 403, { message: 'Открой ссылку приглашения, чтобы войти.' });
  room.touchedAt = now;
  if (!operation && method === 'GET') return reply(response, 200, snapshot(room, player));
  if (operation === 'leave' && method === 'POST') {
    const opponent = 1 - player;
    if (!room.tokens[opponent]) {
      options.store.remove(code);
    } else {
      const tokens = [...room.tokens];
      tokens[player] = null;
      const match = room.match.winner === null ? applyCommand(room.match, { type: 'surrender' }, player).state : room.match;
      commit({ ...room, match, started: true, tokens, revision: room.revision + 1 });
    }
    return reply(response, 200, { ok: true });
  }
  if (operation !== 'command' || method !== 'POST') return reply(response, 404, { message: 'Действие не найдено.' });

  const body = await jsonBody(request);
  if (!body || !Number.isSafeInteger(body.revision) || !actionTypes.has(body.command?.type)) {
    return reply(response, 400, { message: 'Не удалось прочитать действие.' });
  }
  room = currentRoom();
  if (!room) return reply(response, 404, { message: 'Комната не найдена.' });
  if (findPlayer(request, room) !== player) return reply(response, 403, { message: 'Ты вышел из комнаты.' });
  const requestId = typeof body.id === 'string' && /^[0-9a-f]{32}$/.test(body.id) ? body.id : null;
  if (requestId && room.lastRequests?.[player] === requestId) return reply(response, 200, snapshot(room, player));
  if (body.revision !== room.revision) {
    return reply(response, 409, { ...snapshot(room, player), message: 'Поле обновилось. Выбери действие ещё раз.' });
  }
  if (body.command.type !== 'deck') {
    if (!room.tokens[1]) return reply(response, 409, { message: 'Дождись друга, чтобы начать матч.' });
    const expectedPlayer = body.command.type === 'counterattack' ? room.match.pendingCounterattack?.owner : room.match.turn;
    if (expectedPlayer !== player && body.command.type !== 'surrender') {
      return reply(response, 409, { message: body.command.type === 'counterattack'
        ? 'Решение о контратаке сейчас недоступно.' : 'Сейчас ход друга.' });
    }
  }

  const result = applyCommand(room.match, body.command, player);
  if (!result.ok) return reply(response, 422, { message: result.message });
  const lastRequests = [...(room.lastRequests ?? [null, null])];
  lastRequests[player] = requestId;
  room = { ...room, ...clockAfter(room, result.state, Date.now()), match: result.state, revision: room.revision + 1, lastRequests, touchedAt: now };
  commit(room);
  return reply(response, 200, snapshot(room, player));
}
