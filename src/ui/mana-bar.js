import { minerCount, nextMana, nextOwnerTurn, turnIncome } from '../game/match.js';
import { manaCapacity } from '../game/research.js';
import { minesPerKingdom } from '../map/board.js';
import { createStatIcon } from './stat-icons.js';

export function setupManaBar(bar) {
  const manaValue = bar.querySelector('#mana-value');
  const manaLimit = bar.querySelector('#mana-limit');
  bar.querySelector('.reserve-seal').append(createStatIcon('mana'));
  const manaTrack = bar.querySelector('#mana-track');
  const income = bar.querySelector('#income');
  const minerTotal = bar.querySelector('#miner-total');
  const gainLabel = document.querySelector('#hand-gain');
  return function renderMana(match, owner) {
    const value = match.mana[owner];
    const capacity = manaCapacity(match, owner);
    const turn = nextOwnerTurn(match, owner);
    const predicted = nextMana(match, owner, turn);
    const gain = predicted - value;
    if (manaTrack.childElementCount !== capacity) {
      manaTrack.replaceChildren(...Array.from({ length: capacity }, () => document.createElement('i')));
    }
    if (manaValue.textContent !== String(value)) manaValue.textContent = value;
    if (manaLimit.textContent !== 'Макс. ' + capacity) manaLimit.textContent = 'Макс. ' + capacity;
    Array.from(manaTrack.children).forEach((segment, index) => {
      segment.dataset.level = index < value ? 'current' : index < predicted ? 'next' : 'empty';
    });
    const miners = minerCount(match, owner);
    const nextCapacity = manaCapacity(match, owner, turn);
    const source = turn <= 2 ? 'Стартовый запас' : 'Базовый доход +1' +
      (miners ? ' · от шахтёров +' + (turnIncome(match, owner) - 1) : '');
    income.textContent = 'След. ход ' + predicted + ' (+' + gain + ')';
    income.title = source + (predicted >= nextCapacity ? ' · запас достигнет предела' : '');
    gainLabel.textContent = '+' + gain;
    gainLabel.parentElement.title = income.title;
    minerTotal.textContent = 'Шахтёры ' + miners + '/' + minesPerKingdom;
  };
}
