// Deterministic bot matchups. Use the game's command validator, no direct damage or resource edits.
// node tools/balance-arena.mjs results.json 6 economy 6  (or base / finals / paired).
import { capacity, miningPaused, estate, expansionClear } from '../src/game/infrastructure.js';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { cached, fingerprint, report, save } from './arena-report.mjs';
const options = process.argv.slice(5).filter(arg => arg.startsWith('--'));
const option = key => options.find(arg => arg.startsWith('--' + key + '='))?.split('=')[1];
const offset = Number(option('offset') ?? 0);
const focus = option('focus');
const policy = option('policy') ?? 'atk';
const stall = process.argv[4] === 'stall';
const roster = process.argv[4] === 'roster';
import {
  applyCommand, advanceSimulation,
  createMatch,
  listBoardTargets,
  roundNumber,
  contestedSummon,
} from '../src/game/match.js';
import { recruitmentCost } from '../src/game/siege.js';
import { technologies } from '../src/game/research.js';
import { distance as d, thrones, canSummonAt, wallBlocksShot } from '../src/map/board.js';
import { units } from '../src/data/units.js';

const plans = {
  rush: ['sword'],
  volley: ['bow', 'sword'],
  horde: ['sword'],
  tower: ['bow', 'sword'],
  bunker: ['potion', 'sword', 'bow'],
  alchemy: ['potion', 'sword'],
  guard: ['guard', 'sword'],
  spear: ['spear', 'sword'],
  chip: ['bow', 'sword', 'potion'],
  storm: ['bow', 'sword'],
};
const tech = {
  tower: ['defense', 'borderArchers', 'attack', 'counterattack'],
  bunker: ['defense', 'attack', 'counterattack', 'magic', 'magicReserve'],
  alchemy: ['magic', 'magicReserve', 'recovery', 'attack'],
  storm: ['attack', 'onslaught', 'unstoppable', 'counterattack'],
  chip: ['defense', 'attack', 'counterattack'],
};
const duel = process.argv[4] === 'duel';
const paired = roster || stall || duel || process.argv[4] === 'paired';
const economy = paired || process.argv[4] === 'economy';
const defenders = ['keep', 'foundry', 'garrison', 'poor', 'sortie'];
const attackers = [
  'classic',
  'siege',
  'vanguard',
  'flank',
  'line',
  'archers',
  'infantry',
  'alchemy',
  'shield',
  'nomine',
  'march',
  'mineless',
  'skirmish',
  'four',
];
const noMiner = ['nomine', 'march', 'mineless', 'skirmish', 'four'];
if (economy) {
  Object.assign(plans, {
    sortie: ['sword', 'bow', 'potion'],
    keep: ['sword', 'bow', 'potion'],
    foundry: ['sword', 'bow', 'potion'],
    poor: ['sword', 'bow', 'potion'],
    garrison: ['guard', 'sword', 'bow'],
    classic: ['sword', 'bow', 'potion'],
    siege: ['sword', 'bow', 'spear'],
    vanguard: ['sword', 'guard', 'spear'],
    flank: ['sword', 'bow', 'spear'],
    line: ['guard', 'bow', 'sword'],
    archers: ['bow', 'guard', 'spear'],
    infantry: ['sword'],
    shield: ['guard'],
    nomine: ['sword', 'bow', 'guard', 'spear'],
    march: ['sword', 'sword', 'bow'],
    mineless: ['potion', 'sword', 'guard', 'spear'],
    skirmish: ['sword'],
    four: ['sword', 'bow', 'potion', 'guard'],
  });
  for (const k of defenders)
    tech[k] = ['defense', 'attack', 'counterattack', 'onslaught', 'shield2', 'magic', 'magicReserve'];
  for (const k of attackers) if (!tech[k]) tech[k] = tech.storm;
}
// Matched rotations. The two sides in each comparison have identical combat
// cards, attack research priorities and lane. Only access to mining differs.
if (paired && !roster && !stall) {
  defenders.splice(0, defenders.length, 'sortie', 'foundry');
  attackers.length = 0;
  for (const key of ['classic', 'siege', 'line', 'vanguard', 'infantry', 'archers']) {
    const alt = key + '-free';
    attackers.push(key, alt);
    noMiner.push(alt);
    plans[alt] = plans[key];
    tech[alt] = tech[key];
  }
}
if (roster || stall) {
  for (const key of Object.keys(plans)) delete plans[key];
  defenders.length = attackers.length = 0;
  for (const kind of ['sword','guard','bow','potion','spear']) {
    for (const mining of [true, false]) {
      const id = kind + (mining ? '+' : '-');
      attackers.push(id);
      plans[id] = kind === 'sword' ? [kind] : [kind, 'sword'];
      if (!mining) noMiner.push(id);
      tech[id] = policy === 'def' ? ['defense', 'attack', 'counterattack', 'shield2', 'onslaught'] : tech.storm;
    }
  }
  if (stall) {
    Object.assign(plans, {
      swarm: ['sword'], reload: ['bow','sword'], bunker: ['potion','sword','bow'],
      decoy: ['sword','bow','guard'], sortie: ['sword','bow','potion'],
    });
    defenders.push('swarm','reload','bunker','decoy','sortie');
    for (const id of defenders) tech[id] = tech.foundry;
  }
}
const spawns = thrones.map((home, p) =>
  Array.from({ length: 80 }, (_, i) => ({ x: i % 20, y: Math.floor(i / 20) + 16 * p })).filter(
    (c) => canSummonAt(c, p, 'sword') && c.x > 2,
  ),
);
const execute = process.argv.includes('--snapshot') ? applyCommand : advanceSimulation;

function game(seed, first, a, b) {
  let s = createMatch(seed);
  s.turn = first;
  const styles = [a, b],
    buys = [0, 0],
    stats = {
      seed,
      first,
      a,
      b,
      attempts: 0,
      breaks: 0,
      peak: 0,
      miners: [0, 0],
      breach: [0, 0],
      entry: [0, 0],
      hold: [0, 0],
      firstFight: 0,
    };

  const siege = stall ? { attacker: +defenders.includes(a), pressure: 0, reinforcements: 0, blockade: 0 } : null;
  if (stall) stats.siege = siege;
  let streak = 0;
  const at = (id) => s.units.find((u) => u.id === id);
  function act(command, player = s.turn) {
    const result = execute(s, command, player);
    if (!result.ok) throw Error(JSON.stringify([result.message, command, stats]));
    const before = s;
    s = result.state;
    const turn = roundNumber(before);
    if (stall && command.type === 'summon' && player !== siege.attacker && siege.pressure && command.kind !== 'miner')
      siege.reinforcements++;
    if (command.type === 'attack' || command.skill === 'splash' || command.skill === 'shieldThrow')
      stats.firstFight ||= turn;
    if (command.type === 'summon' && command.kind === 'miner')
      stats.miners[player] = Math.max(
        stats.miners[player],
        s.units.filter((u) => u.owner === player && u.kind === 'miner').length,
      );
    if (command.type === 'move' || command.skill === 'vault') {
      const moved = at(command.id);
      if (moved && (player ? moved.y < 4 : moved.y > 15)) stats.entry[player] ||= turn;
    }
    for (const side of [0, 1]) {
      if (!s.walls[1 - side]) stats.breach[side] ||= turn;
      if (s.holds[side]) stats.hold[side] ||= turn;
    }
    if (s.pendingCounterattack)
      act(
        { type: 'counterattack', seq: s.pendingCounterattack.seq, strike: true },
        s.pendingCounterattack.owner,
      );
  }
  for (let p = 0; p < 2; p++)
    act(
      {
        type: 'deck',
        deckId: 'custom',
        cards: [
          ...new Set([
            ...plans[styles[p]],
            ...(noMiner.includes(styles[p]) ? [] : ['miner']),
            ...(styles[p] === 'flasks' ? ['bow'] : []),
          ]),
        ],
      },
      p,
    );
  while (s.winner === null) {
    const p = s.turn,
      style = styles[p],
      home = thrones[p],
      goal = thrones[1 - p],
      round = roundNumber(s);
    if (stall && p === siege.attacker) {
      if (s.blockade === 1 - p) siege.blockade++;
      const sustained = !s.walls[1 - p] && s.units.filter(u =>
        u.owner === p && u.kind !== 'miner' && (p ? u.y < 10 : u.y >= 10)).length >= 2;
      streak = sustained ? streak + 1 : 0;
      if (streak >= 2 && round <= 32) siege.pressure ||= round;
    }
    const enemies = () => s.units.filter((u) => u.owner !== p);
    const allies = () => s.units.filter((u) => u.owner === p);
    const close = enemies()
      .filter((u) => d(u, home) <= 4)
      .sort((u, v) => d(u, home) - d(v, home))[0];
    const defend =
      (defenders.includes(style) && (style !== 'sortie' || round < 15)) ||
      ['tower', 'bunker'].includes(style) ||
      (style === 'chip' && s.wallDamage[p] > s.wallDamage[1 - p]);
    const spawn = (kind) => {
      const free = (c) => !s.units.some((u) => !d(c, u));
      const quality = (c) =>
        -d(c, goal) * 4 -
        Math.abs(c.x - (['raid', 'flank'].includes(style) ? 3 : 9)) *
          (['raid', 'flank'].includes(style) ? 6 : 1) +
        (close ? 100 - 15 * d(c, close) : 0);
      let cell, best = -Infinity;
      if (kind === 'miner') {
        for (let i = 0; i < capacity(s, p); i++) {
          const c = { x: i % 3, y: i < 3 ? (p ? 16 : 3) : p ? 18 : 1 };
          if (free(c)) { cell = c; break; }
        }
      } else {
        for (const c of spawns[p]) {
          const score = quality(c);
          if (score > best && free(c) && !contestedSummon(s, p, c)) {
            best = score;
            cell = c;
          }
        }
      }
      if (!cell) return false;
      act({ type: 'summon', kind, cell });
      return true;
    };
    const researched = (t) => s.research[p].includes(t);
    const money = () => s.mana[p];
    const expand = ['foundry', 'garrison', 'sortie', 'reload', 'bunker', 'decoy'].includes(style) && economy;
    if (economy && !noMiner.includes(style) && round <= 36) {
      const side = () => estate(s, p);
      const buy = (direction) => act({ type: 'research', direction });
      while (
        !miningPaused(s, p) &&
        money() >= 2 &&
        allies().filter((u) => u.kind === 'miner').length < capacity(s, p) &&
        spawn('miner')
      ) {}
      if (style !== 'poor' && !researched('economy') && money() >= 5) buy('economy');
      if (expand && researched('economy') && !researched('mineExpansion') && money() >= 3) buy('mineExpansion');
      if (
        expand &&
        researched('mineExpansion') &&
        !side().expanded &&
        !side().site &&
        money() >= (side().disrupted ? 5 : 4) &&
        expansionClear(s, p)
      )
        act({ type: 'estate', order: 'expand' });
      if (expand && side().expanded && !researched('teamSpirit') && money() >= 5) buy('teamSpirit');
      const project = tech[style].find((t) => !researched(t));
      if (
        project &&
        (!expand || side().expanded) &&
        money() >= (technologies[project]?.cost ?? 5) + (close ? 3 : 0)
      )
        buy(project);
    } else if (!economy && !['rush', 'volley'].includes(style) && round <= 36) {
      let count = allies().filter((u) => u.kind === 'miner').length;
      while (count < 3 && money() >= 2 && spawn('miner')) count++;
      const project = !researched('economy') ? 'economy' : tech[style]?.find((t) => !researched(t));
      if (project && money() >= (technologies[project]?.cost ?? 5) && (!close || money() >= 9))
        act({ type: 'research', direction: project });
    }
    if (paired && noMiner.includes(style) && round <= 36) {
      const project = tech[style].find((t) => !researched(t));
      if (project && money() >= (technologies[project]?.cost ?? 5) + (close ? 3 : 0))
        act({ type: 'research', direction: project });
    }
    const rotation = plans[style];
    const goalTech = (roster || stall) && !defenders.includes(style) && tech[style].find(t => !researched(t));
    const saveMana = goalTech && policy !== 'auto' && !close && (noMiner.includes(style) || researched('economy')) &&
      money() < (technologies[goalTech]?.cost ?? 5) && round >= 5 && round <= 16 && round % 2 === 1;
    while (
      !saveMana && money() >= 2 &&
      allies().length < (economy ? 30 : 19) &&
      !(expand && !estate(s, p).site && !estate(s, p).expanded && !close)
    ) {
      let kind = rotation[buys[p] % rotation.length];
      if (money() < recruitmentCost(s, kind)) {
        if (!close || !rotation.includes('sword')) break;
        kind = 'sword';
      }
      if (money() < recruitmentCost(s, kind) || !spawn(kind)) break;
      buys[p]++;
    }
    stats.peak = Math.max(stats.peak, s.units.length);
    const army = allies()
      .filter((u) => u.kind !== 'miner')
      .sort((l, r) => d(l, goal) - d(r, goal));
    const scout = style === 'decoy' ? army[0]?.id : null;
    for (const { id } of army) {
      if (s.winner !== null) break;
      if (round === 1) break;
      let u = at(id);
      if (!u) continue;
      const skill = (skill, cell) => act({ type: 'ability', skill, id, cell });
      const ready = (k) => !at(id).cooldowns[k];
      const nearby = enemies().filter((e) => d(e, u) <= 4 && !wallBlocksShot(s, u, e));
      if ((roster || stall) && u.kind === 'spear' && !defend && ready('vault') && !nearby.some(e => d(e,u) <= 2)) {
        const jump = [...listBoardTargets(s, {unitId:id, skill:'vault'}).values()]
          .find(t => d(t.command.cell,goal) < d(u,goal));
        if (jump) act(jump.command);
        u = at(id);
        if (!u) continue;
      }
      if (u.kind === 'sword' && ready('guard') && nearby.length) skill('guard');
      if (u.kind === 'bow' && ready('aim') && nearby.length) skill('aim');
      if (u.kind === 'potion') {
        if (ready('self') && u.hp < 4) skill('self');
        if (ready('heal') && allies().some((e) => d(e, u) === 1 && e.hp < units[e.kind].hp)) skill('heal');
        if (u.summonedOnTurn !== s.turnNumber && (!s.splashCaster || s.splashCaster === id))
          for (let i = 0; i < 2 && at(id) && ready('splash'); i++) {
            let best = 0,
              cell;
            const victims = nearby.filter((e) => at(e.id));
            for (const e of victims) {
              const c = {
                x: u.x + Math.max(-3, Math.min(3, e.x - u.x)),
                y: u.y + Math.max(-3, Math.min(3, e.y - u.y)),
              };
              if (wallBlocksShot(s, u, c)) continue;
              const score = victims.reduce((z, v) => z + (d(v, c) <= 1 ? 4 + Number(!d(v, c)) : 0), 0);
              if (score > best) {
                best = score;
                cell = c;
              }
            }
            if (!cell) break;
            skill('splash', cell);
          }
      }
      if (!at(id)) continue;
      if (u.kind === 'guard' && ready('shieldThrow') && nearby.length) {
        const cast = [...listBoardTargets(s, { unitId: id, skill: 'shieldThrow' }).values()].sort(
          (l, r) => l.remaining - r.remaining,
        )[0];
        if (cast) {
          act(cast.command);
          continue;
        }
      }
      if (style === 'tower' && u.kind === 'bow' && !u.onWall && researched('borderArchers')) {
        const post = listBoardTargets(s, { unitId: id, climb: true }).values().next().value;
        if (post) {
          act(post.command);
          continue;
        }
      }

      for (let repeat = 0; repeat < 3; repeat++) {
        u = at(id);
        if (!u || (u.spent && !u.onslaughtTargetId)) break;
        const protect = (defend && scout !== id) || (close && d(u, home) <= 5);
        const dest = protect
          ? (close ?? { x: 9 + (id % 5) - 2, y: p ? 16 : 3 })
          : ['raid', 'flank'].includes(style) && s.walls[1 - p]
            ? { x: 2, y: goal.y }
            : goal;
        const priority = (c) => -10 * d(c, dest) - Math.abs(c.x - dest.x);
        let best = 0,
          cmd;
        for (const z of listBoardTargets(s, { unitId: id }).values()) {
          const c = z.command.cell;
          let score = 0;
          if (z.marker === 'attack') {
            score =
              z.wall != null
                ? style === 'chip'
                  ? 600
                  : 220
                : 250 + (!z.remaining ? 120 : 0) + z.damage + (!d(c, home) ? 500 : 0);
          } else if (d(u, goal) && !u.onWall) {
            score = !d(c, goal) ? 900 : priority(c) - priority(u);
            if (defend && scout !== id && d(c, home) > 4) score = -1;
          }
          if (score > best) {
            best = score;
            cmd = z.command;
          }
        }
        if (!cmd) break;
        act(cmd);
      }
    }
    stats.breaks += Number(s.holds[1 - p] === 0 && stats.previousHold > 0);
    if (s.winner === null) act({ type: 'end' });
    stats.previousHold = s.holds[p];
    if (s.holds[p] === 1) stats.attempts++;

    if (s.turnNumber > 84) throw Error('turn overflow');
  }
  delete stats.previousHold;
  return {
    ...stats,
    round: roundNumber(s),
    winner: s.winner,
    reason: s.resultReason,
    holds: s.holds,
    territory: s.territory,
    damage: s.wallDamage,
  };
}

const finals = process.argv[4] === 'finals';
if (finals) {
  Object.assign(plans, {
    flasks: ['potion'],
    heavy: ['potion', 'potion', 'guard'],
    flood: ['potion', 'potion', 'sword'],
    raid: ['potion', 'sword'],
  });
  for (const key of ['flasks', 'heavy', 'flood', 'raid']) tech[key] = tech.alchemy;
  const shortlist = ['flasks', 'heavy', 'flood', 'alchemy', 'chip', 'storm', 'bunker', 'raid'];
  for (const k of Object.keys(plans)) if (!shortlist.includes(k)) delete plans[k];
}
if (isMainThread) {
  const [file, n, filter = 'base', count = String(Math.max(1, Math.min(8, availableParallelism() - 1)))] =
    process.argv.slice(2).filter(arg => !arg.startsWith('--'));
  const started = performance.now();
  if (
    !file ||
    !['base', 'finals', 'paired', 'economy', 'duel', 'roster', 'stall'].includes(filter) ||
    !['auto','def','atk'].includes(policy) || !Number.isSafeInteger(offset) || offset < 0 ||
    options.some(arg => !/^--(snapshot|reuse|offset=\d+|focus=[\w+-]+|policy=\w+)$/.test(arg)) ||
    ![n, count].every((v) => Number.isSafeInteger(+v) && +v > 0) ||
    +count > 32
  ) {
    throw Error(
      'Usage: node tools/balance-arena.mjs file.json mapCount base|finals|economy|paired|duel|roster|stall [workers 1..32] [--offset=N --focus=ID --policy=atk|def|auto --reuse --snapshot]',
    );
  }
  const names = Object.keys(plans).filter((k) => units[plans[k][0]]);
  const key = options.includes('--reuse') ? fingerprint([n, filter, options]) : null;
  function finish(rows, reused) {
    console.log(JSON.stringify({...report(rows), reused, seconds: +((performance.now()-started)/1000).toFixed(3)}));
  }
  const existing = cached(file, key);
  if (existing) { finish(existing, true); process.exit(0); }
  const jobs = [];
  for (const [i, a] of names.entries())
    for (const b of names.slice(i)) {
      if (
        (focus && a !== focus && b !== focus) ||
        (duel && b !== a + '-free') ||
        (!duel && !roster && economy &&
        !((attackers.includes(a) && defenders.includes(b)) || (attackers.includes(b) && defenders.includes(a))))
      )
        continue;
      for (let j = 1; j <= Number(n); j++)
        for (const first of [0, 1]) {
          const seed = finals ? 7919 * (offset + j) + 187233 : 1703 * (offset + j);
          jobs.push([seed, first, a, b]);
          if (a !== b) jobs.push([seed, first, b, a]);
        }
    }
  if (!jobs.length) throw Error('No matching games. Available strategies: ' + names.join(', '));
  let index = 0;
  const rows = [];
  for (let i = 0; i < Math.min(Number(count), Math.ceil(jobs.length / 4)); i++) {
    const w = new Worker(new URL(import.meta.url), { workerData: true, argv: process.argv.slice(2) });
    const send = () => {
      if (index >= jobs.length) w.postMessage(null);
      else w.postMessage(jobs.slice(index, (index += 4)));
    };
    w.on('message', (batch) => {
      rows.push(...batch);
      if (rows.length % 1000 === 0) console.log(rows.length, jobs.length);
      if (rows.length === jobs.length) {
        rows.sort(
          (a, b) => a.seed - b.seed || a.first - b.first || a.a.localeCompare(b.a) || a.b.localeCompare(b.b),
        );
        save(file, key, rows);
        finish(rows, false);
      }
      send();
    });
    send();
  }
} else
  parentPort.on('message', (batch) =>
    batch ? parentPort.postMessage(batch.map((args) => game(...args))) : parentPort.close(),
  );
