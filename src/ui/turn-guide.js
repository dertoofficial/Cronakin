import { blockadeRound, blockadeTarget, siegeDamage, erosionRound, exhaustionRound, fatigueRound, musterLimitRound, recruitmentCost, reinforcementRound } from '../game/siege.js';
import { assaultRound, wallMomentum, canUseUnits, deckFor, hasSummon, lastRound, nextMana, roundNumber, siegeStartRound, unitAt } from '../game/match.js';
import { bankSites, barracksSites, courierPosition, estate, exitSites, expansionClear, expansionCost, houses, transferLimits } from '../game/infrastructure.js';
import { units } from '../data/units.js';
import { directionCost, directionNames, owns, technologies } from '../game/research.js';
import { thrones } from '../map/board.js';

function researchAvailable(match) {
  const player = match.turn;
  const mana = match.mana[player];
  const unlocked = key => owns(match, player, key);
  return (mana >= directionCost && Object.keys(directionNames).some(id => !unlocked(id))) ||
    Object.entries(technologies).some(([id, tech]) => tech.cost <= mana && unlocked(tech.parent ?? tech.branch) && !unlocked(id));
}

// This is an optional hint, never a reason to prompt on End Turn.
function estateHint(match) {
  const owner = match.turn;
  const funds = match.mana[owner];
  const side = estate(match, owner);
  if (owns(match, owner, 'hiddenSupport')) {
    const list = houses(match, owner);
    if (list.some(h => h.reserve?.length && exitSites(match, owner, h).length)) return 'Можно вывести гарнизон';
    if (list.some(h => h.reserve?.length < 2) &&
        deckFor(match, owner).cards.some(kind => !units[kind].passive && recruitmentCost(match, kind) <= funds)) {
      return 'Можно пополнить гарнизон';
    }
    if (barracksSites(match, owner).length) return 'Можно разместить казарму';
  }
  if (owns(match, owner, 'manaBank')) {
    const { bank, courier } = side;
    if (!bank && funds >= 6 && bankSites(match, owner, true).length) return 'Можно построить Манобанк';
    if (bank && !courier && funds >= 5 && courierPosition(match, owner, bank)) return 'Можно нанять маноносителя';
    const { withdraw, deposit } = transferLimits(match, owner);
    if (withdraw) return 'Можно забрать ману из банка';
    if (deposit) return 'Можно положить ману в банк';
  }
  if (owns(match, owner, 'mineExpansion') && !side.expanded && !side.site &&
      funds >= expansionCost(match, owner) && expansionClear(match, owner)) return 'Можно расширить шахту';
  return '';
}


export function siegeNotice(match) {
  const round = roundNumber(match);
  const score = round < siegeStartRound ? '' :
    ' · Синие ' + (match.territory?.[0] ?? 0) + ' · Красные ' + (match.territory?.[1] ?? 0);
  if (round > lastRound) return 'Захват в дополнительное время' + score;
  if (round === lastRound) return 'Финал осады' + score;
  if (match.blockade != null) return 'Блокада ' + (match.blockade ? 'красных' : 'синих') + ' · удар на ' + siegeDamage(match, match.blockade) + ' HP · шахта до 1 маны' + score;
  if (blockadeTarget(match, 1 - match.turn) === match.turn) {
    const duration = match.siegeTurns?.[match.turn] ?? 0;
    if (duration >= 2) return 'Осада · следующий удар до ' + (duration >= 4 ? 3 : 2) + ' HP. Прорвись за середину' + score;
    return 'Угроза блокады · перейди середину или вытесни врага' + score;
  }
  if (round >= exhaustionRound) return 'Осада · 2 бойца за ход, лечение −50%' + score;
  if (round >= musterLimitRound) return 'Осада · 2 бойца за ход, лечение −25%' + score;
  if (round >= fatigueRound) return 'Осада · лечение −25%' + score;
  if (round >= assaultRound && match.walls[1 - match.turn] && wallMomentum(match)) return 'Штурм · +1 к первому удару по стене';
  if (round >= blockadeRound) return 'Долгая осада · держи двух бойцов на чужой половине';
  if (round >= erosionRound) return 'Долгая осада · −1 HP стенам за раунд';
  if (round === erosionRound - 1) return 'Повторный призыв дороже. Со следующего раунда стены теряют по 1 HP.';
  if (round === reinforcementRound - 1) return 'Со следующего раунда повторный призыв дорожает на 1 ману.';
  return '';
}

export function describeTurn(match, ready, skills, training) {
  const owner = match.turn;
  const summon = training ? !training.summoned : hasSummon(match);
  const orders = ready - skills;
  const remaining = orders ? 'Приказы · ' + orders : skills ? 'Только навыки' : '';
  const active = !training && match.winner === null && !match.pendingCounterattack;
  const research = active && researchAvailable(match);
  const holdings = active && !ready && !summon && !research && estateHint(match);
  const preparation = !canUseUnits(match);
  const option = summon ? 'Доступен призыв' : research ? 'Доступны технологии' : holdings ? 'Доступны владения' : 'Передай ход';
  const status = training && summon ? 'Призови мечника'
    : preparation ? 'Подготовка · ' + (summon ? 'призыв' : research ? 'технологии' : holdings ? 'владения' : 'готово')
    : orders ? remaining + (skills ? ' / Навыки · ' + skills : '')
    : skills ? 'Только навыки · ' + skills : option;
  const tip = remaining || (summon ? 'Можно призвать бойца' : research ? 'Можно открыть технологию' : holdings || 'Действий не осталось');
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
      : holdings ? { title: holdings, hint: 'Открой «Владения» или заверши ход.' }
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
