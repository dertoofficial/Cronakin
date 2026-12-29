import { minerCount, nextMana, nextOwnerTurn, incomeSources } from '../game/match.js';
import { manaCapacity } from '../game/research.js';
import { capacity as mineCapacity, returnAmount } from '../game/infrastructure.js';
import { createStatIcon } from './stat-icons.js';
import { motionPreference } from './player-settings.js';

export function setupManaBar(bar) {
  const manaValue = bar.querySelector('#mana-value');
  const manaLimit = bar.querySelector('#mana-limit');
  bar.querySelector('.reserve-seal').append(createStatIcon('mana'));
  const manaTrack = bar.querySelector('#mana-track');
  const income = bar.querySelector('#income');
  const minerTotal = bar.querySelector('#miner-total');
  const gainLabel = document.querySelector('#hand-gain');
  let previousOwner, pulse;
  return function renderMana(match, owner, cost = 0) {
    const value = match.mana[owner];
    const capacity = manaCapacity(match, owner);
    const affordable = cost <= value;
    const turn = nextOwnerTurn(match, owner);
    const predicted = nextMana(match, owner, turn);
    const gain = predicted - value;
    if (manaTrack.childElementCount !== capacity) {
      manaTrack.replaceChildren(...Array.from({ length: capacity }, () => document.createElement('i')));
    }
    if (manaValue.textContent !== String(value)) {
      pulse?.cancel();
      const delta = value - Number(manaValue.textContent);
      manaValue.textContent = value;
      if (previousOwner === owner && !motionPreference.matches && manaValue.getClientRects().length) {
        pulse = manaValue.animate([
          { translate: '0 0', scale: 1 },
          { translate: delta > 0 ? '0 -3px' : '0 2px', scale: delta > 0 ? 1.14 : .9, offset: .32 },
          { translate: '0 0', scale: 1 },
        ], { duration: 235, easing: 'ease-out' });
      }
    }
    previousOwner = owner;
    if (manaLimit.textContent !== 'Макс. ' + capacity) manaLimit.textContent = 'Макс. ' + capacity;
    Array.from(manaTrack.children).forEach((segment, index) => {
      segment.dataset.level = index < value - (affordable ? cost : 0) ? 'current'
        : index < value ? 'cost' : index < predicted ? 'next' : 'empty';
    });
    const miners = minerCount(match, owner);
    const nextCapacity = manaCapacity(match, owner, turn);
    const { mining, front, relief, blockaded, initiative } = incomeSources(match, owner, turn);
    const source = turn <= 2 ? 'Стартовый запас' : 'Базовый доход +1' +
      (miners ? ' · от шахтёров +' + mining : '') +
      (blockaded ? ' · блокада' : '') +
      (initiative ? ' · второму игроку +1' : '') +
      (front ? ' · за чужую половину +' + front : '') +
      (relief ? (relief === 4 ? ' · обоз +' : ' · без шахтёров +') + relief : '') +
      (returnAmount(match, owner, turn) ? ' · доставка из банка +' + returnAmount(match, owner, turn) : '');
    income.textContent = !affordable ? 'Не хватает ' + (cost - value)
      : cost ? 'После призыва ' + (value - cost) : 'След. ход ' + predicted + ' (+' + gain + ')';
    income.title = source + (predicted >= nextCapacity ? ' · запас достигнет предела' : '');
    gainLabel.textContent = '+' + gain;
    gainLabel.parentElement.title = income.title;
    minerTotal.textContent = 'Шахтёры ' + miners + '/' + mineCapacity(match, owner);
  };
}
