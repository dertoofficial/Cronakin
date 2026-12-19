import { profiles } from '../data/profiles.js';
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
let entryAnimation;

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

const attackHeading = element('h4', 'Обычная атака');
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
details.append(element('summary', 'Подробности'), extraStats);
notes.after(details);
const mainStats = new Set(['Призыв', 'Здоровье', 'Урон', 'Дистанция', 'Перемещение', 'Доход', 'Срок службы']);

function statRow([label, value]) {
  const row = element('div');
  const heading = element('dt');
  heading.append(createStatIcon(statKeyFor(label, value)), element('span', label));
  row.append(heading, element('dd', value));
  return row;
}

function abilityEntry(id) {
  const { name, hint, cooldown } = abilities[id];
  const item = element('li');
  const icon = element('i');
  icon.className = 'ui-icon';
  icon.dataset.icon = id === 'self' ? 'heal' : id;
  icon.setAttribute('aria-hidden', 'true');
  const timer = element('small', cooldown + ' х.');
  timer.setAttribute('aria-label', 'Перезарядка в ходах: ' + cooldown);
  timer.title = timer.getAttribute('aria-label');
  item.append(icon, element('strong', name), timer, element('p', hint));
  return item;
}

function portrait(kind) {
  const column = atlas.indexOf(kind);
  if (column < 0) return unitIcon(kind);
  const icon = element('span');
  icon.className = 'guide-emblem';
  icon.style.backgroundPositionX = column * 20 + '%';
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function showEntry(kind, animate = true) {
  const profile = profiles[kind];
  if (!profile || article.dataset.entry === kind) return;
  article.dataset.entry = kind;
  article.dataset.rarity = profile.rarity ?? '';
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
  for (const stat of profile.stats) {
    const important = profile.category !== 'Карта' || mainStats.has(stat[0]);
    (important ? primary : secondary).push(stat);
  }
  if (profile.group) secondary.push(['Класс', profile.group]);
  secondary.push(...profile.traits.map(trait => [traitLabels[trait], trait]));
  stats.replaceChildren(...primary.map(statRow));
  extraStats.replaceChildren(...secondary.map(statRow));
  details.open = false;
  details.hidden = !secondary.length;
  attackHeading.hidden = attackDescription.hidden = !profile.attack;
  attackDescription.textContent = profile.attack ?? '';
  skillList.replaceChildren(...(profile.skills ?? []).map(abilityEntry));
  skillHeading.hidden = skillList.hidden = !profile.skills?.length;
  notes.replaceChildren(...profile.notes.map(note => element('li', note)));
  notesHeading.hidden = notes.hidden = !profile.notes.length;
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
    if (profile.rarity) button.dataset.rarity = profile.rarity;
    button.append(portrait(kind), element('span', profile.name));
    button.addEventListener('click', () => showEntry(kind));
    group.append(button);
    indexButtons.set(kind, button);
  }
  index.append(group);
}

function selectTab(tab) {
  const reading = tab.id === 'guide-tab';
  editor.hidden = reading;
  guide.hidden = !reading;
  dialog.querySelector('#deck-menu-title').textContent = reading ? 'Справочник' : 'Колоды';
  dialog.querySelector('#deck-side').hidden = reading;
  for (const item of tabs) {
    item.setAttribute('aria-selected', String(item === tab));
    item.tabIndex = item === tab ? 0 : -1;
  }
  if (reading && !article.dataset.entry) showEntry('sword', false);
}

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
