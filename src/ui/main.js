import { assetAt, assetDescription, barracksAt, capacity, estate, miningPaused } from '../game/infrastructure.js';
import { visibleBarracks } from './barracks.js';
import { dealCards } from './deck-motion.js';
import { setupEstates, estateTargets, orderHint } from './estates.js';
import { confirmChoice } from './confirm.js';
import { loadLocalMatch, saveLocalMatch } from './local-save.js';
import { canBreachWall, units } from '../data/units.js';
import { profiles } from '../data/profiles.js';
import { createStatIcon } from './stat-icons.js';
import { abilities, abilityCooldown } from '../game/abilities.js';
import {
  applyCommand, contestedSummon, unitActionKind, canChooseDeck, canUseUnits, counterattackPreview, createMatch, deckFor, listBoardTargets,
  lastRound, minerCount, roundNumber, skippedAction, unitAt,
} from '../game/match.js';
import {
  cellKey as keyOf, distance, inside, isHall, isMine, isWallPost, kingdomOwner, size, thrones, wallOwner,
} from '../map/board.js';
import { paintMap, project, setMapPerspective, unproject, view, viewCell, wallDeckHeight } from './map-art.js';
import { drawBoardGuide } from './board-guide.js';
import { initRooms } from './room-client.js';
import { minerYield, owns } from '../game/research.js';
import { setupResearch } from './research.js';
import { animateSprite, createSprite, spriteUnderPoint } from './sprites.js';
import { initDeckEditor, savedLocalDeck } from './deck-editor.js';
import { createTutorialMatch, tutorialPrompt, tutorialTargets } from '../game/tutorial.js';
import { terrainNames, visibleTerrain } from '../map/terrain.js';
import { initCardDrag } from './card-drag.js';
import { playSpellArt } from './spell-art.js';
import { healingFactor, recruitmentCost, overtimeLimit } from '../game/siege.js';
import { animateBattleChanges } from './battle-effects.js';
import { forecastFor, points, showFighterStats, unitCondition } from './combat-info.js';
import { attackDamage } from '../game/combat.js';
import { setupMatchResult } from './match-result.js';
import { createCardPortrait, unitIcon } from './card-portrait.js';
import { setupManaBar } from './mana-bar.js';
import { setupHonours } from './honours.js';
import { setupTutorialLayout } from './tutorial-layout.js';
import { describeTurn, siegeNotice } from './turn-guide.js';
import { setupMapCamera } from './map-camera.js';
import { setupPause } from './pause.js';
import { motionPreference } from './player-settings.js';
import { playSound } from './sound.js';

const board = document.querySelector('#board');
const startScreen = document.querySelector('#start-screen');
const staticDemo = document.documentElement.hasAttribute('data-static-demo');
const updateHonours = staticDemo ? null : setupHonours();
const gameScreen = document.querySelector('#game-screen');
const startPlay = document.querySelector('#start-play');
const startPlayLabel = document.querySelector('#start-play-label');
const arenaTitle = document.querySelector('#arena-title');
const objects = document.querySelector('#map-objects');
const effects = document.querySelector('#map-effects');
const landscape = document.querySelector('#landscape');
const wallFront = document.querySelector('#wall-front');
const boardGuide = document.querySelector('#board-guide');
const viewport = document.querySelector('#map-viewport');
const mapSurface = landscape.parentElement;
const findUnit = document.querySelector('#find-unit');
const nextPortrait = findUnit.querySelector('.miniature');
document.querySelector('.hand-miners .miniature').append(unitIcon('miner'));
const cards = document.querySelector('#cards');
const dragUnit = document.querySelector('#drag-unit');
const deckTitle = document.querySelector('#deck-title');
const skills = document.querySelector('#skills');
const climbButton = document.querySelector('#climb-wall');
const end = document.querySelector('#end');
const turnControls = end.closest('.turn-controls');
const cancel = document.querySelector('#cancel');
const message = document.querySelector('#message');
const attackPreview = document.querySelector('#attack-preview');
const weather = document.querySelector('#weather');
const startTutorial = document.querySelector('#start-tutorial');
const tutorialExit = document.querySelector('#tutorial-exit');
const commandTitle = document.querySelector('#command-title');
const commandBody = document.querySelector('#command-body');
const foldInspector = document.querySelector('#fold-inspector');
foldInspector.addEventListener('click', () => {
  commandBody.hidden = !commandBody.hidden;
  const label = commandBody.hidden ? 'Показать подсказку и действия' : 'Свернуть подсказку';
  foldInspector.setAttribute('aria-expanded', String(!commandBody.hidden));
  foldInspector.setAttribute('aria-label', label);
  foldInspector.title = label;
});
const endTip = document.querySelector('#end-tip');
const endLabel = document.createElement('strong');
endLabel.textContent = 'Завершить ход';
const endDetails = document.createElement('span');
endDetails.className = 'end-details';
endDetails.append(endLabel);
end.replaceChildren(end.querySelector('i'), endDetails);
end.after(endTip);
end.setAttribute('aria-describedby', endTip.id);
const handoff = document.createElement('div');
handoff.className = 'turn-handoff';
handoff.setAttribute('role', 'status');
const handoffCrest = document.createElement('span');
handoffCrest.className = 'crest';
handoffCrest.setAttribute('aria-hidden', 'true');
handoffCrest.append(document.createElement('i'));
const handoffText = document.createElement('strong');
handoff.append(handoffCrest, handoffText);
handoff.hidden = true;
gameScreen.append(handoff);
let handoffTimer;
const selectionInfo = document.querySelector('#selection-info');
const renderMana = setupManaBar(document.querySelector('.mana-bar'));
const turnNumber = document.querySelector('#turn-number');
const roundLabel = document.createElement('span');
roundLabel.className = 'round-count';
const turnProgress = document.createElement('div');
turnProgress.className = 'turn-progress';
turnNumber.closest('.panel-head').after(turnProgress);
turnProgress.append(roundLabel, turnNumber);
const status = document.querySelector('#status');
const actionStatus = document.querySelector('#action-status');
const turnState = document.querySelector('#turn-state');
const siegeLabel = document.querySelector('#siege-notice');
const panCoach = document.querySelector('.arena-footer');
const roomStatus = document.querySelector('#room-status');
const turnPanel = document.querySelector('.turn-panel');
const factionBar = document.querySelector('.arena-head');
const panelSizes = new ResizeObserver(entries => {
  for (const entry of entries) {
    const key = entry.target === turnPanel ? '--turn-panel-height' : '--factions-height';
    gameScreen.style.setProperty(key, entry.target.offsetHeight + 'px');
  }
});
panelSizes.observe(turnPanel);
panelSizes.observe(factionBar);
const skipDialog = document.querySelector('#skip-dialog');
const skipText = document.querySelector('#skip-text');
const counterDialog = document.querySelector('#counter-dialog');
const counterHit = document.querySelector('#counter-hit');
const counterSkip = document.querySelector('#counter-skip');
const counterStatus = document.querySelector('#counter-status');
const counterKingdom = document.querySelector('#counter-kingdom');
const counterPair = document.querySelector('#counter-pair');
const counterPreview = document.querySelector('#counter-preview');
let counterError = '';
const turnWarning = document.querySelector('#warn-empty-turn');
const warningPreference = 'kingdom.warnEmptyTurn';
try { turnWarning.checked = localStorage.getItem(warningPreference) !== 'off'; } catch { /* Storage may be unavailable. */ }
turnWarning.addEventListener('change', () => {
  try { localStorage.setItem(warningPreference, turnWarning.checked ? 'on' : 'off'); } catch { /* Keep the session preference. */ }
});
const factionStats = [document.querySelector('#blue-stats'), document.querySelector('#red-stats')];
const throneMarkers = [];
const techDialog = document.querySelector('#tech-dialog');

const cells = [];
const cardButtons = new Map();
const skillButtons = new Map();

const playerNames = ['Синие', 'Красные'];
const roles = {
  sword: 'Ломает стены',
  bow: 'Стреляет на 2 клетки',
  potion: 'Зелья и лечение',
  miner: '+1 мана за ход',
  spear: 'Укол в упор · бросок на 2 клетки',
  guard: 'Щит ' + units.guard.equipmentHp + ' HP · после поломки выпад на 2 клетки',
};
const markers = { summon: 'Призвать', move: 'Перейти', attack: 'Атаковать', splash: 'Бросить зелье',
  climb: 'Занять пост', vault: 'Перепрыгнуть' };
const startNew = document.querySelector('#start-new');
const startStatus = document.querySelector('#start-status');
const startIntro = startStatus.textContent;
let match = staticDemo ? null : loadLocalMatch();
let localStarted = match !== null;
let persisted = localStarted;
match ??= createLocalMatch();
let localMatch = match;
let room = null;
let onlineBusy = false;
let training = null;
let selected = null;
let summon = null;
let targetMode = null;
let note = null;
let terrainKey = null;
let focusCell = match.turn === 0 ? { x: 9, y: 3 } : { x: 9, y: 16 };
let targets = new Map();
let guideHasImpact = false;
let drawnUnits = new Map();
let drawnMatch = null;
let shieldFlight = null;
let shownCards = '';
const reducedMotion = motionPreference;
const { center: centerMap, zoom: setZoom, resetOverview, updatePan } = setupMapCamera({
  viewport, surface: mapSurface, zoomButton: document.querySelector('#zoom'),
  dragHint: document.querySelector('#drag-hint'), reducedMotion,
  clearPreview: () => { pointerKey = null; showBoardPreview(null); },
});
function getSurrenderSide() {
  return !training && match.winner === null && (!room || room.ready && room.connected && !onlineBusy)
    ? room?.player ?? match.turn : null;
}
const openPause = setupPause({ staticDemo, goHome: showStart, resetCamera: () => { setZoom(0); resetOverview(); },
  getSurrenderSide, surrender: () => send({ type: 'surrender' }, room?.player ?? match.turn) });
const renderMatchResult = setupMatchResult({
  positionOnMap: place,
  focusThrone(cell, arrival) {
    setZoom(2, null, cell, arrival && !reducedMotion.matches ? 'smooth' : 'instant');
  },
  goHome: showStart,
  replay: () => startPlay.click(),
});
const deckEditor = initDeckEditor({
  getContext: () => ({ owner: room?.player ?? match.turn, online: Boolean(room), research: match.research?.[room?.player ?? match.turn] ?? [] }),
  getDeck: editorDeck,
  save: send,
});

const holdings = setupEstates({
  context: () => ({
    match, owner: room?.player ?? match.turn, canAct: canPlay(),
    visible: !training && !gameScreen.hidden && match.winner === null && !staticDemo,
  }),
  send, layer: objects, place, motion: reducedMotion,
  choose(mode) {
    selected = summon = note = null;
    targetMode = mode;
    render();
  },
});
const refreshResearch = setupResearch({
  getState: () => ({
    match, owner: room?.player ?? match.turn, canBuy: !training && canPlay(),
    reason: training ? 'В обучении используется готовая армия.' : match.winner !== null ? 'Матч завершён.'
      : room && !canPlay() ? roomHint() : '',
  }),
  onBuy: direction => send({ type: 'research', direction }),
});
document.querySelector('#tech-open').addEventListener('click', () => {
  techDialog.showModal();
  refreshResearch();
});

function createLocalMatch() {
  let state = createMatch(Math.floor(Math.random() * 2 ** 32));
  for (const owner of [0, 1]) {
    const choice = savedLocalDeck(owner);
    if (choice) state = applyCommand(state, choice, owner).state ?? state;
  }
  return state;
}

function showMatch() {
  gameScreen.classList.toggle('is-training', Boolean(training));
  startScreen.hidden = true;
  gameScreen.hidden = false;
  if (!room && !training) {
    localStarted = true;
    persisted = saveLocalMatch(match);
  }
  render();
  if (!training && match.winner === null) dealCards([...cards.querySelectorAll('.card:not([hidden])')]);
  updatePan();
  arenaTitle.focus({ preventScroll: true });
}

function showStart() {
  effects.replaceChildren();
  if (match.winner !== null) setZoom(0);
  if (training) {
    training = null;
    match = localMatch;
    drawnUnits.clear();
    drawnMatch = null;
    selected = summon = note = null;
    targetMode = null;
  }
  gameScreen.hidden = true;
  startScreen.hidden = false;
  render();
  startPlay.focus({ preventScroll: true });
}

startNew.addEventListener('click', async () => {
  if (startNew.hidden || room || staticDemo) return;
  const previous = match;
  if (await confirmChoice({ title: 'Начать новый матч?', detail: 'Текущая партия на одном экране будет заменена. Вернуться к ней не получится.', accept: 'Начать заново', icon: 'flag' })
      && !room && match === previous && gameScreen.hidden) {
    localStarted = false;
    startPlay.click();
  }
});
startPlay.addEventListener('click', () => {
  if (staticDemo) {
    showTutorial();
    return;
  }
  if (!room && (!localStarted || match.winner !== null)) {
    setZoom(0);
    resetOverview();
    match = createLocalMatch();
    localMatch = match;
    selected = null;
    summon = null;
    targetMode = null;
    note = null;
    drawnUnits.clear();
    drawnMatch = null;
  }
  showMatch();
});
tutorialExit.addEventListener('click', showStart);
function showTutorial() {
  if (room) return;
  localMatch = match;
  match = createTutorialMatch();
  training = { summoned: false };
  drawnUnits.clear();
  drawnMatch = null;
  selected = summon = note = null;
  targetMode = null;
  setZoom(0);
  resetOverview();
  showMatch();
}
startTutorial.addEventListener('click', showTutorial);

function place(element, cell) {
  const [x, y] = project(cell.x + .5, cell.y + .5);
  element.style.left = x / view.width * 100 + '%';
  element.style.top = y / view.height * 100 + '%';
}

board.style.setProperty('--hit-width', view.halfWidth * 2 / view.width * 100 + '%');
board.style.setProperty('--hit-height', view.halfHeight * 2 / view.height * 100 + '%');
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const button = document.createElement('button');
    const cell = { x, y };
    button.type = 'button';
    button.tabIndex = -1;
    place(button, cell);
    button.addEventListener('click', event => { if (event.detail === 0) interact(cell, event.shiftKey); });
    button.addEventListener('focus', () => {
      setFocus(cell);
      showBoardPreview(cell);
    });
    board.append(button);
    cells.push({ cell, button, unitId: null, piece: null, health: null });
  }
}
cells[keyOf(focusCell)].button.tabIndex = 0;
const renderTutorialLayout = setupTutorialLayout(gameScreen);
const boardPreview = document.createElement('div');
boardPreview.className = 'board-preview';
boardPreview.hidden = true;
const previewSprite = document.createElement('span');
previewSprite.className = 'preview-sprite';
const previewLabel = document.createElement('span');
previewLabel.className = 'preview-label';
boardPreview.append(previewSprite, previewLabel);
objects.append(boardPreview);

for (const throne of thrones) {
  const marker = document.createElement('span');
  marker.className = 'throne-marker';
  place(marker, throne);
  objects.append(marker);
  throneMarkers.push(marker);
}

for (const [kind, spec] of Object.entries(units)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'card';
  button.dataset.kind = kind;
  button.dataset.rarity = profiles[kind].rarity;
  const medallion = createCardPortrait(kind);
  const text = document.createElement('span');
  const name = document.createElement('strong');
  name.textContent = spec.name;
  const price = document.createElement('span');
  price.className = 'card-price';
  const cost = document.createElement('span');
  cost.textContent = spec.cost;
  price.append(createStatIcon('mana'), cost);
  const role = document.createElement('span');
  role.className = 'card-role';
  role.textContent = roles[kind] + ' · ' + spec.hp + ' HP';
  text.append(name, role);
  const keycap = document.createElement('kbd');
  keycap.setAttribute('aria-hidden', 'true');
  button.append(medallion, text, price, keycap);
  button.addEventListener('click', () => selectCard(kind));
  cards.append(button);
  cardButtons.set(kind, button);
}

function selectCard(kind, fromDrag = false) {
  if (!canPlay() || !deckFor(match, match.turn).cards.includes(kind)) return;
  if (training && (training.summoned || kind !== 'sword')) return;
  summon = summon === kind && !fromDrag ? null : kind;
  selected = null;
  targetMode = null;
  note = null;
  render();
  return Boolean(summon && targets.size);
}


// Quantize canvas resolution so dragging the window doesn't repaint on every pixel.
// A ceiling keeps high zoom and high-DPI displays within the same memory budget.
function fitBoardCanvases() {
  if (gameScreen.hidden) return false;
  const wanted = mapSurface.clientWidth * Math.min(window.devicePixelRatio || 1, 2);
  if (!wanted) return false;
  const width = Math.min(2800, Math.max(448, Math.ceil(wanted / 224) * 224));
  if (landscape.width === width) return false;
  for (const layer of [landscape, boardGuide]) {
    layer.width = width;
    layer.height = Math.round(width * view.height / view.width);
  }
  terrainKey = null;
  return true;
}

new ResizeObserver(() => {
  if (fitBoardCanvases()) {
    const postOwners = [0, 1].map(owner => match.walls[owner] > 0 && owns(match, owner, 'borderArchers'));
    drawTerrain(postOwners);
    drawBoardGuide(boardGuide, targets);
    if (pointerKey !== null) showBoardPreview(cells[pointerKey].cell);
  }
}).observe(mapSurface);


function groundCell(event) {
  const rect = mapSurface.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = (event.clientX - rect.left) * view.width / rect.width;
  const y = (event.clientY - rect.top) * view.height / rect.height;
  if (targetMode === 'climb') {
    const platform = unproject(x, y + wallDeckHeight);
    if (inside(platform) && targets.get(keyOf(platform))?.marker === 'climb') return platform;
  }
  const cell = unproject(x, y);
  return inside(cell) ? cell : null;
}

function dropCell(event) {
  if (!event || !viewport.contains(document.elementFromPoint(event.clientX, event.clientY))) return null;
  return groundCell(event);
}

initCardDrag(cards, {
  start: kind => {
    if (!selectCard(kind, true)) return false;
    dragUnit.replaceChildren(createSprite(kind, match.turn));
    return true;
  },
  preview: event => {
    const cell = dropCell(event);
    const allowed = cell && targets.get(keyOf(cell))?.marker === 'summon';
    dragUnit.hidden = !event || !summon || Boolean(allowed);
    if (!dragUnit.hidden) {
      dragUnit.style.left = event.clientX + 'px';
      dragUnit.style.top = event.clientY + 'px';
    }
    showBoardPreview(cell);
  },
  drop: (event, kind) => {
    dragUnit.hidden = true;
    if (summon !== kind || !canPlay()) return;
    const cell = dropCell(event);
    const action = cell && targets.get(keyOf(cell));
    if (action?.marker === 'summon') send(action.command);
    else showBoardPreview(null);
  },
});

viewport.addEventListener('contextmenu', event => {
  if (!summon && selected === null) return;
  event.preventDefault();
  clearSelection();
});

function pointerCell(event) {
  const ground = groundCell(event);
  const top = event.target.closest('.piece');
  if (!top || (!event.shiftKey && (summon || targetMode))) return ground;
  const hit = piece => spriteUnderPoint(piece.firstElementChild, event.clientX, event.clientY);
  if (hit(top)) return cells[Number(top.dataset.cell)].cell;
  const pieces = new Set(document.elementsFromPoint(event.clientX, event.clientY)
    .map(element => element.closest('.piece')).filter(piece => piece && piece !== top));
  for (const piece of pieces) {
    if (hit(piece)) return cells[Number(piece.dataset.cell)].cell;
  }
  return ground;
}

viewport.addEventListener('click', event => {
  if (!event.detail) return;
  const cell = pointerCell(event);
  if (cell) {
    setFocus(cell);
    interact(cell, event.shiftKey);
  }
});

let pointerKey = null;
viewport.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' || viewport.classList.contains('panning')) return;
  const cell = pointerCell(event);
  const key = cell ? keyOf(cell) : null;
  if (key === pointerKey) return;
  pointerKey = key;
  showBoardPreview(cell);
});

function ownFighters() {
  return match.units.filter(unit => unit.owner === match.turn && !units[unit.kind].passive);
}

// The field marker and the turn count both follow the legal actions offered on click.
let readinessMatch;
let readyIds = new Set();
let skillOnlyIds = new Set();
function readyFighters() {
  if (readinessMatch !== match) {
    readyIds = new Set();
    skillOnlyIds = new Set();
    for (const unit of ownFighters()) {
      if (training) {
        if (tutorialTargets(match, training.summoned, unit).size) readyIds.add(unit.id);
        continue;
      }
      const kind = unitActionKind(match, unit);
      if (kind) readyIds.add(unit.id);
      if (kind === 'skill') skillOnlyIds.add(unit.id);
    }
    readinessMatch = match;
  }
  return readyIds;
}

function nextFighter(fighters) {
  if (!fighters.length) return null;
  const ready = fighters.filter(unit => readyFighters().has(unit.id));
  const candidates = ready.length ? ready.sort((a, b) => Number(skillOnlyIds.has(a.id)) - Number(skillOnlyIds.has(b.id))) : fighters;
  const index = candidates.findIndex(unit => unit.id === selected);
  return candidates[(index + 1) % candidates.length];
}

findUnit.addEventListener('click', () => {
  if (!canPlay()) return;
  const unit = nextFighter(ownFighters());
  if (!unit) return;
  selected = unit.id;
  summon = null;
  targetMode = null;
  note = null;
  render();
  setFocus(unit);
});

climbButton.addEventListener('click', event => {
  targetMode = targetMode === 'climb' ? null : 'climb';
  note = null;
  render();
  if (targetMode && targets.size) {
    const post = targets.values().next().value.command.cell;
    setFocus(post);
    if (event.detail === 0) cells[keyOf(post)].button.focus({ preventScroll: true });
  }
});

for (const [skill, spec] of Object.entries(abilities)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = spec.hint;
  const icon = document.createElement('i');
  icon.className = 'ui-icon';
  icon.dataset.icon = skill === 'self' ? 'heal' : skill;
  icon.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  button.append(icon, label);
  button.addEventListener('click', () => {
    if (spec.range) {
      targetMode = targetMode === skill ? null : skill;
      note = null;
      render();
    } else {
      send({ type: 'ability', id: selected, skill });
    }
  });
  skills.append(button);
  skillButtons.set(skill, { button, label, spec });
}

function setFocus(cell) {
  cells[keyOf(focusCell)].button.tabIndex = -1;
  focusCell = cell;
  cells[keyOf(cell)].button.tabIndex = 0;
}

board.addEventListener('keydown', event => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!step) return;
  event.preventDefault();
  const screenCell = viewCell(focusCell);
  const next = viewCell({ x: screenCell.x + step[0], y: screenCell.y + step[1] });
  if (!inside(next)) return;
  const target = cells[keyOf(next)].button;
  target.focus({ preventScroll: true });
  const frame = viewport.getBoundingClientRect();
  const rect = target.getBoundingClientRect();
  if (rect.left < frame.left || rect.right > frame.right || rect.top < frame.top || rect.bottom > frame.bottom) centerMap(next);
});
viewport.addEventListener('pointerleave', () => {
  pointerKey = null;
  showBoardPreview(null);
});
board.addEventListener('focusout', () => showBoardPreview(null));

function showBoardPreview(cell) {
  const action = cell && !viewport.classList.contains('panning') && targets.get(keyOf(cell));
  holdings.preview(action?.command?.order === 'barracks' ? action.command.cell : null, match.turn);
  boardPreview.hidden = !action;
  const forecast = forecastFor(action);
  attackPreview.hidden = !forecast;
  if (action) {
    place(boardPreview, cell);
    const kind = action.command.kind ?? '';
    const spriteKey = kind ? match.turn + kind : '';
    if (previewSprite.dataset.kind !== spriteKey) {
      previewSprite.replaceChildren(...(kind ? [createSprite(kind, match.turn)] : []));
      previewSprite.dataset.kind = spriteKey;
    }
    previewSprite.hidden = !kind;
    boardPreview.dataset.action = action.marker;
    previewLabel.textContent = action.garrison ? 'В укрытие'
      : action.disrupt ? 'Сорвать стройку'
      : action.command.type === 'estate' ? ({ bank: 'Манобанк', barracks: 'Казарма', deploy: 'Вывести' })[action.command.order]
      : action.wall != null ? 'Стена −' + points(action.damage) + ' HP'
      : action.marker !== 'attack' ? markers[action.marker]
      : action.shieldDamage > 0 && !action.damage ? 'Щит −' + points(action.shieldDamage)
      : '−' + points(action.damage) + ' HP';
    if (forecast) attackPreview.textContent = forecast;
  }
  const impact = [];
  if (action?.marker === 'splash') {
    for (let y = cell.y - 1; y <= cell.y + 1; y++) {
      for (let x = cell.x - 1; x <= cell.x + 1; x++) {
        if (inside({ x, y })) impact.push({ x, y });
      }
    }
  }
  if (guideHasImpact || impact.length) drawBoardGuide(boardGuide, targets, impact);
  guideHasImpact = impact.length > 0;
}

function clearSelection() {
  dragUnit.hidden = true;
  selected = null;
  summon = null;
  targetMode = null;
  note = null;
  render();
}

function canPlay() {
  return !shieldFlight && match.winner === null && !match.pendingCounterattack && (!room ||
    (room.connected && room.ready && match.turn === room.player && !onlineBusy));
}

function canAnswerCounterattack() {
  const pending = match.pendingCounterattack;
  return Boolean(pending && (!room || (room.ready && room.connected && room.player === pending.owner && !onlineBusy)));
}

function renderCounterattack() {
  const pending = match.pendingCounterattack;
  if (!pending || gameScreen.hidden || room?.expired || (room && room.player !== pending.owner)) {
    if (counterDialog.open) counterDialog.close();
    return;
  }
  const preview = counterattackPreview(match);
  counterKingdom.dataset.owner = pending.owner;
  counterKingdom.textContent = playerNames[pending.owner];
  counterPair.textContent = preview ? units[preview.defender.kind].name + ' → ' + units[preview.attacker.kind].name : '';
  counterPreview.textContent = preview ? forecastFor(preview) : 'Ответный удар недоступен. Передай управление обратно.';
  const mayAnswer = canAnswerCounterattack();
  counterHit.disabled = !mayAnswer || !preview;
  counterSkip.disabled = !mayAnswer;
  counterStatus.textContent = onlineBusy ? 'Сохраняем решение…'
    : room && !room.connected ? 'Восстанавливаем связь с комнатой…' : counterError;
  if (!counterDialog.open && !document.querySelector('dialog[open]')) counterDialog.showModal();
}

for (const dialog of document.querySelectorAll('dialog')) {
  if (dialog !== counterDialog) dialog.addEventListener('close', renderCounterattack);
}
counterDialog.addEventListener('cancel', event => event.preventDefault());
for (const [button, strike] of [[counterHit, true], [counterSkip, false]]) {
  button.addEventListener('click', async () => {
    const pending = match.pendingCounterattack;
    if (!canAnswerCounterattack()) return;
    counterError = '';
    const result = await send({ type: 'counterattack', seq: pending.seq, strike }, pending.owner);
    if (!result.ok && match.pendingCounterattack?.seq === pending.seq) {
      counterError = result.message;
      renderCounterattack();
    }
  });
}

function roomHint() {
  if (room?.expired) return 'Комната закрыта. Открой меню комнаты, чтобы начать новую.';
  if (!room?.connected) return 'Восстанавливаем связь с комнатой…';
  if (!room.ready && room.localOnly) return 'Выйди из комнаты, чтобы играть на одном экране.';
  if (!room.ready) return 'Отправь другу ссылку из меню комнаты. Матч начнётся после подключения.';
  if (onlineBusy) return 'Отправляю действие…';
  if (match.pendingCounterattack) return 'Защитник выбирает, ответить ли на удар.';
  return 'Сейчас ход друга. Его действия появятся на поле.';
}

function updateRoom(next) {
  const oldTurn = match.turn;
  const oldCounter = match.pendingCounterattack;
  const changedRoom = room?.code !== next?.code;
  if (next && !room) localMatch = match;
  room = next;
  if (setMapPerspective(room?.player)) {
    terrainKey = null;
    for (const { button, cell, piece } of cells) {
      place(button, cell);
      if (piece) {
        place(piece, cell);
        const pos = viewCell(cell);
        piece.style.zIndex = 1 + pos.x + pos.y;
      }
    }
    thrones.forEach((throne, owner) => place(throneMarkers[owner], throne));
    resetOverview();
  }
  if (room?.match) match = room.match;
  else if (!room) match = localMatch;
  if (changedRoom || oldCounter?.seq !== match.pendingCounterattack?.seq) counterError = '';
  if (changedRoom || oldTurn !== match.turn) {
    if (skipDialog.open) skipDialog.close();
    selected = null;
    summon = null;
    targetMode = null;
    note = null;
  }
  if (changedRoom) onlineBusy = false;
  if (changedRoom) {
    effects.replaceChildren();
    drawnUnits.clear();
    drawnMatch = null;
    deckEditor.close();
  }
  render();
}

function editorDeck(owner) {
  const reason = training ? 'В обучении используется готовая колода.'
    : room?.expired ? 'Комната закрыта.'
    : room && !room.connected ? 'Дождись подключения к комнате.'
    : match.winner !== null ? 'Матч завершён.'
    : match.pendingCounterattack ? 'Дождись решения о контратаке.'
    : !canChooseDeck(match, owner) ? 'Изменить колоду можно в начале своего хода, до первого действия.'
    : '';
  return { deck: deckFor(match, owner), editable: !reason && !onlineBusy, reason };
}

async function send(command, owner = match.turn) {
  const record = window.kingdomWindow?.record;
  const before = match;
  const mode = training ? 'training' : room ? 'online' : 'local';
  const deckChange = command.type === 'deck';
  const reserve = command.type === 'summon' && barracksAt(match, owner, command.cell);
  if (shieldFlight) return { ok: false, message: 'Щит ещё в полёте.' };
  const allowed = command.type === 'counterattack' ? canAnswerCounterattack()
    : command.type === 'surrender' ? getSurrenderSide() === owner
    : deckChange ? editorDeck(room?.player ?? owner).editable : canPlay();
  if (!allowed) {
    record?.(command.type, roundNumber(before), 'rejected', mode, 'invalid');
    return { ok: false, message: 'Действие сейчас недоступно.' };
  }
  let result;
  if (room) {
    onlineBusy = true;
    render();
    result = await roomClient.send(command);
    onlineBusy = false;
    if (!result) {
      record?.(command.type, roundNumber(before), 'error', mode, 'connection');
      render();
      return { ok: false, message: 'Комната изменилась. Попробуй ещё раз.' };
    }
  } else {
    result = applyCommand(match, command, owner);
  }
  record?.(command.type, roundNumber(before), result.ok ? 'ok' : 'rejected', mode, result.ok ? null : 'invalid');
  if (!result.ok) {
    if (!deckChange) note = { text: result.message, error: true };
    render();
    return result;
  }
  if (result.state) match = result.state;
  if (record) {
    if (before.walls.some((hp, i) => hp > 0 && !match.walls[i])) record('breach', roundNumber(before), 'ok', mode);
    if (before.winner === null && match.winner !== null) {
      record('finish', roundNumber(before), ['blue', 'red'][match.winner] ?? 'draw', mode);
    }
  }
  if (!room && !training && localStarted) {
    localMatch = match;
    persisted = saveLocalMatch(match);
  }
  if (['summon', 'attack', 'ability'].includes(command.type)) playSound(command.type);
  if (training && command.type === 'summon') training.summoned = true;
  if (training && command.type === 'end' && match.winner === null) {
    match = applyCommand(match, { type: 'end' }).state;
    match.weather = null;
  }
  targetMode = null;
  note = match.lastEvent ? { text: match.lastEvent } : null;
  if (reserve) {
    selected = summon = null;
    note = { text: units[command.kind].name + ' в укрытии. Гарнизон виден только тебе.' };
  } else if (command.type === 'estate' && command.order === 'barracks') {
    note = { text: 'Казарма готова. Перетащи в неё карту или нажми на настил для призыва.' };
  } else if (command.type === 'end' || (deckChange && owner === match.turn)) {
    selected = null;
    summon = null;
  } else if (command.type === 'summon' && canPlay()) {
    selected = training ? 1 : match.nextId - 1;
    summon = null;
  }
  render();
  return result;
}

function interact(cell, inspectOnly = false) {
  const target = unitAt(match, cell);
  const canAct = canPlay();
  const action = canAct && targets.get(keyOf(cell));
  if (!target && !action && !targetMode && !summon && selected == null && !training && !inspectOnly) {
    const owner = room?.player ?? match.turn;
    const asset = assetAt(match, cell);
    const tower = barracksAt(match, owner, cell);
    if (asset?.owner === owner || tower) {
      holdings.open(tower);
      return;
    }
    if (asset) {
      note = { text: assetDescription(asset) };
      render();
      return;
    }
  }
  if (target && (inspectOnly || !canAct || (!targetMode && (target.owner === match.turn || !action && !summon)))) {
    if (training && !training.summoned) return;
    selected = selected === target.id ? null : target.id;
    summon = null;
    targetMode = null;
    note = null;
    render();
    return;
  }
  if (!canAct || inspectOnly) return;
  if (action) {
    send(action.command);
    return;
  }
  if (targetMode || summon || selected !== null) {
    const text = invalidTargetHint(cell, target);
    note = { text, error: true };
  } else {
    return;
  }
  render();
}

function invalidTargetHint(cell, target) {
  if (targetMode?.order) return orderHint(targetMode);
  if (targetMode === 'climb') return 'Выбери подсвеченный пост на своей стене.';
  if (targetMode === 'splash') return 'Зелье можно бросить только на отмеченное место рядом с алхимиком.';
  if (targetMode === 'vault') return 'Выбери подсвеченную третью клетку по прямой.';
  if (targetMode === 'shieldThrow') return 'Бросок возможен только во врага на расстоянии 1–2 клетки.';
  if (summon) {
    if (barracksAt(match, match.turn, cell)?.reserve.length >= 2) return 'В казарме уже два бойца. Выбери другое место.';
    if (match.mana[match.turn] < recruitmentCost(match, summon) || targets.size === 0) return getHint();
    if (summon !== 'miner' && contestedSummon(match, match.turn, cell)) return 'Идёт осада. Отступи на клетку от захватчика, чтобы призвать бойца.';
    if (isHall(cell)) return 'В тронном зале призывать нельзя. Выбери клетку внутри контура.';
    return 'Выбери свободную клетку внутри контура за своей стеной.';
  }
  const actor = match.units.find(unit => unit.id === selected);
  if (!canUseUnits(match) || units[actor?.kind]?.passive || actor?.spent) return getHint(actor);
  const wall = wallOwner(cell);
  if (wall === 1 - match.turn && match.walls[wall] > 0) {
    return canBreachWall(actor?.kind) ? 'Выбери подсвеченный участок стены в пределах дальности атаки.'
      : 'Стену могут повредить мечник, копьеносец, лучник и Страж.';
  }
  if (match.ore.some(deposit => distance(deposit, cell) === 0)) {
    return 'Руда занимает это место. Поставь шахтёра на площадку с киркой, чтобы получать ману.';
  }
  if (target) return 'Проверь дальность атаки. Чтобы стрелять через целую стену, лучнику нужен пост.';
  return 'Выбери клетку внутри светлого контура.';
}

function getHint(actor) {
  if (targetMode?.order) return orderHint(targetMode);
  if (match.winner !== null) return resultSummary();
  if (room && !canPlay()) return roomHint();
  if (match.pendingCounterattack) return 'Защитник выбирает, ответить ли на удар.';
  if (targetMode === 'climb') return 'Нажми на подсвеченный пост. Подъём использует действие лучника.';
  if (targetMode === 'splash') return 'Укажи центр броска. Зелье заденет соседние клетки и потратит действие.';
  if (targetMode === 'vault') return 'Выбери клетку приземления. Если действие ещё доступно, после прыжка можно атаковать.';
  if (targetMode === 'shieldThrow') return 'Выбери врага в радиусе двух клеток. Бросок расходует действие.';
  if (summon) {
    if (summon === 'miner' && miningPaused(match, match.turn)) return 'На шахте стройка. Срок работы шахтёров заморожен.';
    if (summon === 'miner' && minerCount(match, match.turn) >= capacity(match, match.turn)) {
      return 'Все рабочие места заняты. Дождись окончания смены.';
    }
    if (!Number.isFinite(recruitmentCost(match, summon))) return 'В этом ходу уже призваны два бойца.';
    if (match.mana[match.turn] < recruitmentCost(match, summon)) return 'Для этого юнита не хватает маны. Выбери другую карточку.';
    if (!match.walls[actor.owner] && actor.summonedOnTurn === match.turnNumber) return 'Стена пала. Подкрепление может двигаться, но атаковать сможет со следующего хода.';
    if (targets.size === 0) return 'Все места для этого юнита заняты. Выбери другую карточку или освободи место.';
    return summon === 'miner' ? 'Выбери обведённую площадку с киркой.'
      : [...targets.values()].some(a => a.garrison) ? 'Зелёный контур — призыв на поле. Золотой — спрятать бойца в казарме.'
      : 'Нажми на зелёную зону или перетащи туда карту.';
  }
  if (units[actor?.kind]?.passive) {
    if (match.blockade === actor.owner) return 'Блокада. Вся шахта даст не больше 1 маны. Удержи бойца на чужой половине или вытесни врага.';
    if (miningPaused(match, actor.owner)) return 'На шахте идёт стройка. Шахтёр отдыхает и сохранит оставшиеся смены.';
    const amount = minerYield(match, actor.owner);
    return 'В начале твоего хода этот шахтёр приносит ' + (amount === 1 ? '1 ману.' : '2 маны.');
  }
  if (!canUseUnits(match)) return 'Боец займёт позицию сейчас. Двигаться, атаковать и применять навыки можно со второго раунда.';
  if (actor?.onslaughtTargetId != null && targets.size) return 'Натиск готов. Нажми на прежнюю цель, чтобы ударить ещё раз.';
  if (skillOnlyIds.has(actor?.id)) return 'Можно применить навык или завершить ход.';
  if (actor?.spent) return readyFighters().size
    ? 'Выбери другого подсвеченного бойца.' : 'Заверши ход или выбери другую команду.';
  if (actor) {
    if (actor.onWall) return 'Красный контур — цель для выстрела. Шаг на соседнюю клетку спустит лучника со стены.';
    if (actor.kind === 'bow' && !climbButton.hidden) {
      if (actor.summonedOnTurn === match.turnNumber) return 'Этот лучник сможет подняться на стену со своего следующего хода.';
      return climbButton.disabled ? 'Чтобы подняться на стену, подойди к свободному посту с деревянной лестницей.'
        : 'Рядом стрелковый пост. Выбери «На стену» для подъёма или клетку для обычного шага.';
    }
    if (!match.walls[actor.owner] && actor.summonedOnTurn === match.turnNumber) return 'Стена пала. Подкрепление может двигаться, но атаковать сможет со следующего хода.';
    if (targets.size === 0) return 'У этого бойца нет доступных шагов или целей. Выбери другого или заверши ход.';
    if (actor.kind === 'guard') return !actor.woodenShield
      ? 'Страж бьёт вблизи или делает выпад на две клетки по прямой. Для выпада нужен свободный путь.'
      : match.weather === 'wind' ? 'Ветер мешает отступить на две клетки. Можно шагнуть на одну.'
      : 'Страж бьёт щитом вблизи и может отступить на две клетки к своей крепости.';
    if (match.weather === 'wind') return 'Ветер. Доступен только шаг на соседнюю клетку.';
    return 'Светлый контур — шаг или марш на две клетки вперёд по своей половине. Красный — атака.';
  }
  if (readyFighters().size) return 'Выбери бойца со светящимся кругом, чтобы шагнуть или атаковать.';
  return 'Выбери карту внизу или передай ход.';
}

function actionTitle(actor) {
  if (targetMode?.order) return { bank: 'Где поставить банк?', barracks: 'Выбери башню', deploy: 'Выход гарнизона' }[targetMode.order];
  if (match.winner !== null) return 'Матч окончен';
  if (room?.expired) return 'Комната закрыта';
  if (room && !room.connected) return 'Связь прервалась';
  if (room && !room.ready) return room.localOnly ? 'Локальная комната' : 'Пригласи друга';
  if (room && match.turn !== room.player) return 'Дождись своего хода';
  if (onlineBusy) return 'Отправляем действие';
  if (targetMode === 'climb') return 'Какой пост занять?';
  if (targetMode === 'splash') return 'Куда бросить зелье?';
  if (targetMode === 'vault') return 'Куда перепрыгнуть?';
  if (targetMode === 'shieldThrow') return 'В кого бросить щит?';
  if (summon) return 'Призыв: ' + units[summon].name;
  if (actor?.kind === 'miner') return 'Шахтёр работает';
  if (actor?.onslaughtTargetId != null && targets.size) return 'Натиск · повторный удар';
  if (skillOnlyIds.has(actor?.id)) return 'Доступен навык';
  if (actor?.spent) return units[actor.kind].name + ' уже действовал';
  if (actor) return units[actor.kind].name;
  return match.units.some(unit => unit.owner === match.turn && !units[unit.kind].passive)
    ? 'Выбери бойца' : 'Начни с призыва';
}

function movePiece(piece, last, unit, scale, motion) {
  const from = project(last.x + .5, last.y + .5);
  const to = project(unit.x + .5, unit.y + .5);
  const dx = (from[0] - to[0]) * scale;
  const dy = (from[1] - to[1]) * scale;
  const frames = [
    { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-79% + ' + dy + 'px))' },
    { transform: 'translate(-50%, -79%)' },
  ];
  if (motion === 'vault' || motion === 'mountain') {
    frames.splice(1, 0, { transform: 'translate(calc(-50% + ' + dx * .5 + 'px), calc(-79% + ' +
      (dy * .5 - 22 * scale) + 'px))' });
  }
  piece.animate(frames, { duration: motion === 'walk' ? 330 : 500, easing: 'ease-out' });
}

function updatePiece(position, unit, action, scale) {
  const unitId = unit?.id ?? null;
  if (unitId !== position.unitId) {
    position.piece?.remove();
    position.piece = null;
    position.health = null;
    if (unit) {
      const piece = document.createElement('span');
      piece.append(createSprite(unit.kind, unit.owner));
      const health = document.createElement('span');
      health.className = 'piece-health';
      piece.append(health);
      place(piece, position.cell);
      piece.dataset.cell = keyOf(position.cell);
      const screenCell = viewCell(unit);
      piece.style.zIndex = 1 + screenCell.x + screenCell.y;
      objects.append(piece);
      position.piece = piece;
      position.health = health;
    }
    position.unitId = unitId;
  }
  if (unit && position.health) {
    const passive = units[unit.kind].passive;
    const ready = canPlay() && readyFighters().has(unit.id);
    position.piece.className = ['piece', 'p' + unit.owner,
      unit.onWall ? 'on-wall' : '', position.piece.dataset.wallTransition ?? '',
      unit.id === selected ? 'selected' : '',
      unit.owner === match.turn && canPlay() ? 'friendly' : '',
      passive ? 'passive' : '',
      passive && miningPaused(match, unit.owner) ? 'resting' : '',
      ready ? 'ready' : '',
      ready && skillOnlyIds.has(unit.id) ? 'skill-only' : '',
      unit.spent && unit.owner === match.turn && canPlay() ? 'spent' : '',
      unit.shield > 0 ? 'shielded' : '',
      action?.marker === 'attack' ? 'attackable' : ''].join(' ');
    position.health.style.setProperty('--health', unit.hp / units[unit.kind].hp);
    position.health.dataset.full = unit.hp === units[unit.kind].hp;
    const last = drawnUnits.get(unit.id);
    if (unit.kind === 'guard') {
      position.piece.firstElementChild.dataset.broken = String(!unit.woodenShield);
      position.piece.classList.toggle('wooden-shield', !!unit.woodenShield);
    }
    if (scale === 0) return;
    if (!last) {
      if (drawnMatch && drawnMatch !== match) {
        position.piece.animate([
          { transform: 'translate(-50%, -89%) scale(.74)', opacity: .2 },
          { transform: 'translate(-50%, -80%) scale(1.08)', opacity: 1, offset: .68 },
          { transform: 'translate(-50%, -79%)', opacity: 1 },
        ], { duration: 280, easing: 'ease-out' });
      }
      return;
    }
    const sprite = position.piece.firstElementChild;
    const cue = match.combatCue?.actorId === unit.id && match.combatCue.seq !== drawnMatch?.combatCue?.seq
      ? match.combatCue : null;
    const changedHeight = Boolean(unit.onWall) !== Boolean(last.onWall);
    if (changedHeight) {
      const piece = position.piece;
      const transition = unit.onWall ? 'wall-ascent' : 'wall-descent';
      piece.dataset.wallTransition = transition;
      piece.classList.add(transition);
      setTimeout(() => {
        if (piece.dataset.wallTransition === transition) delete piece.dataset.wallTransition;
        piece.classList.remove(transition);
      }, 350);
    }
    if (unit.hp < last.hp) {
      sprite.animate([{ filter: 'brightness(1.75)' }, { filter: 'brightness(1)' }],
        { duration: 180, easing: 'ease-out' });
    }
    if (distance(last, unit) > 0) {
      const motion = ['bridge', 'mountain', 'vault'].includes(cue?.kind) ? cue.kind : 'walk';
      movePiece(position.piece, last, unit, scale, motion);
      animateSprite(sprite, motion, cue);
    } else if (changedHeight) {
      animateSprite(sprite, 'walk');
    } else if (cue || (unit.kind === 'miner' && unit.worked > last.worked)) {
      if (unit.kind === 'guard') {
        if (cue.kind !== 'shieldThrow') animateSprite(sprite, cue.kind, cue);
        if (cue.kind === 'lunge' || cue.kind === 'bash') {
          const [x, y] = project(cue.from.x, cue.from.y);
          const [tx, ty] = project(cue.to.x, cue.to.y);
          const reach = (cue.kind === 'bash' ? .27 : distance(cue.from, cue.to) === 1 ? .45 : .68) *
            objects.clientWidth / view.width;
          sprite.animate([
            {translate:'0 0'}, {translate:'0 0',offset:.2},
            {translate:(tx-x)*reach+'px '+(ty-y)*reach+'px',offset:.51},
            {translate:'0 0'},
          ], {duration:440,easing:'ease-in-out'});
        }
      }
      else if (unit.kind !== 'spear') animateSprite(sprite, 'attack');
      else if (cue?.kind === 'spear') animateSprite(sprite, distance(cue.from, cue.to) > 1 ? 'throw' : 'thrust', cue);
    }
  }
}


let fallenKey = '';
function drawHelmets() {
  const helmets = match.helmets ?? [];
  const key = helmets.map(cell => keyOf(viewCell(cell))).join(',');
  if (key === fallenKey) return;
  fallenKey = key;
  objects.querySelectorAll('.fallen-helm').forEach(item => item.remove());
  for (const cell of helmets) {
    const item = document.createElement('span');
    item.className = 'fallen-helm';
    item.setAttribute('aria-hidden', 'true');
    place(item, cell);
    objects.prepend(item);
  }
}

function drawTerrain(postOwners) {
  if (gameScreen.hidden) return;
  drawHelmets();
  const expanded = [0, 1].map(owner => Boolean(estate(match, owner).expanded));
  const occupied = match.winner === null ? visibleBarracks(match, room?.player ?? match.turn) : [];
  const key = (match.terrain ? room?.code ?? match.seed : 'fixed') + ':' +
    match.walls.map(hp => hp > 0).join() + ':' + match.ore.map(keyOf).join() + ':' + postOwners.join() + ':' + expanded.join() + ':' + occupied.map(keyOf).join();
  if (key === terrainKey) return;
  paintMap(landscape, match.walls, match.ore, match.terrain && visibleTerrain(match.terrain), postOwners, expanded, occupied, wallFront);
  terrainKey = key;
}

function resultSummary() {
  if (match.resultReason === 'surrender') return 'Соперник сдался.';
  if (match.resultReason === 'timeout') return 'Соперник пропустил три хода подряд.';
  if (match.resultReason === 'round-limit') return match.winner === 'draw' ? 'Равный счёт по контролю поля.' : 'Победа по итогам осады.';
  return 'Трон удержан три хода.';
}

function announceTurn(player) {
  clearTimeout(handoffTimer);
  playSound('turn');
  handoff.dataset.player = player;
  handoffText.textContent = room ? (room.player === player ? 'Твой ход' : 'Ход друга') : player === 0 ? 'Ход синих' : 'Ход красных';
  handoff.hidden = false;
  if (!reducedMotion.matches) handoff.animate([{ opacity: 0, translate: '0 -6px' }, { opacity: 1, translate: '0 0' }], { duration: 200 });
  handoffTimer = setTimeout(() => { handoff.hidden = true; }, 1750);
}

// The server resolves the strike immediately. Keep the previous board visible
// until the disc reaches the target, including for repeated room snapshots.
function render(landed = null) {
  const cue = match.combatCue;
  if (shieldFlight) {
    if (!gameScreen.hidden && shieldFlight.previous === drawnMatch && cue?.seq === shieldFlight.seq) return;
    clearTimeout(shieldFlight.timer);
    shieldFlight = null;
  }
  const shieldLanded = landed === cue && cue?.kind === 'shieldThrow';
  if (!shieldLanded && drawnMatch && !gameScreen.hidden && !reducedMotion.matches &&
      cue?.kind === 'shieldThrow' && cue.seq !== drawnMatch.combatCue?.seq) {
    const sprite = cells[keyOf(cue.from)].piece?.firstElementChild;
    if (sprite) {
      const flight = { previous: drawnMatch, seq: cue.seq };
      const impact = () => {
        if (flight !== shieldFlight) return;
        clearTimeout(flight.timer);
        shieldFlight = null;
        render(match.combatCue);
      };
      const delay = playSpellArt(effects, cue, [], impact);
      if (delay) {
        shieldFlight = flight;
        animateSprite(sprite, cue.kind, cue);
        flight.timer = setTimeout(impact, delay + 100);
        return;
      }
    }
  }
  if (techDialog.open) refreshResearch();
  const finished = match.winner !== null;
  const player = match.turn;
  const resourceOwner = room?.player ?? player;
  const deck = deckFor(match, resourceOwner);
  const canAct = canPlay();
  const newTurn = drawnMatch && drawnMatch !== match && drawnMatch.turnNumber !== match.turnNumber;
  if (!startScreen.hidden) {
    startNew.hidden = Boolean(room || staticDemo || !localStarted || finished);
    startStatus.textContent = startNew.hidden ? startIntro
      : 'Раунд ' + roundNumber(match) + ' · ' + (match.pendingCounterattack
        ? 'Ответный удар · ' + playerNames[match.pendingCounterattack.owner]
        : player === 0 ? 'Ход синих' : 'Ход красных') + (persisted ? '' : ' · Только до закрытия игры');
  }
  startPlayLabel.textContent = staticDemo ? 'Пройти обучение' : room ? 'К полю боя'
    : finished ? 'Новый матч' : localStarted ? 'Продолжить матч' : 'Играть на одном экране';
  const inspected = match.units.find(unit => unit.id === selected);
  const actor = canAct && inspected?.owner === player ? inspected : null;
  const fighters = ownFighters();
  const readyCount = readyFighters().size;
  const guide = describeTurn(match, readyCount, skillOnlyIds.size, training);
  const objective = !training && canAct && !summon && !targetMode && (!inspected || actor?.id === guide.holder?.id)
    ? guide.objective : null;
  siegeLabel.textContent = !training && !finished ? siegeNotice(match) : '';
  siegeLabel.hidden = !siegeLabel.textContent;
  panCoach.hidden = Boolean(training) || roundNumber(match) > 2;
  startTutorial.hidden = Boolean(room);
  tutorialExit.hidden = !training || !finished;
  turnControls.hidden = Boolean(training && finished);
  document.querySelector('#online-menu').hidden = Boolean(training || staticDemo);
  document.querySelector('#deck-menu').hidden = Boolean(training);
  weather.hidden = !match.weather;
  weather.textContent = match.weather ? 'Ветер · шаг на соседнюю клетку' : '';
  const postOwners = [0, 1].map(owner => match.walls[owner] > 0 && owns(match, owner, 'borderArchers'));
  fitBoardCanvases();
  drawTerrain(postOwners);
  status.textContent = training && !finished ? 'Обучение'
    : training && match.resultReason === 'throne' ? 'Обучение пройдено!'
    : finished ? match.winner === 'draw' ? 'Ничья' : playerNames[match.winner] + ' победили!'
    : room?.expired ? 'Комната закрыта'
    : room && !room.connected ? 'Подключение…'
    : room && !room.ready ? (room.localOnly ? 'Локальная игра' : 'Ждём друга')
    : match.pendingCounterattack ? 'Решение о контратаке'
    : room ? (player === room.player ? 'Твой ход' : 'Ход друга')
    : player === 0 ? 'Ход синих' : 'Ход красных';
  if (!gameScreen.hidden && !reducedMotion.matches && (newTurn || (finished && drawnMatch?.winner === null))) {
    turnPanel.animate([{ transform: 'translateY(-5px)', filter: 'brightness(1.35)' },
      { transform: 'translateY(0)', filter: 'brightness(1)' }], { duration: 380, easing: 'ease-out' });
  }
  turnPanel.dataset.player = finished ? match.winner : player;
  if (!gameScreen.hidden && !finished && !training && newTurn) announceTurn(player);
  if (finished || training || gameScreen.hidden) handoff.hidden = true;
  renderMana(match, resourceOwner, summon && Number.isFinite(recruitmentCost(match, summon)) ? recruitmentCost(match, summon) : 0);
  const limit = roundNumber(match) > lastRound ? overtimeLimit : lastRound;
  roundLabel.textContent = 'Раунд ' + roundNumber(match) + ' / ' + limit;
  turnNumber.textContent = 'Ход ' + match.turnNumber + ' / ' + limit * 2;
  actionStatus.textContent = finished ? resultSummary()
    : match.pendingCounterattack ? playerNames[match.pendingCounterattack.owner] + ' решают, ответить ли'
    : room && !canAct ? (!room.connected ? 'Нет связи с сервером'
      : !room.ready && room.localOnly ? 'Только на этом устройстве'
      : !room.ready ? 'Открой «Моя комната», чтобы взять ссылку'
      : onlineBusy ? 'Сохраняем действие' : 'Наблюдаешь за полем')
    : guide.status;
  turnState.dataset.state = canAct ? (fighters.length && !readyCount ? 'spent' : 'ready') : 'wait';
  roomStatus.hidden = !room;
  if (room) roomStatus.textContent = 'Ты играешь за ' + (room.player === 0 ? 'синих' : 'красных');
  factionStats.forEach((element, owner) => {
    const progress = match.holds[1 - owner];
    const capture = match.holds[owner];
    const faction = element.closest('.faction');
    faction.style.setProperty('--wall-hp', match.walls[owner] * 10 + '%');
    faction.dataset.breached = match.walls[owner] <= 0;
    element.textContent = (match.walls[owner] ? 'Стена ' + match.walls[owner] + '/10' : 'Стена разбита') +
      (capture ? ' · Захват ' + capture + '/3' : '');
    throneMarkers[owner].hidden = progress === 0;
    throneMarkers[owner].textContent = progress + '/3';
    faction.dataset.active = !finished && (!room || room.ready) && player === owner;
  });
  end.disabled = !canAct || Boolean(training && !training.summoned);
  end.dataset.ready = !end.disabled && (!guide.orders || Boolean(guide.holder));
  endDetails.dataset.remaining = !end.disabled && !training ? guide.remaining : '';
  cards.closest('.royal-hand').classList.toggle('reserve-empty', !training && (!canAct || !guide.summon));
  endLabel.textContent = finished ? 'Матч окончен' : room && player !== room.player ? 'Ход друга' : 'Завершить ход';
  endTip.textContent = end.disabled ? '' : guide.tip;
  endTip.hidden = end.disabled;
  end.title = end.disabled ? endLabel.textContent : endLabel.textContent + '. ' + endTip.textContent + '.';
  findUnit.hidden = !canAct || !fighters.length || Boolean(training && !training.summoned);
  if (!findUnit.hidden) {
    const next = nextFighter(fighters);
    if (nextPortrait.dataset.kind !== next.kind) {
      nextPortrait.dataset.kind = next.kind;
      nextPortrait.replaceChildren(unitIcon(next.kind));
      findUnit.title = 'Следующий боец · ' + units[next.kind].name + ' · F';
      findUnit.setAttribute('aria-label', findUnit.title);
    }
  }
  cancel.hidden = !inspected && !summon && !targetMode;
  selectionInfo.hidden = !inspected;
  if (inspected) showFighterStats(selectionInfo, match, inspected, resourceOwner);
  for (const [kind, button] of cardButtons) {
    if (kind === 'miner') {
      const rate = minerYield(match, resourceOwner);
      const text = '+' + rate + (rate === 1 ? ' мана' : ' маны') + ' за ход · ' + units.miner.hp + ' HP';
      const role = button.querySelector('.card-role');
      if (role.textContent !== text) {
        role.textContent = text;
      }
    }
    button.hidden = training ? training.summoned || kind !== 'sword' : !deck.cards.includes(kind);
    button.disabled = !canAct || Boolean(training && (training.summoned || kind !== 'sword'));
    const price = resourceOwner === match.turn ? recruitmentCost(match, kind) : units[kind].cost;
    const capped = !Number.isFinite(price);
    button.querySelector('.card-price > span:last-child').textContent = capped ? '–' : price;
    button.classList.toggle('too-expensive', match.mana[resourceOwner] < price);
    button.classList.toggle('at-limit', capped || kind === 'miner' && (minerCount(match, resourceOwner) >= capacity(match, resourceOwner) || miningPaused(match, resourceOwner)));
    const slot = deck.cards.indexOf(kind) + 1;
    const shortage = price - match.mana[resourceOwner];
    const availability = capped ? ' · лимит призыва' : shortage > 0 ? ' · не хватает маны: ' + shortage
      : button.classList.contains('at-limit') ? ' · все рабочие места заняты' : '';
    button.dataset.slot = slot;
    button.querySelector('kbd').textContent = slot;
    if (slot) button.setAttribute('aria-keyshortcuts', String(slot));
    else button.removeAttribute('aria-keyshortcuts');
    const label = units[kind].name + ' · мана ' + (capped ? '–' : price) + ' · ' + profiles[kind].rarity +
      ' редкость · ' + button.querySelector('.card-role').textContent + availability;
    button.setAttribute('aria-label', label);
    button.title = label + ' · клавиша ' + slot;
    button.setAttribute('aria-pressed', summon === kind);
  }
  const lineup = deck.cards.join(',');
  if (shownCards !== lineup) {
    cards.append(...deck.cards.map(kind => cardButtons.get(kind)));
    if (!gameScreen.hidden && !training) dealCards(deck.cards.map(kind => cardButtons.get(kind)));
    shownCards = lineup;
  }
  cards.style.setProperty('--card-count', deck.cards.length);
  deckTitle.textContent = deck.name;
  deckEditor.render();
  holdings.render();
  skills.hidden = Boolean(training) || !canAct || !actor || units[actor.kind].passive;
  const mayClimb = !skills.hidden && actor.kind === 'bow' && !actor.onWall && postOwners[actor.owner];
  const climbTargets = mayClimb ? listBoardTargets(match, { unitId: actor.id, climb: true }) : null;
  climbButton.hidden = !mayClimb;
  climbButton.disabled = !climbTargets?.size;
  climbButton.setAttribute('aria-pressed', String(targetMode === 'climb'));
  climbButton.title = climbTargets?.size ? 'Выбрать пост для подъёма'
    : actor?.summonedOnTurn === match.turnNumber ? 'Подъём доступен со следующего своего хода'
    : actor?.spent ? 'Подъём расходует действие лучника' : 'Подойди к свободному стрелковому посту';
  if (!skills.hidden) {
    for (const [skill, { button, label, spec }] of skillButtons) {
      button.hidden = spec.kind !== actor.kind;
      const remaining = actor.cooldowns[skill] || 0;
      const active = (skill === 'guard' && actor.guarding) || (skill === 'aim' && actor.aimed && !actor.spent);
      const healRate = spec.fraction ? 100 * spec.fraction * healingFactor(match) : 0;
      const percent = healRate.toLocaleString('ru') + '%';
      const hint = healRate && healingFactor(match) < 1
        ? (skill === 'self' ? 'Лечит себя на ' : 'Лечит соседних союзников на ') + percent + ' максимального здоровья с учётом осады.'
        : spec.hint;
      const name = healRate ? spec.name.split(' · ')[0] + ' · ' + percent : skill === 'splash' && actor.kind === spec.kind ? 'Зелье · ' + points(attackDamage(match, actor, 1, spec.damage)) +
        ' / ' + points(attackDamage(match, actor, 1, spec.edgeDamage)) + ' HP' : spec.name;
      label.textContent = name + (active ? ' · активно' : remaining ? ' · через ' + remaining + ' х.' : '');
      const canVault = skill !== 'vault' || (!remaining && listBoardTargets(match, { unitId: actor.id, skill }).size > 0);
      const cooldown = abilityCooldown(match, actor.owner, skill);
      if (skill === 'shieldThrow' && actor.kind === 'guard') {
        const reason = !actor.woodenShield ? 'Щит разбит' : actor.summonedOnTurn === match.turnNumber ? 'Со следующего хода' : actor.spent ? 'Действие потрачено'
          : remaining ? 'Через ' + remaining + ' х.' : !listBoardTargets(match, { unitId: actor.id, skill }).size ? 'Нет цели' : '';
        label.textContent = spec.name + ' · ' + (reason || points(attackDamage(match, actor, 1, spec.damage)) + ' HP');
        button.disabled = !canUseUnits(match) || Boolean(reason);
        button.title = spec.hint + ' Перезарядка — 3 хода.';
        button.setAttribute('aria-pressed', String(targetMode === skill));
        continue;
      }
      if (skill === 'splash' && (actor.summonedOnTurn === match.turnNumber ||
          (match.splashCaster != null && match.splashCaster !== actor.id))) {
        button.disabled = true;
        button.title = 'Бросок доступен со следующего хода. За ход его применяет только один алхимик.';
        button.setAttribute('aria-pressed', 'false');
        continue;
      }
      button.disabled = !canUseUnits(match) || remaining > 0 || (skill === 'aim' && actor.spent) || (skill === 'splash' && actor.spent && match.splashCaster !== actor.id) || !canVault;
      button.title = skill === 'splash' && actor.spent && match.splashCaster !== actor.id
        ? 'На бросок нужно действие. Подожди до следующего хода.'
        : skill === 'vault' && !remaining && !canVault
        ? actor.summonedOnTurn === match.turnNumber ? 'Доступно со следующего своего хода.' : 'Нет доступной клетки для Перелёта.'
        : hint + (cooldown ? ' Перезарядка — ' + cooldown + (cooldown === 1 ? ' ход.' : ' хода.') : ' Доступно каждый ход.');
      button.setAttribute('aria-pressed', Boolean(spec.range && targetMode === skill));
    }
  }

  showBoardPreview(null);
  pointerKey = null;
  targets = targetMode?.order && canAct ? estateTargets(match, targetMode)
    : training && !summon ? tutorialTargets(match, training.summoned, actor)
    : targetMode === 'climb' ? (climbTargets ?? new Map()) : canAct ? listBoardTargets(match, {
    unitId: actor?.id,
    summonKind: summon,
    skill: abilities[targetMode]?.range ? targetMode : null,
  }) : new Map();
  drawBoardGuide(boardGuide, targets);
  const occupancy = new Map(match.units.map(unit => [keyOf(unit), unit]));
  const moved = match.units.some(unit => {
    const previous = drawnUnits.get(unit.id);
    return previous && distance(previous, unit) > 0;
  });
  const scale = reducedMotion.matches ? 0 : moved ? objects.clientWidth / view.width : 1;
  const deposits = new Set(match.ore.map(keyOf));
  const labels = { wall: 'Стена', post: 'Стрелковый пост', throne: 'Трон', mine: 'Площадка шахтёра',
    hall: 'Тронный зал', ore: 'Руда маны' };
  for (const position of cells) {
    const { cell, button } = position;
    const key = keyOf(cell);
    const unit = occupancy.get(key);
    const ore = deposits.has(key);
    const wall = wallOwner(cell);
    const realm = kingdomOwner(cell);
    const terrain = wall !== null && match.walls[wall] > 0 ? (postOwners[wall] && isWallPost(cell) ? 'post' : 'wall')
      : thrones.some(throne => distance(cell, throne) === 0) ? 'throne'
      : ore ? 'ore'
      : realm !== null && isMine(cell, realm, estate(match, realm).expanded) ? 'mine'
      : isHall(cell) ? 'hall' : '';
    const action = targets.get(key);
    const classes = ['cell'];
    if (terrain) classes.push(terrain);
    if (action) classes.push('target', 'target-' + action.marker);
    if (canAct && unit?.owner === player) classes.push('friendly');
    if (unit && unit.id === selected) classes.push('selected');
    const className = classes.join(' ');
    if (button.className !== className) button.className = className;
    updatePiece(position, unit, action, scale);

    const tile = match.terrain?.[key];
    const building = realm !== null && assetAt(match, cell);
    const conditions = unit && unitCondition(match, unit, resourceOwner);
    const house = realm !== null && barracksAt(match, realm, cell);
    const barracksName = house && (realm === resourceOwner ? 'Казарма · в укрытии ' + house.reserve.length + '/2' : house.revealed && 'Казарма противника');
    const subject = unit ? units[unit.kind].name + ' · ' + playerNames[unit.owner] + ' · ' + points(unit.hp) + ' HP' +
      (unit.owner === player && !units[unit.kind].passive ? (skillOnlyIds.has(unit.id) ? ' · доступен только навык' : readyFighters().has(unit.id) ? ' · может сходить или атаковать' : ' · нет шага или атаки') : '') +
      (conditions ? ' · ' + conditions : '')
      : building ? assetDescription(building)
      : barracksName ? barracksName
      : labels[terrain] ?? terrainNames[tile?.feature];
    const forecast = forecastFor(action);
    const targetName = action?.wall != null ? 'Стена · ' + playerNames[action.wall] : subject;
    const name = action ? [action.garrison ? 'В укрытие' : markers[action.marker], targetName, forecast].filter(Boolean).join(' · ') : subject;
    const tooltip = action ? '' : name || '';
    if (button.title !== tooltip) button.title = tooltip;
    if (position.piece && position.piece.title !== tooltip) position.piece.title = tooltip;
    const label = (name || 'Пустое место') + ', ' + (cell.x + 1) + ' × ' + (cell.y + 1);
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
  }
  if (!gameScreen.hidden) {
    updateHonours?.(drawnMatch, match, room?.player, Boolean(training));
    animateBattleChanges(effects, drawnMatch, match, drawnUnits, place, createSprite, reducedMotion.matches, shieldLanded);
  }
  drawnUnits = new Map(match.units.map(unit => [unit.id, unit]));
  drawnMatch = match;
  const lesson = training && tutorialPrompt(match, training.summoned, actor, summon);
  const idle = !training && canAct && !inspected && !summon && !targetMode;
  const prompt = objective ?? (idle ? guide.idle : null);
  const event = canAct ? note?.text : null;
  // Targeting errors and combat outcomes must survive deselection (including a dead attacker).
  const instruction = lesson?.hint ?? prompt?.hint;
  message.textContent = note?.error && event ? event
    : event && !lesson && instruction ? event + ' ' + instruction
    : instruction ?? event ?? getHint(actor);
  message.classList.toggle('error', canAct && Boolean(note?.error));
  commandTitle.textContent = lesson?.title ?? (inspected && !actor
    ? units[inspected.kind].name + ' · ' + playerNames[inspected.owner] : prompt?.title ?? actionTitle(actor));
  commandTitle.closest('.command-box').dataset.context = inspected || summon || training || note || finished || objective
    ? 'active' : 'quiet';
  renderTutorialLayout(training, match, targets);
  renderCounterattack();
  renderMatchResult(match, training, room);
}

window.addEventListener('keydown', event => {
  if (gameScreen.hidden || document.querySelector('dialog[open]') ||
      event.ctrlKey || event.altKey || event.metaKey) return;
  if (/^[1-4]$/.test(event.key)) {
    const kind = deckFor(match, match.turn).cards[Number(event.key) - 1];
    if (kind) selectCard(kind);
  }
  if (event.code === 'KeyF' && !findUnit.hidden && !event.repeat) findUnit.click();
  if (event.key === 'Escape' && !event.repeat && match.winner === null) {
    event.preventDefault();
    if (targetMode) {
      targetMode = null;
      note = null;
      render();
    } else if (summon || selected !== null) {
      clearSelection();
    } else openPause();
  }
});
cancel.addEventListener('click', clearSelection);
end.addEventListener('click', () => {
  if (!canPlay()) return;
  const unusedAction = !training && turnWarning.checked ? skippedAction(match) : null;
  if (!unusedAction) {
    send({ type: 'end' });
    return;
  }
  const holder = unitAt(match, thrones[1 - match.turn]);
  const capturing = holder?.owner === match.turn;
  document.querySelector('#skip-title').textContent = capturing ? 'Продолжить захват трона?' : 'Передать ход без действий?';
  skipText.textContent = capturing
    ? 'Бойцы ещё могут действовать. Если передашь ход, удержание станет ' + (match.holds[match.turn] + 1) + '/3.'
    : unusedAction + ' Передать ход?';
  skipDialog.showModal();
});
document.querySelector('#return-turn').addEventListener('click', () => skipDialog.close());
document.querySelector('#skip-turn').addEventListener('click', () => {
  skipDialog.close();
  send({ type: 'end' });
});
const roomClient = staticDemo ? null : initRooms(updateRoom, { onPlay: showMatch });
if (staticDemo && location.hash === '#tutorial') showTutorial();
else render();
