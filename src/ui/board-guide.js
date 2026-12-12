import { cellKey, inside } from '../map/board.js';
import { project, view, wallDeckHeight } from './map-art.js';

const styles = {
  summon: { wash: '#a6f3a558', edge: '#c6f8b9', shade: '#365846' },
  move: { wash: '#e5efb024', edge: '#dfebad', shade: '#394934' },
  climb: { wash: '#f2cd831f', edge: '#ffd795', shade: '#675036' },
  vault: { wash: '#70c9c046', edge: '#bce9df', shade: '#3d6667' },
  attack: { wash: '#ce654d38', edge: '#ffae90', shade: '#592a26' },
  splash: { wash: '#bd8ccc26', edge: '#e6bcea', shade: '#4c3450' },
  impact: { wash: '#c7739538', edge: '#ffc1d0', shade: '#502f46' },
};

export function drawBoardGuide(canvas, targets, impact = []) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / view.width, 0, 0, canvas.height / view.height, 0, 0);
  ctx.clearRect(0, 0, view.width, view.height);
  const groups = new Map();
  for (const { marker, command: { cell } } of targets.values()) {
    if (!groups.has(marker)) groups.set(marker, []);
    groups.get(marker).push(cell);
  }
  if (impact.length) groups.set('impact', impact);
  canvas.dataset.summon = groups.has('summon');

  for (const [kind, cells] of groups) {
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
    ctx.lineWidth = kind === 'splash' ? 2.5 : 3.5;
    ctx.stroke();
    ctx.strokeStyle = colors.edge;
    ctx.lineWidth = kind === 'splash' ? 1.1 : 1.7;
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
  }
}
