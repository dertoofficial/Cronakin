const portraitColumns = ['sword', 'bow', 'potion', 'miner', 'spear'];

export function unitIcon(kind) {
  const node = document.createElement('span');
  node.className = 'muster-portrait';
  if (kind === 'guard') node.classList.add('guard-portrait');
  node.setAttribute('aria-hidden', 'true');
  if (kind !== 'guard') node.style.backgroundPositionX = (portraitColumns.indexOf(kind) * 100 / (portraitColumns.length - 1)) + '%';
  return node;
}

export function createCardPortrait(kind) {
  const node = document.createElement('span');
  node.className = 'medallion';
  node.setAttribute('aria-hidden', 'true');
  if (!kind) node.classList.add('vacant-portrait');
  else {
    node.classList.add('card-portrait');
    node.append(unitIcon(kind));
  }
  return node;
}
