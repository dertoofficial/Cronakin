import { confirmChoice } from './confirm.js';
import { setupPlayerSettings } from './player-settings.js';

export function setupPause({ staticDemo, goHome, resetCamera, getSurrenderSide, surrender }) {
  const pause = document.querySelector('#pause-dialog');
  const settings = document.querySelector('#settings-dialog');
  const scale = document.querySelector('#scale-dialog');
  const pauseButton = document.querySelector('#game-home');
  const choices = scale.querySelectorAll('[name="interface-size"]');
  const summary = pause.querySelector('#pause-scale-value');
  const preference = 'kingdom.interfaceSize';

  function select(value) {
    document.documentElement.style.setProperty('--ui-scale', Number(value) / 100);
    summary.textContent = value + '%';
    for (const choice of choices) choice.checked = choice.value === value;
  }
  if (!staticDemo) {
    let saved;
    try { saved = localStorage.getItem(preference); } catch { /* Use the default size. */ }
    select([...choices].some(choice => choice.value === saved) ? saved : '100');
    for (const choice of choices) choice.addEventListener('change', () => {
      select(choice.value);
      try { localStorage.setItem(preference, choice.value); } catch { /* Keep the current size. */ }
    });
    setupPlayerSettings();
  }

  const giveUp = pause.querySelector('#pause-surrender');
  const open = () => {
    if (document.querySelector('dialog[open]')) return;
    giveUp.disabled = getSurrenderSide() === null;
    pause.showModal();
  };
  giveUp.addEventListener('click', async () => {
    const owner = getSurrenderSide();
    if (owner === null) return;
    if (!await confirmChoice({ title: 'Спустить знамя?', icon: 'flag', accept: 'Сдаться',
      detail: (owner === 0 ? 'Синие сдадут' : 'Красные сдадут') + ' королевство. Соперник победит в этом матче.' })) return;
    if (owner !== getSurrenderSide()) return;
    pause.close();
    await surrender();
  });
  pauseButton.addEventListener('click', open);
  if (!staticDemo) {
    for (const button of document.querySelectorAll('[data-open-scale]')) {
      button.addEventListener('click', () => scale.showModal());
    }
    for (const button of document.querySelectorAll('[data-open-settings]')) {
      button.addEventListener('click', () => settings.showModal());
    }
  }
  document.querySelector('#resume-match').addEventListener('click', () => pause.close());
  document.querySelector('#pause-camera').addEventListener('click', () => {
    resetCamera();
    pause.close();
  });
  document.querySelector('#pause-home').addEventListener('click', () => {
    pause.close();
    goHome();
  });
  return open;
}
