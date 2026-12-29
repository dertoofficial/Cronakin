import { earnedHonours, honours } from '../game/honours.js';

const key = 'cronakin.honours.v1';

export function setupHonours() {
  const trigger = document.querySelector('#honours-open');
  const dialog = document.querySelector('#honours');
  const list = dialog.querySelector('ul');
  const alert = document.querySelector('#honour-toast');
  const earned = new Set();
  let temporary = false;
  function read() {
    try {
      const ids = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(ids)) for (const [id] of honours) if (ids.includes(id)) earned.add(id);
    } catch { temporary = true; }
  }
  function badge(index) {
    const icon = document.createElement('i');
    icon.className = 'medal';
    icon.setAttribute('aria-hidden', 'true');
    icon.style.backgroundPositionX = (index * 100 / (honours.length - 1)) + '%';
    return icon;
  }
  function refresh() {
    trigger.querySelector('span').textContent = earned.size + ' / ' + honours.length;
    dialog.querySelector('output').textContent = trigger.querySelector('span').textContent;
    dialog.querySelector('progress').value = earned.size;
    dialog.querySelector('footer').textContent = temporary
      ? 'Хранилище недоступно. Прогресс сохранится до закрытия игры.'
      : 'На одном экране награды общие. В сетевом матче учитываются только твои действия.';
  }
  read();
  dialog.querySelector('progress').max = honours.length;
  refresh();
  trigger.addEventListener('click', () => {
    read();
    refresh();
    list.replaceChildren();
    honours.forEach(([id, title, hint], index) => {
      const item = document.createElement('li');
      item.dataset.earned = earned.has(id);
      const label = document.createElement('strong');
      label.textContent = title;
      const detail = document.createElement('span');
      detail.textContent = hint;
      const status = document.createElement('small');
      status.textContent = earned.has(id) ? 'Получено' : 'Ещё не получено';
      item.append(badge(index), label, detail, status);
      list.append(item);
    });
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  return (before, state, player, training) => {
    if (earned.size === honours.length || before === state) return;
    const ids = earnedHonours(before, state, player, training);
    if (!ids.length) return;
    read();
    const unlocked = ids.filter(id => !earned.has(id));
    if (!unlocked.length) return;
    for (const id of unlocked) earned.add(id);
    try { localStorage.setItem(key, JSON.stringify([...earned])); } catch { temporary = true; }
    refresh();
    for (const id of unlocked) {
      const index = honours.findIndex(([code]) => code === id);
      const row = document.createElement('div');
      const label = document.createElement('strong');
      label.textContent = honours[index][1];
      row.append(badge(index), 'Достижение получено', label);
      alert.append(row);
      setTimeout(() => row.remove(), 3600);
    }
  };
}
