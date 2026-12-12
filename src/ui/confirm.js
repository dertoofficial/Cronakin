export function confirmChoice({ title, detail, accept, icon }) {
  const dialog = document.querySelector('#royal-confirm');
  if (dialog.open) return Promise.resolve(false);
  dialog.querySelector('#confirm-title').textContent = title;
  dialog.querySelector('#confirm-detail').textContent = detail;
  dialog.querySelector('#confirm-yes').textContent = accept;
  dialog.querySelector('#confirm-emblem').dataset.tool = icon;
  dialog.returnValue = '';
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
    dialog.showModal();
  });
}
