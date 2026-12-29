import { directionNames, owns } from './research.js';

// Local hot-seat play shares one cabinet. A remote player only earns medals
// for their own side. Conditions rely solely on publicly observable outcomes.
export const honours = [
  ['lesson', 'Посвящение', 'Заверши обучение победой.'],
  ['breach', 'Стенобой', 'Разрушь стену своим ударом.'],
  ['response', 'Ответный ход', 'Нанеси ответный удар в ход соперника.'],
  ['alchemy', 'Живая вода', 'Восстанови здоровье обычной атакой алхимика.'],
  ['council', 'Полный совет', 'Открой четыре направления за один матч.'],
  ['shield', 'Зеркальный щит', 'Получи щит третьего уровня.'],
  ['mine', 'Вторая смена', 'Заверши расширение шахты.'],
  ['crown', 'По праву трона', 'Победи, удержав трон три хода.'],
];

export function earnedHonours(before, state, player, training) {
  if (!before || before === state || before.winner !== null) return [];
  if (training) return state.winner === 0 && state.resultReason === 'throne' ? ['lesson'] : [];
  const earned = new Set();
  const cue = state.combatCue;
  const actor = cue && before.units.find(u => u.id === cue.actorId);
  for (const owner of player == null ? [0, 1] : [player]) {
    if (state.winner === owner && state.resultReason === 'throne') earned.add('crown');
    if (state.wallDamage?.[owner] > before.wallDamage?.[owner] && !state.walls[1 - owner]) earned.add('breach');
    if (actor?.owner === owner && cue.seq !== before.combatCue?.seq && !cue.blocked) {
      if (cue.counterattack) earned.add('response');
      if (cue.kind === 'potion' && cue.healing > 0) earned.add('alchemy');
    }
    if (Object.keys(directionNames).every(id => owns(state, owner, id))) earned.add('council');
    if (state.units.some(u => u.owner === owner && u.shieldLevel === 3)) earned.add('shield');
    if (state.estates?.[owner]?.expanded) earned.add('mine');
  }
  return [...earned];
}
