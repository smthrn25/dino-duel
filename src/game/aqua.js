// 水生階段的純邏輯（不碰畫面）：吃比自己小很多的（碰到就吃）＋自動咬附近的；大的會咬你
// 長到 AQUA.bossAt 出現滄龍；打倒後暫停，4 選 1 水生特徵 → 上岸（存檔由畫面層處理）
import { AQUA, SEA_CREATURES, MOSASAUR, AQUA_TRAITS } from '../data/stages.js';
import { createRng } from './rng.js';

const TAU = Math.PI * 2;
const grow = (r, area) => Math.sqrt(r * r + area);

export function createAquaRun(genome, seed = 1) {
  const cell = genome.cellTraits || {};
  const run = {
    kind: 'aqua', rng: createRng(seed), time: 0, over: false, won: false, paused: null, events: [],
    cell,
    player: {
      x: 0, z: 0, r: AQUA.startR, facing: 0, moving: false, hp: AQUA.hp, maxHp: AQUA.hp, iframes: 0, biteCd: 0.3,
      thorns: cell.spikeShell ? AQUA.spikeThorns : 0, regen: cell.chloroplast ? AQUA.chloroRegen : 0,
      eatEdge: cell.sucker ? AQUA.suckerEdge : AQUA.eatEdge,
    },
    creatures: [], boss: null, eaten: 0, nextId: 1, spawnAcc: 0,
  };
  for (let i = 0; i < AQUA.maxCreatures * 0.8; i++) run.creatures.push(spawnCreature(run, true));
  return run;
}

export const aquaProgress = (run) => Math.min(1, (run.player.r - AQUA.startR) / (AQUA.bossAt - AQUA.startR));
export function aquaSpeed(run) {
  return AQUA.speed * (AQUA.startR / run.player.r) ** AQUA.slowExp * (run.cell.flagellum ? 1 + AQUA.flagellum : 1);
}
const biteDmg = (run) => AQUA.bite.dmg * (run.player.r / AQUA.startR);

function pickKind(run) {
  const entries = Object.entries(SEA_CREATURES);
  let t = run.rng() * entries.reduce((a, [, c]) => a + c.weight, 0);
  for (const [k, c] of entries) { t -= c.weight; if (t <= 0) return k; }
  return entries[0][0];
}

function spawnCreature(run, anywhere) {
  const p = run.player, rng = run.rng, kind = pickKind(run), def = SEA_CREATURES[kind];
  let x = 0, z = 0;
  for (let i = 0; i < 20; i++) {
    const a = rng() * TAU;
    const d = anywhere ? 6 + rng() * (AQUA.radius - 7) : AQUA.spawnMin + rng() * (AQUA.spawnMax - AQUA.spawnMin);
    x = (anywhere ? 0 : p.x) + Math.cos(a) * d; z = (anywhere ? 0 : p.z) + Math.sin(a) * d;
    if (Math.hypot(x, z) < AQUA.radius - 1 && Math.hypot(x - p.x, z - p.z) > 6) break;
  }
  return { id: run.nextId++, kind, x, z, r: def.r, hp: def.hp, maxHp: def.hp, vx: 0, vz: 0, wt: 0, hitCd: 0, flash: 0, facing: rng() * TAU, angry: false };
}

export function stepAqua(run, input, dt) {
  run.events = [];
  if (run.over || run.paused) return run;
  run.time += dt;
  const p = run.player;
  p.iframes = Math.max(0, p.iframes - dt);
  if (p.regen) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);

  const mx = input?.mx || 0, mz = input?.mz || 0, mag = Math.min(1, Math.hypot(mx, mz));
  p.moving = mag > 0.12;
  if (p.moving) {
    const sp = aquaSpeed(run) * mag, l = Math.hypot(mx, mz);
    p.x += (mx / l) * sp * dt; p.z += (mz / l) * sp * dt;
    p.facing = Math.atan2(mz, mx);
  }
  if (run.shore && Math.abs(p.x) < AQUA.shoreHalf && p.z > 0) { // 上岸模式：南邊開口可以游出去
    const max = AQUA.radius + 8;
    if (p.z > max) p.z = max;
    if (p.z > AQUA.radius + 2 && !run.reachedShore) { run.reachedShore = true; run.events.push({ type: 'reachShore', x: p.x, z: p.z }); }
  } else confine(p, p.r);

  // 自動咬：最近、在嘴邊的生物（或滄龍）
  p.biteCd -= dt;
  if (p.biteCd <= 0) {
    const targets = run.boss ? [...run.creatures, run.boss] : run.creatures;
    let best = null, bd = Infinity;
    for (const c of targets) { const d = Math.hypot(c.x - p.x, c.z - p.z) - c.r - p.r; if (d < AQUA.bite.reach && d < bd) { bd = d; best = c; } }
    if (best) {
      p.biteCd = AQUA.bite.cd;
      p.facing = Math.atan2(best.z - p.z, best.x - p.x);
      run.events.push({ type: 'bite', x: best.x, z: best.z });
      hit(run, best, biteDmg(run));
    }
  }

  // 生物
  for (const c of run.creatures) {
    const def = SEA_CREATURES[c.kind];
    c.flash = Math.max(0, c.flash - dt); c.hitCd = Math.max(0, c.hitCd - dt);
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 0.001;
    const edible = c.r <= p.r * p.eatEdge, bigger = c.r > p.r;
    let tx = 0, tz = 0, sp = def.speed;
    if ((def.behavior === 'hunt' || c.angry) && bigger && d < 9) { tx = dx / d; tz = dz / d; }
    else if ((def.behavior === 'flee' || (edible && c.angry)) && d < 5) { tx = -dx / d; tz = -dz / d; sp *= def.behavior === 'flee' ? 1 : 0.8; } // 古魚天生會逃；其他的被咬過才逃
    else {
      c.wt -= dt;
      if (c.wt <= 0) { const a = run.rng() * TAU; c.vx = Math.cos(a); c.vz = Math.sin(a); c.wt = 1.5 + run.rng() * 3; }
      tx = c.vx; tz = c.vz; sp *= 0.4;
    }
    c.x += tx * sp * dt; c.z += tz * sp * dt;
    if (tx || tz) c.facing = Math.atan2(tz, tx);
    confine(c, c.r);
    if (d < c.r + p.r) {
      if (edible) { eat(run, c); continue; }
      if (def.dmg && c.hitCd <= 0) { c.hitCd = 0.8; hurt(run, def.dmg * (bigger ? 1 : 0.5), c); }
    }
  }
  run.creatures = run.creatures.filter((c) => !c.dead && Math.hypot(c.x - p.x, c.z - p.z) < AQUA.spawnMax + 12);
  run.spawnAcc += dt * 3;
  while (run.spawnAcc >= 1) { run.spawnAcc -= 1; if (run.creatures.length < AQUA.maxCreatures) run.creatures.push(spawnCreature(run, false)); }

  // 滄龍
  if (!run.boss && !run.won && p.r >= AQUA.bossAt) spawnBoss(run);
  if (run.boss) updateBoss(run, dt);

  if (p.hp <= 0 && !run.over) { run.over = true; run.events.push({ type: 'aquaDeath', x: p.x, z: p.z }); }
  return run;
}

// 打倒滄龍、選完水生特徵後：南邊出現沙灘，游過去就上岸（大的生物都散開，不會再咬你）
export function startShore(run) {
  run.paused = null;
  run.shore = true;
  run.creatures = run.creatures.filter((c) => c.r <= run.player.r * run.player.eatEdge);
  run.spawnAcc = -1e9;
}

function eat(run, c) {
  c.dead = true;
  run.player.r = grow(run.player.r, c.r * c.r * AQUA.eatGain);
  run.player.hp = Math.min(run.player.maxHp, run.player.hp + AQUA.eatHeal);
  run.eaten++;
  run.events.push({ type: 'eat', x: c.x, z: c.z, kind: c.kind });
}

function hit(run, c, dmg) {
  if (c.dead) return;
  c.hp -= dmg; c.flash = 0.12;
  run.events.push({ type: 'hit', x: c.x, z: c.z, dmg: Math.round(dmg), boss: !!c.boss });
  if (c.boss) { if (c.hp <= 0) bossDown(run); return; }
  c.angry = true;
  if (c.hp <= 0) eat(run, c); // 咬死也吃掉
}

function hurt(run, dmg, src) {
  const p = run.player;
  if (p.iframes > 0 || run.over) return;
  p.hp -= dmg; p.iframes = AQUA.hurtIframes;
  run.events.push({ type: 'hurt', x: p.x, z: p.z, dmg: Math.round(dmg), boss: !!src?.boss });
  if (p.thorns && src && !src.dead) hit(run, src, p.thorns); // 刺殼反傷
}

function spawnBoss(run) {
  const p = run.player, a = run.rng() * TAU, d = 16;
  run.boss = { boss: true, name: MOSASAUR.name, x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: MOSASAUR.r, hp: MOSASAUR.hp, maxHp: MOSASAUR.hp,
    facing: a + Math.PI, state: 'swim', stateT: 0, lungeCd: 2.5, hitCd: 0, flash: 0, dir: 0 };
  confine(run.boss, run.boss.r);
  run.events.push({ type: 'bossSpawn', name: MOSASAUR.name, x: run.boss.x, z: run.boss.z });
}

function updateBoss(run, dt) {
  const b = run.boss, p = run.player, L = MOSASAUR.lunge;
  b.flash = Math.max(0, b.flash - dt); b.hitCd = Math.max(0, b.hitCd - dt);
  b.stateT += dt;
  const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 0.001;
  if (b.state === 'swim') {
    b.facing = Math.atan2(dz, dx);
    b.x += (dx / d) * MOSASAUR.speed * dt; b.z += (dz / d) * MOSASAUR.speed * dt;
    b.lungeCd -= dt;
    if (b.lungeCd <= 0 && d < 14) { b.state = 'windup'; b.stateT = 0; b.dir = b.facing; run.events.push({ type: 'bossWindup', x: b.x, z: b.z, dir: b.dir, len: L.speed * L.time + b.r }); }
  } else if (b.state === 'windup') {
    if (b.stateT >= L.windup) { b.state = 'lunge'; b.stateT = 0; b.hitPlayer = false; run.events.push({ type: 'bossLunge', x: b.x, z: b.z }); }
  } else if (b.state === 'lunge') {
    b.x += Math.cos(b.dir) * L.speed * dt; b.z += Math.sin(b.dir) * L.speed * dt;
    if (!b.hitPlayer && d < b.r + p.r) { b.hitPlayer = true; hurt(run, L.dmg, b); }
    if (b.stateT >= L.time) { b.state = 'swim'; b.stateT = 0; b.lungeCd = L.every; }
  }
  confine(b, b.r);
  if (b.state !== 'lunge' && d < b.r + p.r && b.hitCd <= 0) { b.hitCd = MOSASAUR.hitCd; hurt(run, MOSASAUR.dmg, b); }
}

function bossDown(run) {
  const b = run.boss;
  run.boss = null; run.won = true;
  run.events.push({ type: 'bossDown', x: b.x, z: b.z, name: b.name });
  run.paused = { type: 'aquaBoss', name: b.name, options: Object.entries(AQUA_TRAITS).map(([id, t]) => ({ id, ...t })) };
}

function confine(o, r) {
  const max = AQUA.radius - r, d = Math.hypot(o.x, o.z);
  if (d > max) { o.x *= max / d; o.z *= max / d; }
}
