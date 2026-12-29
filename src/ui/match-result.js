import { cellKey, thrones } from '../map/board.js';
import { units } from '../data/units.js';
import { roundNumber } from '../game/match.js';
import { playSound } from './sound.js';

const sides = ['Синие', 'Красные'];

function describeResult(match) {
  const side = match.winner;
  if (match.resultReason === 'surrender') return sides[1 - side] + ' сложили оружие.';
  if (match.resultReason === 'timeout') return sides[1 - side] + ' трижды подряд пропустили ход по таймеру.';
  if (match.resultReason === 'round-limit') {
    if (side === 'draw') return 'Обе стороны набрали поровну очков за контроль поля.';
    return sides[side] + ' набрали больше очков за контроль поля.';
  }
  const throne = thrones[1 - side];
  const holder = match.units.find(unit => unit.x === throne.x && unit.y === throne.y && unit.owner === side);
  return (holder ? units[holder.kind].name : 'Боец') + ' удержал вражеский трон три своих хода подряд.';
}

function resultNumbers(match) {
  const row = (name, values) => {
    const group = document.createElement('div'), key = document.createElement('dt');
    key.textContent = name;
    group.append(key);
    for (const [side, value] of values.entries()) {
      const data = document.createElement('dd');
      if (values !== sides) {
        const team = document.createElement('span');
        team.className = 'screen-reader';
        team.textContent = sides[side] + ' ';
        data.append(team);
      }
      data.append(String(value));
      group.append(data);
    }
    return group;
  };
  return [
    row('Раунд ' + roundNumber(match), sides),
    row('Контроль поля', match.territory ?? [0, 0]),
    row('Урон чужой стене', match.wallDamage ?? [0, 0]),
    ...(match.breachedAt ? [row('Своя стена пала в раунде', match.breachedAt.map(round => round ?? '—'))] : []),
    row('Удержание трона', match.holds.map(count => count + '/3')),
    row('Бойцов на поле', [0, 1].map(i => match.units.filter(u => u.owner === i && !units[u.kind].passive).length)),
    row('Открытий в древе', [0, 1].map(i => match.research?.[i]?.length ?? 0)),
  ];
}

// The match owns the outcome. Repeated room snapshots only refresh this ceremony once.
export function setupMatchResult({ positionOnMap, focusThrone, goHome, replay }) {
  const screen = document.querySelector('#game-screen');
  const battlefield = screen.querySelector('.layout');
  const panel = document.querySelector('#match-result');
  const title = panel.querySelector('#result-title');
  const description = panel.querySelector('#result-description');
  const replayButton = panel.querySelector('#result-replay');
  const standard = document.createElement('span');
  standard.className = 'throne-standard';
  standard.setAttribute('aria-hidden', 'true');
  standard.hidden = true;
  document.querySelector('#map-objects').append(standard);
  replayButton.addEventListener('click', replay);
  panel.querySelector('#result-home').addEventListener('click', goHome);
  let active = null;
  let cameraFrame = 0;

  function frameThrone(arrival = false) {
    cancelAnimationFrame(cameraFrame);
    cameraFrame = requestAnimationFrame(() => { if (active?.cell) focusThrone(active.cell, arrival); });
  }
  window.addEventListener('resize', () => { if (active) frameThrone(); });

  return function renderResult(match, training, room) {
    if (screen.hidden || match.winner == null) {
      if (active) {
        active.holder?.removeAttribute('data-champion');
        active = null;
        battlefield.inert = false;
        panel.hidden = standard.hidden = true;
        delete screen.dataset.victor;
        screen.removeAttribute('data-throne');
      }
      return;
    }
    const side = match.winner;
    const cell = side !== 'draw' && (!match.resultReason || match.resultReason === 'throne') ? thrones[1 - side] : null;
    if (active?.side === side && active.room === room?.code && active.reason === match.resultReason && active.training === Boolean(training)) return;
    active?.holder?.removeAttribute('data-champion');
    const holder = cell && battlefield.querySelector(`.piece[data-cell="${cellKey(cell)}"]`);
    holder?.setAttribute('data-champion', '');
    active = { side, cell, holder, room: room?.code, reason: match.resultReason, training: Boolean(training) };
    title.textContent = training && cell ? 'Обучение пройдено' : side === 'draw' ? 'Ничья' : sides[side] + ' победили!';
    description.textContent = describeResult(match);
    panel.querySelector('details').open = false;
    panel.querySelector('#result-numbers').replaceChildren(...resultNumbers(match));
    replayButton.hidden = Boolean(room || training);
    for (const popup of document.querySelectorAll('dialog[open]')) popup.close();
    battlefield.inert = true;
    screen.dataset.victor = side;
    screen.toggleAttribute('data-throne', Boolean(cell));
    if (cell) positionOnMap(standard, cell);
    standard.hidden = !cell;
    panel.hidden = false;
    panel.scrollTop = 0;
    playSound('victory');
    if (!document.querySelector('dialog[open]')) title.focus({ preventScroll: true });
    if (cell) frameThrone(true);
  };
}
