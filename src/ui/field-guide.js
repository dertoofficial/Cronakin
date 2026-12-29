import { directionNames, technologies } from '../game/research.js';
import { effects } from './research.js';
import { cardPreview, profiles } from '../data/profiles.js';
import { abilities } from '../game/abilities.js';
import { motionPreference } from './player-settings.js';
import { unitIcon } from './card-portrait.js';
import { createStatIcon, statKeyFor } from './stat-icons.js';

const dialog = document.querySelector('#deck-dialog');
const tabList = dialog.querySelector('.guide-tabs');
const tabs = [...tabList.querySelectorAll('[role=tab]')];
const guide = dialog.querySelector('#guide-panel');
const editor = dialog.querySelector('#deck-editor-panel');
const index = guide.querySelector('.guide-index');
const article = guide.querySelector('.guide-entry');
const art = guide.querySelector('.guide-portrait');
const stats = guide.querySelector('.guide-stats');
const notes = guide.querySelector('.guide-notes');
const title = guide.querySelector('#guide-name');
const rarity = guide.querySelector('#guide-rarity');
const atlas = ['courier', 'builder', 'construction', 'wall', 'ore', 'bank'];
const categoryNames = { 'Карта': 'Карты колоды', 'Сотрудник': 'Сотрудники', 'Объект': 'Объекты' };
const indexButtons = new Map();
const traitLabels = { 'Люди': 'Раса', 'Наземные': 'Тип', 'Стоящие': 'Подтип', 'Смертные': 'Подкласс' };
const number = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
let entryAnimation;
let inspectOrigin;

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

const attackHeading = element('h4', 'Обычная атака');
const back = element('button', 'К колоде');
back.type = 'button';
back.className = 'guide-back';
back.hidden = true;
const choose = element('button', 'Взять в колоду');
choose.type = 'button';
choose.className = 'guide-choose';
choose.hidden = true;
const actions = element('div');
actions.className = 'guide-actions';
actions.append(choose, back);
guide.querySelector('.guide-entry-head').append(actions);
const attackDescription = element('p');
attackDescription.className = 'guide-attack';
const skillHeading = element('h4', 'Способности');
const skillList = element('ul');
skillList.className = 'guide-abilities';
const notesHeading = element('h4', 'Особенности');
notes.before(attackHeading, attackDescription, skillHeading, skillList, notesHeading);
const details = element('details');
const extraStats = element('dl');
details.className = 'guide-details';
extraStats.className = 'guide-stats';
details.append(element('summary', 'Все характеристики'), extraStats);
notes.after(details);
const mainStats = new Set(['Призыв', 'Здоровье', 'Урон', 'Дистанция', 'Доход', 'Срок службы']);
const estateIcons = { 'Площадь': 'build', 'Выход гарнизона': 'range', 'Лимит': 'capacity', 'Деревянный щит':'durability' };

function statRow([label, value, base]) {
  const row = element('div');
  const heading = element('dt');
  heading.append(createStatIcon(estateIcons[label] ?? statKeyFor(label, value)), element('span', label));
  const measurement = element('dd', value);
  if (base) {
    measurement.className = 'upgraded-stat';
    measurement.title = 'Без улучшений · ' + base;
  }
  row.append(heading, measurement);
  return row;
}

function abilityEntry(id, values) {
  const { name, hint, range } = abilities[id];
  const cooldown = values.cooldowns[id];
  const item = element('li');
  const icon = element('i');
  icon.className = 'ui-icon';
  icon.dataset.icon = id === 'self' ? 'heal' : id;
  icon.setAttribute('aria-hidden', 'true');
  const timer = element('small', cooldown ? cooldown + (cooldown === 1 ? ' ход' : ' хода') : 'Каждый ход');
  if (cooldown < abilities[id].cooldown) timer.className = 'upgraded-stat';
  timer.prepend(createStatIcon('time'));
  timer.setAttribute('aria-label', 'Перезарядка в ходах: ' + cooldown);
  timer.title = timer.getAttribute('aria-label');
  const description = id === 'splash'
    ? 'Дальность до ' + range + ' клеток. В центре ' + number.format(values.splash[0]) + ' HP урона, на соседних клетках ' +
      number.format(values.splash[1]) + ' HP. Бросок расходует действие. Целая стена даёт укрытие. Доступен со следующего хода после призыва, одному алхимику за ход.'
    : hint;
  item.append(icon, element('strong', name), timer, element('p', description));
  return item;
}

function portrait(kind) {
  if (kind === 'barracks') {
    const building = element('span');
    building.className = 'guide-barracks';
    building.setAttribute('aria-hidden', 'true');
    return building;
  }
  const column = atlas.indexOf(kind);
  if (column < 0) return unitIcon(kind);
  const icon = element('span');
  icon.className = 'guide-emblem';
  icon.style.backgroundPositionX = column * 20 + '%';
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function reserveCard() {
  const kind = article.dataset.entry;
  return editor.querySelector('.collection-card[data-kind="' + kind + '"][data-included="false"]:enabled');
}

function updateActions() {
  const reserve = reserveCard();
  back.hidden = !inspectOrigin;
  choose.hidden = !reserve;
  actions.hidden = back.hidden && choose.hidden;
}

// In a live game show only the learned effects that apply to this entry.
const learned = element('div');
learned.className = 'guide-learned';
details.after(learned);
const military = ['defense','shield2','shield3','attack','onslaught','unstoppable','counterattack','revenge'];
const forKind = {
  miner: ['economy','mineExpansion','teamSpirit'], bank: ['manaReserve','manaBank'], courier:['manaBank'],
  construction:['mineExpansion'], wall:['borderArchers'], bow:[...military,'borderArchers','hiddenSupport'],
  potion:['magic','alchemy','freshPrey','magicReserve','recovery',...military], sword:military, spear:military,
  guard:military, barracks:['hiddenSupport'],
};
function showDiscoveries(kind, research) {
  const unlocked = (forKind[kind] ?? []).filter(id => research.includes(id));
  learned.hidden = unlocked.length === 0;
  learned.replaceChildren();
  if (!unlocked.length) return;
  learned.append(element('h4','Открыто в этом матче'));
  for (const id of unlocked) {
    const row = element('details'), summary = element('summary', directionNames[id] ?? technologies[id].name);
    const icon = element('i');
    icon.className = 'research-art';
    icon.dataset.art = id;
    summary.prepend(icon);
    row.append(summary, element('p', effects[id]));
    learned.append(row);
  }
}
function showEntry(kind, animate = true) {
  const profile = profiles[kind];
  if (!profile || (article.dataset.entry === kind && article.dataset.research === dialog.dataset.research)) return;
  const research = dialog.dataset.research.split(' ');
  article.dataset.entry = kind;
  article.dataset.research = dialog.dataset.research;
  article.dataset.rarity = profile.rarity ?? '';
  article.scrollTop = 0;
  for (const [id, button] of indexButtons) button.setAttribute('aria-pressed', String(kind === id));
  art.replaceChildren(portrait(kind));
  guide.querySelector('#guide-category').textContent = profile.group
    ? profile.category + ' · ' + profile.group : profile.category;
  title.textContent = profile.name;
  rarity.hidden = !profile.rarity;
  rarity.textContent = profile.rarity ?? '';
  guide.querySelector('#guide-planned').hidden = !profile.planned;
  const primary = [];
  const secondary = [];
  const values = profile.skills && cardPreview(kind, research);
  for (const stat of profile.stats) {
    const important = profile.category !== 'Карта' || mainStats.has(stat[0]);
    const [label, base] = stat;
    if (label === 'Доход' && values?.income > 1) primary.push([label, values.income + ' маны за ход', base]);
    else if (label === 'Урон' && kind !== 'guard' && !values?.rangedDamage && values?.damage > 0 && number.format(values.damage) + ' HP' !== base) {
      primary.push([label, number.format(values.damage) + ' HP', base]);
    } else (important ? primary : secondary).push(stat);
  }
  if (profile.group) secondary.push(['Класс', profile.group]);
  secondary.push(...profile.traits.map(trait => [traitLabels[trait], trait]));
  stats.replaceChildren(...primary.map(statRow));
  extraStats.replaceChildren(...secondary.map(statRow));
  details.open = false;
  details.hidden = !secondary.length;
  attackHeading.hidden = attackDescription.hidden = !profile.attack;
  attackDescription.textContent = profile.attack ?? '';
  skillList.replaceChildren(...(profile.skills ?? []).map(id => abilityEntry(id, values)));
  skillHeading.hidden = skillList.hidden = !profile.skills?.length;
  notes.replaceChildren(...profile.notes.map(note => element('li', note)));
  showDiscoveries(kind, research);
  notesHeading.hidden = notes.hidden = !profile.notes.length;
  updateActions();
  entryAnimation?.cancel();
  if (animate && !motionPreference.matches) {
    entryAnimation = art.animate([{ opacity: .5, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
      { duration: 210, easing: 'ease-out' });
  }
}

for (const [category, name] of Object.entries(categoryNames)) {
  const group = element('div');
  const groupLabel = element('h3', name);
  groupLabel.className = 'guide-section-title';
  group.append(groupLabel);
  for (const [kind, profile] of Object.entries(profiles)) {
    if (profile.category !== category) continue;
    const button = element('button');
    button.type = 'button';
    button.className = 'guide-index-button';
    button.dataset.kind = kind;
    if (profile.rarity) button.dataset.rarity = profile.rarity;
    const stamp = element('span');
    stamp.className = 'guide-stamp';
    stamp.append(portrait(kind));
    button.append(stamp, element('span', profile.name));
    button.addEventListener('click', () => {
      showEntry(kind);
      button.scrollIntoView({ block:'nearest', inline:'nearest' });
    });
    group.append(button);
    indexButtons.set(kind, button);
  }
  index.append(group);
}

function selectTab(tab) {
  const reading = tab.id === 'guide-tab';
  editor.hidden = reading;
  guide.hidden = !reading;
  if (!reading) inspectOrigin = null;
  dialog.querySelector('#deck-menu-title').textContent = reading ? 'Справочник' : 'Колоды';
  dialog.querySelector('#deck-side').hidden = reading;
  for (const item of tabs) {
    item.setAttribute('aria-selected', String(item === tab));
    item.tabIndex = item === tab ? 0 : -1;
  }
  if (reading) {
    showEntry(article.dataset.entry || 'sword', false);
    updateActions();
  }
  if (!motionPreference.matches && dialog.open) {
    (reading ? guide : editor).animate([{ opacity:.6, translate: (reading ? '12px' : '-12px')+' 0' }, { opacity:1, translate:'0 0' }],
      { duration:180, easing:'ease-out' });
  }
}

choose.addEventListener('click', () => {
  const card = reserveCard();
  if (!card) return;
  selectTab(tabs[0]);
  if (card.getAttribute('aria-pressed') !== 'true') card.click();
  const target = editor.querySelector('.deck-slot[data-kind="' + card.dataset.kind + '"]') ?? editor.querySelector('.deck-slot');
  target.focus();
});
editor.addEventListener('click', event => {
  const link = event.target.closest('.deck-inspect');
  if (!link) return;
  event.preventDefault();
  inspectOrigin = link;
  showEntry(link.dataset.inspect);
  selectTab(tabs[1]);
  article.scrollTop = 0;
  indexButtons.get(link.dataset.inspect).scrollIntoView({ block: 'nearest', inline: 'nearest' });
  back.focus({ preventScroll: true });
});
back.addEventListener('click', () => {
  const origin = inspectOrigin;
  selectTab(tabs[0]);
  origin?.focus();
});
for (const tab of tabs) tab.addEventListener('click', () => selectTab(tab));
tabList.addEventListener('keydown', event => {
  const current = tabs.indexOf(event.target);
  if (current < 0) return;
  let next;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = tabs.length - 1;
  else if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
  else if (event.key === 'ArrowLeft') next = (current + tabs.length - 1) % tabs.length;
  else return;
  event.preventDefault();
  selectTab(tabs[next]);
  tabs[next].focus();
});
dialog.addEventListener('close', () => selectTab(tabs[0]));
