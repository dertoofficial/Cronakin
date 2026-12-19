// A large touch alternative only for a forced step. Route it through the
// current cell so that it uses the same rules as tapping the map.
export function setupTutorialLayout(screen) {
  const board = screen.querySelector('#board');
  const step = document.createElement('button');
  step.type = 'button';
  step.className = 'tutorial-step primary-button';
  step.textContent = 'Сделать шаг';
  step.hidden = true;
  screen.querySelector('.turn-controls').before(step);
  step.addEventListener('click', () => {
    if (!step.hidden) board.querySelector('.target-move')?.click();
  });
  const route = screen.querySelectorAll('.lesson-route li');
  const capture = route[2].querySelector('span');
  return (training, match, targets) => {
    step.hidden = !training || match.winner !== null || targets.size !== 1 || targets.values().next().value.marker !== 'move';
    if (!training) return;
    const stage = !training.summoned ? 0 : match.walls[1] ? 1 : 2;
    route.forEach((item, i) => {
      item.setAttribute('aria-current', i === stage ? 'step' : 'false');
      item.classList.toggle('done', i < stage);
    });
    capture.textContent = stage === 2 ? 'Трон ' + match.holds[0] + '/3' : 'Трон';
  };
}
