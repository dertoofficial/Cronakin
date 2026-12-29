import { barracksPlot, houses } from '../game/infrastructure.js';
import { cellKey } from '../map/board.js';
import { view, viewCell } from './map-art.js';
import { createSprite } from './sprites.js';

// Filter before drawing, including on a shared screen. Never put an opposing
// reserve into the DOM, even if the building itself has already been revealed.
export function visibleBarracks(state, viewer) {
  return [0, 1].flatMap(owner => houses(state, owner)
    .filter(h => owner === viewer || h.revealed)
    .map(h => ({ x: h.x, y: h.y, owner, reserve: owner === viewer ? h.reserve : null })));
}

export function createBarracksLayer(place) {
  const layer = document.querySelector('#barracks-layer');
  const drawn = new Map();
  let preview;
  function position(node, tower) {
    const { x, y, width, height } = barracksPlot(tower);
    place(node, { x: x + (width - 1) / 2, y: y + (height - 1) / 2 });
    node.style.zIndex = viewCell(tower).x;
  }
  function build(tower, open) {
    const node = document.createElement('span');
    node.className = 'timber-hall ' + (open ? 'cutaway' : 'roofed');
    node.dataset.side = tower.owner;
    node.style.width = (200 / view.width * 100) + '%';
    const light = document.createElement('i');
    light.className = 'hall-light';
    node.append(light);
    position(node, tower);
    layer.append(node);
    return node;
  }
  function render(state, viewer) {
    const current = visibleBarracks(state, viewer);
    const seen = new Set();
    for (const tower of current) {
      const { owner, reserve } = tower;
      const key = cellKey(tower) + (reserve ? ':open' : ':closed');
      seen.add(key);
      let node = drawn.get(key);
      if (!node) {
        node = build(tower, Boolean(reserve));
        drawn.set(key, node);
      }
      position(node, tower);
      if (!reserve) continue;
      for (let slot = 0; slot < 2; slot++) {
        const old = node.querySelector('[data-slot="' + slot + '"]');
        const member = reserve[slot];
        if (old && old.firstChild.dataset.kind === member?.kind) continue;
        old?.remove();
        if (!member) continue;
        const guard = document.createElement('span');
        guard.className = 'hall-guard';
        guard.dataset.slot = slot;
        guard.append(createSprite(member.kind, owner));
        node.append(guard);
      }
    }
    for (const [key, node] of drawn) {
      if (seen.has(key)) continue;
      node.remove();
      drawn.delete(key);
    }
  }
  function ghost(cell, owner) {
    if (!cell) {
      preview?.remove();
      preview = null;
      return;
    }
    if (!preview) {
      preview = build({ ...cell, owner }, true);
      preview.classList.add('ghost');
    }
    position(preview, cell);
  }
  return { render, ghost };
}
