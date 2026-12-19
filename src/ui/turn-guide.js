import { canUseUnits, hasSummon, lastRound, nextMana, roundNumber, siegeStartRound, unitAt } from '../game/match.js';
import { directionCost, directionNames, owns, technologies } from '../game/research.js';
import { thrones } from '../map/board.js';

function researchAvailable(match) {
  const player = match.turn;
  const mana = match.mana[player];
  const unlocked = key => owns(match, player, key);
  return (mana >= directionCost && Object.keys(directionNames).some(id => !unlocked(id))) ||
    Object.entries(technologies).some(([id, tech]) => tech.cost <= mana && unlocked(tech.branch) && !unlocked(id));
}

export function siegeNotice(match) {
  const round = roundNumber(match);
  if (round === lastRound) {
    return 'Финал · сначала удержание, затем урон стенам. Синие ' +
      (match.wallDamage?.[0] ?? 0) + ' · Красные ' + (match.wallDamage?.[1] ?? 0);
  }
  if (!match.walls.some(Boolean)) return '';
  if (round === siegeStartRound - 1) return 'Со следующего раунда стены теряют по 1 HP каждый раунд.';
  if (round >= siegeStartRound) return 'Долгая осада · −1 HP стенам за раунд';
  return '';
}

export function describeTurn(match, ready, skills, training) {
  const owner = match.turn;
  const summon = training ? !training.summoned : hasSummon(match);
  const orders = ready - skills;
  const remaining = orders ? 'Приказы · ' + orders : skills ? 'Только навыки' : '';
  const research = !training && match.winner === null && !match.pendingCounterattack && researchAvailable(match);
  const preparation = !canUseUnits(match);
  const option = summon ? 'Доступен призыв' : research ? 'Доступны технологии' : 'Передай ход';
  const status = training && summon ? 'Призови мечника'
    : preparation ? 'Подготовка · ' + (summon ? 'призыв' : research ? 'технологии' : 'готово')
    : orders ? remaining + (skills ? ' / Навыки · ' + skills : '')
    : skills ? 'Только навыки · ' + skills : option;
  const tip = remaining || (summon ? 'Можно призвать бойца' : research ? 'Можно открыть технологию' : 'Действий не осталось');
  const guide = { orders, summon, status, tip, remaining };
  if (training) return guide;

  const holder = unitAt(match, thrones[1 - owner]);
  if (holder?.owner === owner) {
    const progress = match.throneHolders?.[owner] === holder.id ? match.holds[owner] : 0;
    guide.holder = holder;
    guide.remaining = 'Захват → ' + (progress + 1) + '/3';
    guide.tip = progress === 2 ? 'Заверши ход для победы' : 'Заверши ход, чтобы засчитать ' + (progress + 1) + '/3';
    guide.objective = {
      title: progress === 2 ? 'До победы один ход' : 'Трон занят · ' + progress + '/3',
      hint: 'Оставь бойца на троне. ' + guide.tip + '.',
    };
  } else if (unitAt(match, thrones[owner])?.owner === 1 - owner) {
    guide.objective = { title: 'Твой трон занят', hint: 'Выбей врага с трона, чтобы сбросить захват.' };
  }
  if (skills && !orders) {
    guide.idle = { title: 'Остались навыки', hint: 'Выбери бойца со звездой или заверши ход.' };
  } else if (!ready && !summon) {
    guide.idle = research ? { title: 'Доступны технологии', hint: 'Открой древо или заверши ход.' }
      : { title: preparation ? 'Подготовка завершена' : 'Действий не осталось',
          hint: match.turnNumber >= lastRound * 2 - 1 ? 'Заверши последний ход.' :
            'Передай ход. Следующий запас маны — ' + nextMana(match, owner) + '.' };
  } else if (!ready) {
    guide.idle = { title: 'Призови бойца', hint: preparation
      ? 'Выбери карту внизу.' + (research ? ' Можно вложить ману в технологии.' : '') + ' Войска действуют со второго раунда.'
      : 'Выбери карту внизу или заверши ход.' };
  }
  return guide;
}
