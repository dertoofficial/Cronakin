import { applyCommand } from '../game/match.js';

export const turnSeconds = value => [60, 120, 300].includes(value) ? value : 120;

export function clockAfter(room, match, now, expired = false) {
  const before = room.match;
  const inactive = [...(room.inactive ?? [0, 0])];
  if (match.winner !== null) return { deadline: null };
  if (match.turnNumber !== before.turnNumber) {
    inactive[before.turn] = expired && !before.acted ? inactive[before.turn] + 1 : 0;
    return { deadline: now + turnSeconds(room.turnSeconds) * 1000, remaining: null, inactive };
  }
  if (before.pendingCounterattack && !match.pendingCounterattack) {
    return { deadline: now + (room.remaining ?? 0), remaining: null };
  }
  if (!before.pendingCounterattack && match.pendingCounterattack) {
    return { deadline: now + 15000, remaining: Math.max(0, room.deadline - now) };
  }
  return {};
}

// Resolve commands at their deadlines, even after a reconnect or a server restart.
export function advanceClock(room, now) {
  if (!room?.started || room.match.winner !== null) return room;
  if (!room.deadline) {
    const pending = room.match.pendingCounterattack;
    const budget = turnSeconds(room.turnSeconds) * 1000;
    return { ...room, deadline: now + (pending ? 15000 : budget), remaining: pending ? budget : null };
  }
  while (room.deadline && room.deadline <= now && room.match.winner === null) {
    const { match, deadline } = room;
    const pending = match.pendingCounterattack;
    const player = pending?.owner ?? match.turn;
    const abandoned = !pending && !match.acted && room.inactive?.[player] >= 2;
    const command = pending ? { type: 'counterattack', seq: pending.seq, strike: false }
      : { type: abandoned ? 'surrender' : 'end' };
    const result = applyCommand(match, command, player);
    if (!result.ok) throw new Error('Unexpected clock command failure');
    if (abandoned) result.state.resultReason = 'timeout';
    room = { ...room, ...clockAfter(room, result.state, deadline, true),
      match: result.state, revision: room.revision + 1, lastRequests: [null, null] };
  }
  return room;
}
