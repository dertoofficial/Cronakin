export function setupDiscardPrompt(dialog) {
  const prompt = document.createElement('dialog');
  prompt.id = 'deck-discard';
  prompt.className = 'royal-sheet';
  prompt.setAttribute('aria-labelledby', 'deck-discard-title');
  prompt.setAttribute('aria-describedby', 'deck-discard-detail');

  const header = document.createElement('header');
  const emblem = document.createElement('i');
  emblem.className = 'deck-symbol';
  emblem.dataset.symbol = 'cards';
  emblem.setAttribute('aria-hidden', 'true');
  const title = document.createElement('h2');
  title.id = 'deck-discard-title';
  title.textContent = 'Выйти без сохранения?';
  header.append(emblem, title);
  const detail = document.createElement('p');
  detail.id = 'deck-discard-detail';
  detail.textContent = 'Все изменения в составе колод пропадут.';

  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  const resume = document.createElement('button');
  resume.type = 'button';
  resume.id = 'deck-discard-continue';
  resume.className = 'primary-button';
  resume.textContent = 'Продолжить';
  resume.autofocus = true;
  const discard = document.createElement('button');
  discard.type = 'button';
  discard.id = 'deck-discard-confirm';
  discard.className = 'quiet-button';
  discard.textContent = 'Выйти без сохранения';
  actions.append(resume, discard);
  prompt.append(header, detail, actions);

  // A sibling modal keeps editor shortcuts inert and restores focus on Escape.
  dialog.after(prompt);
  prompt.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    // Don't let one native close request dismiss both modal layers.
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) prompt.close();
  });
  resume.addEventListener('click', () => prompt.close());
  discard.addEventListener('click', () => {
    prompt.close();
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open && prompt.open) prompt.close();
  });

  return function askDiscard() {
    if (dialog.open && !prompt.open) prompt.showModal();
  };
}
