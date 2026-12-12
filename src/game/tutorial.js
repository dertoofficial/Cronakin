import { createMatch } from './match.js';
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

export function tutorialPrompt(match, summoned, selected) {
  if (match.winner === 0) return 'Трон захвачен. Теперь можно попробовать обычный матч.';
  if (!summoned) return 'Выбери карту мечника внизу и призови его на отмеченную клетку.';
  const spearhead = match.units.find(unit => unit.id === 1);
  if (selected && selected.id !== spearhead.id && !selected.spent) {
    return 'У этого мечника свой шаг. Нажми на соседнюю клетку или вернись к мечнику у вражеской стены.';
  }
  if (spearhead.spent) {
    return match.units.some(unit => unit.owner === 0 && !unit.spent)
      ? 'Этот мечник уже действовал. Можешь сходить другим или передать ход.'
      : 'Оба мечника действовали. Передай ход. В обучении противник пропускает очередь.';
  }
  if (match.walls[1]) {
    return spearhead.y < 14
      ? 'Выбери мечника у красной стены и сделай шаг ближе.'
      : 'Нажми на участок стены с красным контуром. Мечник пробьёт её одним ударом.';
  }
  return distance(spearhead, thrones[1]) > 0
    ? 'Проведи мечника к золотому трону красных. Передавай ход после каждого шага.'
    : 'Оставь мечника на троне и заверши ход. Удержание ' + match.holds[0] + '/3.';
}
