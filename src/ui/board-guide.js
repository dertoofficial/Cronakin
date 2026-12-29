import { cellKey, inside } from '../map/board.js';
import { project, view, wallDeckHeight } from './map-art.js';

const styles = {
  summon: { wash: '#81ed8672', edge: '#d2ffae', shade: '#23573f' },
  garrison: { wash: '#ffbd502e', edge: '#ffe8a6', shade: '#703e24' },
  move: { wash: '#eeff9b5c', edge: '#ffffc4', shade: '#384631' },
  climb: { wash: '#f2cd8348', edge: '#ffe49e', shade: '#675036' },
  vault: { wash: '#70c9c055', edge: '#cffff4', shade: '#23515a' },
  attack: { wash: '#e23b3680', edge: '#ffbb92', shade: '#791e32' },
  splash: { wash: '#bd8ccc26', edge: '#e6bcea', shade: '#4c3450' },
  impact: { wash: '#c7739538', edge: '#ffc1d0', shade: '#502f46' },
};

export function drawBoardGuide(canvas, targets, impact = []) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / view.width, 0, 0, canvas.height / view.height, 0, 0);
  ctx.clearRect(0, 0, view.width, view.height);
  const scale = Math.max(1, Math.min(1.8, view.width / canvas.width));
  const groups = new Map();
  for (const { marker, command, previewCell, garrison } of targets.values()) {
    const { cell } = command;
    // Adjacent barracks need a dividing edge even if both accept the same order.
    const plot = garrison ?? (command.order === 'barracks' ? cell : null);
    const group = plot ? (garrison ? 'garrison:' : 'summon:') + cellKey(plot) : marker;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(previewCell ?? cell);
  }
  if (impact.length) groups.set('impact', impact);
  canvas.dataset.summon = [...groups.keys()].some(group => group.startsWith('summon'));

  for (const [group, cells] of groups) {
    const kind = group.split(':')[0];
    const colors = styles[kind];
    const keys = new Set(cells.map(cellKey));
    const edges = [];
    ctx.fillStyle = colors.wash;
    for (const { x, y } of cells) {
      const corners = [project(x, y), project(x + 1, y), project(x + 1, y + 1), project(x, y + 1)];
      const neighbors = [{ x, y: y - 1 }, { x: x + 1, y }, { x, y: y + 1 }, { x: x - 1, y }];
      ctx.beginPath();
      ctx.moveTo(...corners[0]);
      for (let i = 1; i < corners.length; i++) ctx.lineTo(...corners[i]);
      ctx.closePath();
      ctx.fill();
      neighbors.forEach((neighbor, side) => {
        if (!inside(neighbor) || !keys.has(cellKey(neighbor))) edges.push([corners[side], corners[(side + 1) % 4]]);
      });
    }
    ctx.beginPath();
    for (const [from, to] of edges) {
      ctx.moveTo(...from);
      ctx.lineTo(...to);
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = colors.shade;
    ctx.lineWidth = (kind === 'splash' ? 2.5 : 3.6) * scale;
    ctx.stroke();
    ctx.strokeStyle = colors.edge;
    ctx.lineWidth = (kind === 'splash' ? 1.1 : 1.9) * scale;
    ctx.stroke();
    if (kind === 'climb') {
      for (const { x, y } of cells) {
        ctx.beginPath();
        ctx.moveTo(...project(x + .08, y + .88, wallDeckHeight));
        ctx.lineTo(...project(x + .88, y + .88, wallDeckHeight));
        ctx.lineTo(...project(x + .88, y + .08, wallDeckHeight));
        ctx.stroke();
      }
    }
    // Keep the centre of a legal step visible over roofs and battlements.
    // Unit targets have their own outline. Mark only undefended wall tiles.
    if (kind === 'move' || kind === 'vault' || kind === 'attack') {
      for (const cell of cells) {
        const siege = kind === 'attack';
        if (siege && targets.get(cellKey(cell)).wall == null && !targets.get(cellKey(cell)).asset) continue;
        const [x, y] = project(cell.x + .5, cell.y + .5);
        const radius = siege || cells.length === 1 ? 8 : 4.2;
        ctx.beginPath();
        ctx.ellipse(x, y, radius, radius * .64, 0, 0, 2 * Math.PI);
        ctx.fillStyle = siege ? '#a22936' : colors.edge;
        ctx.fill();
        ctx.lineWidth = 1.6 * scale;
        ctx.strokeStyle = siege ? '#fff0cd' : colors.shade;
        ctx.stroke();
        if (siege || cells.length === 1) {
          ctx.beginPath();
          ctx.ellipse(x, y, 3.5, 2.2, 0, 0, 2 * Math.PI);
          ctx.fillStyle = ctx.strokeStyle;
          ctx.fill();
        }
      }
    }
  }
}
