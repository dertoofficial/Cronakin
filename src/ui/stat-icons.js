const symbols = [
  'health', 'damage', 'range', 'durability', 'mana', 'income',
  'time', 'class', 'subclass', 'cargo', 'build', 'capacity',
];

const insignia = ['blue', 'red', 'race', 'ground', 'standing', 'mortal', 'troops', 'magic', 'harvest', 'staff'];
const groupSymbols = { 'Воины': 'troops', 'Магия': 'magic', 'Добытчики': 'harvest', 'Сотрудники': 'staff' };
const guideSymbols = {
  'Призыв': 'mana', 'Здоровье': 'health', 'Класс боя': 'class', 'Подкласс боя': 'subclass',
  'Урон': 'damage', 'Дистанция': 'range', 'Перемещение': 'range', 'Урон при добыче': 'damage', 'Доход': 'income',
  'Срок службы': 'time', 'Груз': 'cargo', 'Повторный призыв': 'mana', 'Для срыва работ': 'damage',
  'Строительство': 'build', 'Вместимость': 'capacity',
  'Раса': 'race', 'Тип': 'ground', 'Подтип': 'standing', 'Подкласс': 'mortal', 'Срыв одним ударом': 'damage',
};

export function statKeyFor(label, value) {
  if (label === 'Класс') return groupSymbols[value];
  return label.startsWith('Прочность') ? 'durability' : guideSymbols[label];
}

export function createStatIcon(key) {
  const icon = document.createElement('i');
  icon.className = 'stat-icon';
  icon.setAttribute('aria-hidden', 'true');
  const emblem = insignia.indexOf(key);
  if (emblem !== -1) {
    icon.classList.add('insignia');
    icon.style.backgroundPositionX = (emblem * 100 / (insignia.length - 1)) + '%';
    return icon;
  }
  const index = symbols.indexOf(key);
  if (index < 0) icon.hidden = true;
  else {
    icon.style.setProperty('--stat-x', (index % 4 * 100 / 3) + '%');
    icon.style.setProperty('--stat-y', (Math.floor(index / 4) * 50) + '%');
  }
  return icon;
}
