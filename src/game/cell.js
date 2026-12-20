// 細胞階段的純邏輯（不碰畫面）：吃比自己小的、躲比自己大的；沒有自動攻擊，只靠走位
// 長到 CELL.goalR 就進化（這局吃到的特殊細胞特徵全部永久帶走）；被吃掉就重來
import { CELL, CELL_TRAITS } from '../data/stages.js';
import { createRng } from './rng.js';

const TAU = Math.PI * 2;
const grow = (r, area) => Math.sqrt(r * r + area);

export function createCellRun(genome, seed = 1) {
  const run = {
    kind: 'cell', rng: createRng(seed), time: 0, over: false, won: false, events: [],
    owned: { ...(genome.cellTraits || {}) },  // 之前就有的（正常流程是空的）
    gained: [],                                 // 這局吃到的特徵
    player: { x: 0, z: 0, r: CELL.startR, facing: 0, moving: false, spikeCd: 0, immune: 0 },
    food: [], cells: [], eaten: 0, nextId: 1,
  };
  for (let i = 0; i < CELL.food; i++) run.food.push(spawnFood(run, true));
  for (let i = 0; i < CELL.npcs; i++) run.cells.push(spawnCell(run, true));
  for (const id of Object.keys(CELL_TRAITS)) if (!run.owned[id]) run.cells.push(spawnTraitCell(run, id));
  return run;
}

export const cellHas = (run, id) => !!(run.owned[id] || run.gained.includes(id));
export const cellProgress = (run) => Math.min(1, (run.player.r - CELL.startR) / (CELL.goalR - CELL.startR));
export function cellSpeed(run) {
  const p = run.player;
  return CELL.speed * (CELL.startR / p.r) ** CELL.slowExp * (cellHas(run, 'flagellum') ? 1 + CELL.flagellum : 1);
}

function randomSpot(run, near) {
  const p = run.player, rng = run.rng;
  for (let i = 0; i < 20; i++) {
    let x, z;
    if (near) { const a = rng() * TAU, d = rng() * (CELL.radius - 1); x = Math.cos(a) * d; z = Math.sin(a) * d; if (Math.hypot(x - p.x, z - p.z) < 5) continue; }
    else { const a = rng() * TAU, d = CELL.spawnMin + rng() * (CELL.spawnMax - CELL.spawnMin); x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d; }
    if (Math.hypot(x, z) < CELL.radius - 1) return { x, z };
  }
  const a = rng() * TAU; return { x: Math.cos(a) * (CELL.radius - 2), z: Math.sin(a) * (CELL.radius - 2) };
}

function spawnFood(run, anywhere) { return { ...randomSpot(run, anywhere), r: CELL.foodR, seed: run.rng() * 10 }; }

function spawnCell(run, anywhere) {
  const p = run.player, rng = run.rng;
  const big = rng() < CELL.bigShare;
  const rel = big ? 1.15 + rng() * (CELL.npcSize[1] - 1.15) : CELL.npcSize[0] + rng() * (0.85 - CELL.npcSize[0]);
  return { id: run.nextId++, ...randomSpot(run, anywhere), r: p.r * rel, vx: 0, vz: 0, wt: 0, stun: 0, hue: rng(), trait: null };
}

function spawnTraitCell(run, id) {
  return { id: run.nextId++, ...randomSpot(run, true), r: run.player.r * CELL.traitCellR, vx: 0, vz: 0, wt: 0, stun: 0, hue: 0, trait: id };
}

const npcSpeed = (c) => CELL.npcSpeed * (CELL.startR / c.r) ** 0.25;

export function stepCell(run, input, dt) {
  run.events = [];
  if (run.over) return run;
  run.time += dt;
  const p = run.player;
  p.spikeCd = Math.max(0, p.spikeCd - dt);
  p.immune = Math.max(0, p.immune - dt);

  // 玩家移動
  const mx = input?.mx || 0, mz = input?.mz || 0, mag = Math.min(1, Math.hypot(mx, mz));
  p.moving = mag > 0.12;
  if (p.moving) {
    const sp = cellSpeed(run) * mag, l = Math.hypot(mx, mz);
    p.x += (mx / l) * sp * dt; p.z += (mz / l) * sp * dt;
    p.facing = Math.atan2(mz, mx);
  }
  confine(p, p.r);
  if (cellHas(run, 'chloroplast')) p.r = grow(p.r, CELL.chloroplast * dt); // 葉綠素：慢慢長大

  // 養分
  const sucker = cellHas(run, 'sucker');
  const reach = (o) => p.r + (sucker ? o.r * CELL.suckerReach : 0);
  run.food = run.food.filter((f) => {
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    if (sucker && d < p.r * CELL.suckerPull + 1) { f.x += ((p.x - f.x) / d) * 6 * dt; f.z += ((p.z - f.z) / d) * 6 * dt; }
    if (d < reach(f)) { p.r = grow(p.r, f.r * f.r * CELL.foodGain); run.events.push({ type: 'eatFood', x: f.x, z: f.z }); return false; }
    return true;
  });
  while (run.food.length < CELL.food) run.food.push(spawnFood(run, false));

  // 其他細胞
  for (const c of run.cells) {
    c.stun = Math.max(0, c.stun - dt);
    c.tired = Math.max(0, (c.tired || 0) - dt);
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 0.001;
    let tx = 0, tz = 0, sp = npcSpeed(c);
    if (c.stun > 0) sp = 0;
    else if (c.trait) { if (d < CELL.fleeRange + 2) { tx = -dx / d; tz = -dz / d; sp = CELL.traitCellSpeed * (CELL.startR / Math.max(c.r, 0.3)) ** 0.15; } }
    else if (c.r > p.r * CELL.edge && d < CELL.chaseRange && (c.tired || 0) <= 0) { // 大的追你（追太久會累）
      tx = dx / d; tz = dz / d;
      c.chase = (c.chase || 0) + dt;
      if (c.chase > CELL.chaseTime) { c.chase = 0; c.tired = CELL.restTime; }
    }
    else if (p.r > c.r * CELL.edge && d < CELL.fleeRange) { tx = -dx / d; tz = -dz / d; sp *= 0.7; } // 小的逃（逃得比你慢）
    if (!tx && !tz) { // 閒晃
      c.wt -= dt;
      if (c.wt <= 0) { const a = run.rng() * TAU; c.vx = Math.cos(a); c.vz = Math.sin(a); c.wt = 1.5 + run.rng() * 2.5; }
      tx = c.vx; tz = c.vz; sp *= 0.35;
    }
    c.x += tx * sp * dt; c.z += tz * sp * dt;
    confine(c, c.r);
    if (c.trait) c.r += (p.r * CELL.traitCellR - c.r) * Math.min(1, dt); // 特殊細胞維持在吃得掉的大小

    // 接觸：誰比較大誰吃
    if (p.r > c.r * CELL.edge && d < reach(c)) {
      c.dead = true;
      p.r = grow(p.r, c.r * c.r * CELL.eatGain);
      run.eaten++;
      run.events.push({ type: 'eatCell', x: c.x, z: c.z, r: c.r, trait: c.trait });
      if (c.trait && !run.gained.includes(c.trait) && !run.owned[c.trait]) {
        run.gained.push(c.trait);
        run.events.push({ type: 'cellTrait', id: c.trait });
      }
    } else if (c.r > p.r * CELL.edge && d < c.r - p.r * 0.4 && p.immune <= 0) {
      if (cellHas(run, 'spikeShell') && p.spikeCd <= 0) { // 刺殼：把大的刺退
        p.spikeCd = CELL.spikeCd; p.immune = 0.6; c.stun = 1.5;
        c.x -= (dx / d) * 2.5; c.z -= (dz / d) * 2.5;
        run.events.push({ type: 'spike', x: p.x, z: p.z });
      } else {
        run.over = true;
        run.events.push({ type: 'cellDeath', x: p.x, z: p.z });
        return run;
      }
    }
  }
  run.cells = run.cells.filter((c) => !c.dead);
  // 太遠的細胞換掉，維持大小分布跟著玩家
  for (const c of run.cells) if (!c.trait && Math.hypot(c.x - p.x, c.z - p.z) > CELL.spawnMax + 8) c.dead = true;
  run.cells = run.cells.filter((c) => !c.dead);
  while (run.cells.filter((c) => !c.trait).length < CELL.npcs) run.cells.push(spawnCell(run, false));

  if (p.r >= CELL.goalR) {
    run.over = true; run.won = true;
    run.events.push({ type: 'cellWin', x: p.x, z: p.z });
  }
  return run;
}

function confine(o, r) {
  const max = CELL.radius - r, d = Math.hypot(o.x, o.z);
  if (d > max) { o.x *= max / d; o.z *= max / d; }
}
