// A forced move or a strike on the shared wall can use the same touch shortcut.
export function setupTutorialLayout(screen) {
  const board = screen.querySelector('#board');
  const step = document.createElement('button');
  step.type = 'button';
  step.className = 'tutorial-step primary-button';
  let target;
  step.hidden = true;
  screen.querySelector('.turn-controls').before(step);
  step.addEventListener('click', () => {
    if (!step.hidden) board.querySelector(target)?.click();
  });
  const route = screen.querySelectorAll('.lesson-route li');
  const capture = route[2].querySelector('span');
  return (training, match, targets) => {
    step.hidden = true;
    if (!training) return;
    const actions = [...targets.values()];
    const strike = actions.length && actions.every(action => action.marker === 'attack' && action.wall === 1);
    const move = actions.length === 1 && actions[0].marker === 'move';
    if (match.winner === null && (move || strike)) {
      target = strike ? '.target-attack' : '.target-move';
      step.textContent = strike ? 'Пробить стену' : 'Сделать шаг';
      step.hidden = false;
    }
    const stage = !training.summoned ? 0 : match.walls[1] ? 1 : 2;
    route.forEach((item, i) => {
      item.setAttribute('aria-current', i === stage ? 'step' : 'false');
      item.classList.toggle('done', i < stage);
    });
    capture.textContent = stage === 2 ? 'Трон ' + match.holds[0] + '/3' : 'Трон';
  };
}
