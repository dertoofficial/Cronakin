import { createMatch, listBoardTargets } from './match.js';
import { distance, thrones } from '../map/board.js';

export function createTutorialMatch() {
  const match = createMatch(0);
  // This lesson starts after both kingdoms have finished deployment.
  match.turnNumber = 3;
  match.terrain = null;
  match.walls[1] = 3;
  match.nextId = 2;
  match.units.push({ id: 1, kind: 'sword', owner: 0, hp: 5, spent: false,
    x: 9, y: 13, worked: 0, cooldowns: {} });
  return match;
}

// Use the same restricted targets for the turn count, selection and board.
export function tutorialTargets(match, summoned, actor) {
  if (!summoned || !actor) return new Map();
  const targets = listBoardTargets(match, { unitId: actor.id });
  if (actor.id !== 1) return targets;
  const goal = match.walls[1] ? { x: 9, y: 14 } : thrones[1];
  for (const [key, action] of targets) {
    if (action.marker === 'move' && distance(action.command.cell, goal) >= distance(actor, goal)) targets.delete(key);
  }
  return targets;
}

export function tutorialPrompt(match, summoned, actor, summoning = false) {
  if (match.winner !== null) return match.winner === 0
    ? { title: 'Обучение пройдено', hint: 'Трон захвачен!' }
    : { title: 'Матч окончен', hint: 'Попробуй пройти обучение ещё раз.' };
  if (!summoned) return summoning
    ? { title: 'Призови мечника', hint: 'Нажми на свободную клетку в зелёной зоне за синей стеной.' }
    : { title: 'Первый призыв', hint: 'Выбери карту мечника внизу экрана.' };

  if (match.units.some(unit => unit.owner === 0 && distance(unit, thrones[1]) === 0)) {
    return { title: 'Удержание ' + match.holds[0] + '/3', hint: 'Оставь мечника на троне и нажми «Завершить ход».' };
  }
  const lead = match.units.find(unit => unit.id === 1);
  if (actor && actor.id !== lead.id && !actor.spent) {
    return { title: 'Второй мечник', hint: lead.spent
      ? 'Можешь шагнуть на светлую клетку или завершить ход.'
      : 'Можешь шагнуть на светлую клетку или выбрать передового мечника.' };
  }
  if (lead.spent) {
    return { title: !match.walls[1] && lead.y === 14 ? 'Стена разрушена' : 'Шаг сделан',
      hint: 'Нажми «Завершить ход». В обучении соперник пропускает свой ход.' };
  }
  if (actor?.id !== lead.id) {
    return { title: 'Выбери мечника', hint: match.walls[1]
      ? 'Нажми на мечника у красной стены.'
      : 'Выбери передового мечника у красного королевства.' };
  }
  if (match.walls[1]) return lead.y < 14
    ? { title: 'Шаг к стене', hint: 'Нажми на светлую клетку у красной стены.' }
    : { title: 'Пробей стену', hint: 'Нажми на участок стены с красным контуром. Хватит одного удара.' };
  return { title: 'Шаг к трону', hint: 'Выбери светлую клетку ближе к золотому трону красных.' };
}
