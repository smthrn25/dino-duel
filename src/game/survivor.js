// 割草進化模式的純邏輯（不碰畫面）。畫面層每幀呼叫 stepRun，只讀 run 的資料來畫
// 一局：自動攻擊清小怪 → 撿基因升級（只限這局）→ 每隔一段時間出大王 → 打贏從大王特徵選 1 個「永久吸收」→ 死了結算
import { MAP, PLAYER, WEAPONS, PASSIVES, WEAPON_LEVEL, ENEMIES, WAVES, BOSSES, STAT_CARDS } from '../data/survivor.js';
import { TRAITS, SPECIES_TRAITS, HYBRID_NAMES } from '../data/traits.js';
import { createRng } from './rng.js';

const TAU = Math.PI * 2;
const decaySum = (lvl) => { let s = 0; for (let k = 0; k < lvl; k++) s += 0.7 ** k; return s; };
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;

export function createRun(genome, seed = 1) {
  const run = {
    rng: createRng(seed),
    time: 0, kills: 0, over: false,
    paused: null,            // { type: 'levelup', cards } 或 { type: 'boss', boss, options }
    pendingLevels: 0,
    events: [],
    traits: { ...(genome.traits || {}) }, // 永久特徵（這局中打王吸收也會加進來）
    cards: { maxhp: 0, speed: 0, magnet: 0, might: 0 },
    weapons: {},
    player: { x: 0, z: 0, facing: 0, hp: 0, maxHp: 0, iframes: 0, slow: 0, xp: 0, level: 1, xpNext: PLAYER.xpBase, dash: null, moving: false },
    enemies: [], gems: [],
    boss: null, bossCount: 0, nextBossAt: BOSSES.first,
    spawnAcc: 0, nextId: 1,
  };
  run.weapons.bite = { lvl: 1, cd: 0.5, temp: false };
  for (const [id, w] of Object.entries(WEAPONS)) {
    if (w.trait && run.traits[w.trait]) run.weapons[id] = { lvl: run.traits[w.trait], cd: 1 + run.rng(), temp: false };
  }
  recompute(run, true);
  return run;
}

// 依永久特徵＋這局卡片算出玩家數值
export function recompute(run, fill = false) {
  const p = run.player;
  const lv = (id) => run.traits[id] || 0;
  const pas = (id, key) => (PASSIVES[id]?.[key] || 0) * decaySum(lv(id));
  const oldMax = p.maxHp || 1;
  p.maxHp = Math.round((PLAYER.hp + pas('thickHide', 'hp')) * (1 + 0.15 * run.cards.maxhp));
  p.speed = PLAYER.speed * (1 + pas('strongLegs', 'speed')) * (1 + 0.08 * run.cards.speed);
  p.magnet = PLAYER.magnet * (1 + pas('strongLegs', 'magnet')) * (1 + 0.35 * run.cards.magnet);
  p.armor = Math.min(0.7, pas('frill', 'armor'));
  p.might = 1 + 0.1 * run.cards.might;
  p.dashBonus = 1 + pas('chargeInstinct', 'dashDmg');
  p.dashIframes = lv('chargeInstinct') > 0;
  p.radius = PLAYER.radius;
  p.hp = fill ? p.maxHp : Math.min(p.maxHp, Math.round(p.hp * p.maxHp / oldMax));
}

// 武器目前數值（含等級）
export function weaponStats(id, lvl) {
  const w = WEAPONS[id];
  return {
    ...w,
    dmg: w.dmg * (1 + WEAPON_LEVEL.dmg * (lvl - 1)),
    cd: Math.max(w.cd * 0.35, w.cd * (1 - WEAPON_LEVEL.cd * (lvl - 1))),
    area: w.area ? w.area * (1 + WEAPON_LEVEL.area * (lvl - 1)) : undefined,
    range: w.range ? w.range * (1 + WEAPON_LEVEL.area * 0.5 * (lvl - 1)) : undefined,
  };
}

const allTargets = (run) => (run.boss ? [...run.enemies, run.boss] : run.enemies);

function nearestTarget(run, maxDist) {
  const p = run.player;
  let best = null, bd = maxDist * maxDist;
  for (const e of allTargets(run)) {
    const d = dist2(p, e) - e.radius * e.radius;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

// ---- 主迴圈 ----
export function stepRun(run, input, dt) {
  run.events = [];
  if (run.over || run.paused) return run;
  run.time += dt;
  const p = run.player;

  // 玩家移動（衝撞中照衝撞方向）
  p.iframes = Math.max(0, p.iframes - dt);
  p.slow = Math.max(0, p.slow - dt);
  const mx = input?.mx || 0, mz = input?.mz || 0;
  const mag = Math.min(1, Math.hypot(mx, mz));
  p.moving = false;
  if (p.dash) updateDash(run, dt);
  else if (mag > 0.12) {
    const sp = p.speed * (p.slow > 0 ? 0.55 : 1) * mag;
    p.x += (mx / Math.hypot(mx, mz)) * sp * dt;
    p.z += (mz / Math.hypot(mx, mz)) * sp * dt;
    p.facing = Math.atan2(mz, mx);
    p.moving = true;
  }
  confine(p, p.radius);

  updateWeapons(run, dt);
  spawnEnemies(run, dt);
  updateEnemies(run, dt);
  updateBoss(run, dt);
  updateGems(run, dt);

  if (p.hp <= 0 && !run.over) {
    run.over = true;
    run.events.push({ type: 'death', x: p.x, z: p.z });
  }
  if (!run.over && !run.paused && run.pendingLevels > 0) openLevelUp(run);
  return run;
}

// ---- 武器 ----
function updateWeapons(run, dt) {
  const p = run.player;
  for (const [id, w] of Object.entries(run.weapons)) {
    w.cd -= dt;
    if (w.cd > 0 || p.dash) continue;
    const s = weaponStats(id, w.lvl);
    let fired = false;
    if (s.kind === 'nearest') {
      const t = nearestTarget(run, s.range);
      if (t) {
        p.facing = Math.atan2(t.z - p.z, t.x - p.x);
        damage(run, t, s.dmg, { kb: 1.5 });
        run.events.push({ type: 'fire', weapon: id, x: t.x, z: t.z, fromX: p.x, fromZ: p.z });
        fired = true;
      }
    } else if (s.kind === 'cone') {
      const t = nearestTarget(run, s.range);
      if (t) {
        p.facing = Math.atan2(t.z - p.z, t.x - p.x);
        const half = (s.arc / 2) * Math.PI / 180;
        for (const e of allTargets(run)) {
          const d = Math.sqrt(dist2(p, e)) - e.radius;
          if (d > s.range) continue;
          const off = Math.abs(Math.atan2(Math.sin(Math.atan2(e.z - p.z, e.x - p.x) - p.facing), Math.cos(Math.atan2(e.z - p.z, e.x - p.x) - p.facing)));
          if (off <= half || d < 0.5) damage(run, e, s.dmg, { kb: 3 });
        }
        run.events.push({ type: 'fire', weapon: id, x: p.x, z: p.z, dir: p.facing, range: s.range });
        fired = true;
      }
    } else if (s.kind === 'ring') {
      if (nearestTarget(run, s.area)) {
        for (const e of allTargets(run)) {
          if (Math.sqrt(dist2(p, e)) - e.radius <= s.area) damage(run, e, s.dmg, { kb: s.knockback || 0, stun: s.stun || 0, from: p });
        }
        run.events.push({ type: 'fire', weapon: id, x: p.x, z: p.z, area: s.area });
        fired = true;
      }
    } else if (s.kind === 'dash') {
      // 沿著目前面向（玩家移動方向）衝，前方扇形內有怪才衝，不會自己衝進背後的怪群
      const reach = s.dist + 1;
      const ahead = allTargets(run).some((e) => {
        const d = Math.sqrt(dist2(p, e));
        if (d > reach + e.radius) return false;
        const a = Math.atan2(e.z - p.z, e.x - p.x) - p.facing;
        return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.6;
      });
      if (ahead) {
        p.dash = { dir: p.facing, t: 0, time: s.time, speed: s.dist / s.time, dmg: s.dmg * p.dashBonus, width: s.width, hit: new Set(), weapon: id };
        run.events.push({ type: 'fire', weapon: id, x: p.x, z: p.z, dir: p.facing });
        fired = true;
      }
    }
    w.cd = fired ? s.cd : 0.15; // 沒目標就等一下再試
  }
}

function updateDash(run, dt) {
  const p = run.player, d = p.dash;
  d.t += dt;
  p.x += Math.cos(d.dir) * d.speed * dt;
  p.z += Math.sin(d.dir) * d.speed * dt;
  p.moving = true;
  if (p.dashIframes) p.iframes = Math.max(p.iframes, 0.1);
  for (const e of allTargets(run)) {
    if (d.hit.has(e.id)) continue;
    if (Math.sqrt(dist2(p, e)) <= d.width + e.radius) {
      d.hit.add(e.id);
      damage(run, e, d.dmg, { kb: 6, from: p });
    }
  }
  if (d.t >= d.time) { p.dash = null; run.events.push({ type: 'dashEnd', x: p.x, z: p.z }); }
}

function damage(run, e, dmg, { kb = 0, stun = 0, from = run.player } = {}) {
  if (e.dead) return;
  const amount = Math.round(dmg * run.player.might);
  e.hp -= amount;
  e.flash = 0.12;
  if (stun) e.stun = Math.max(e.stun || 0, e.boss ? stun * 0.3 : stun);
  if (kb) {
    const a = Math.atan2(e.z - from.z, e.x - from.x);
    const k = e.boss ? kb * 0.15 : kb;
    e.kbx = (e.kbx || 0) + Math.cos(a) * k * 3; e.kbz = (e.kbz || 0) + Math.sin(a) * k * 3;
  }
  run.events.push({ type: 'hit', x: e.x, z: e.z, dmg: amount, boss: !!e.boss });
  if (e.hp <= 0) {
    e.dead = true;
    if (e.boss) bossDefeated(run, e);
    else {
      run.kills++;
      run.gems.push({ x: e.x, z: e.z, xp: e.xp, pull: false });
      run.events.push({ type: 'kill', x: e.x, z: e.z, kind: e.kind });
    }
  }
}

// ---- 小怪 ----
function spawnEnemies(run, dt) {
  const rate = WAVES.spawnPerSec(run.time) * (run.boss ? WAVES.bossDuringSpawnMult : 1);
  run.spawnAcc += rate * dt;
  const p = run.player;
  while (run.spawnAcc >= 1) {
    run.spawnAcc -= 1;
    if (run.enemies.length >= MAP.maxEnemies) continue;
    const kind = pickWeighted(run.rng, WAVES.mix(run.time));
    const def = ENEMIES[kind];
    const a = run.rng() * TAU, r = MAP.spawnMin + run.rng() * (MAP.spawnMax - MAP.spawnMin);
    const e = {
      id: run.nextId++, kind, x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r,
      hp: def.hp * WAVES.hpScale(run.time), maxHp: def.hp * WAVES.hpScale(run.time),
      speed: def.speed * (0.9 + run.rng() * 0.2), dmg: def.dmg * WAVES.dmgScale(run.time),
      radius: def.radius, xp: def.xp, hitCd: 0, stun: 0, kbx: 0, kbz: 0, flash: 0,
      dashT: 0, dashCd: def.dash ? def.dash.cd * run.rng() : 0, facing: 0,
    };
    confine(e, e.radius);
    run.enemies.push(e);
  }
}

function pickWeighted(rng, weights) {
  const entries = Object.entries(weights);
  let r = rng() * entries.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of entries) { r -= w; if (r <= 0) return k; }
  return entries[0][0];
}

function updateEnemies(run, dt) {
  const p = run.player;
  const grid = new Map(), CELL = 2;
  const key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  run.enemies = run.enemies.filter((e) => !e.dead);
  for (const e of run.enemies) {
    const k = key(e.x, e.z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(e);
  }
  const decay = Math.exp(-6 * dt);
  for (const e of run.enemies) {
    e.flash = Math.max(0, e.flash - dt);
    e.hitCd = Math.max(0, e.hitCd - dt);
    e.x += e.kbx * dt; e.z += e.kbz * dt;
    e.kbx *= decay; e.kbz *= decay;
    const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 0.001;
    if (e.stun > 0) e.stun -= dt;
    else {
      const def = ENEMIES[e.kind];
      let sp = e.speed;
      if (def.dash) { // 小角龍：靠近時衝刺
        e.dashCd -= dt;
        if (e.dashT > 0) { e.dashT -= dt; sp = def.dash.speed; }
        else if (e.dashCd <= 0 && d < def.dash.range) { e.dashT = def.dash.time; e.dashCd = def.dash.cd; run.events.push({ type: 'enemyDash', x: e.x, z: e.z }); }
      }
      e.facing = Math.atan2(dz, dx);
      e.x += (dx / d) * sp * dt; e.z += (dz / d) * sp * dt;
    }
    // 互相推開（只看附近格子）
    const cx = Math.floor(e.x / CELL), cz = Math.floor(e.z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const list = grid.get(`${cx + i},${cz + j}`);
      if (!list) continue;
      for (const o of list) {
        if (o === e) continue;
        const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz) || 0.001, min = e.radius + o.radius;
        if (od < min) { const push = (min - od) * 0.5; e.x += (ox / od) * push; e.z += (oz / od) * push; }
      }
    }
    confine(e, e.radius);
    // 碰到玩家就受傷
    if (d < e.radius + p.radius + 0.1 && e.hitCd <= 0) { e.hitCd = 0.8; hurtPlayer(run, e.dmg, e); }
  }
}

function hurtPlayer(run, dmg, src) {
  const p = run.player;
  if (p.iframes > 0 || run.over) return;
  const amount = Math.max(1, Math.round(dmg * (1 - p.armor)));
  p.hp -= amount;
  p.iframes = PLAYER.hurtIframes;
  run.events.push({ type: 'hurt', x: p.x, z: p.z, dmg: amount, boss: !!src?.boss });
}

// ---- 大王 ----
export function bossFor(run, index) {
  const rng = createRng(0x9e3779b9 ^ Math.imul(index + 1, 2654435761));
  if (index < BOSSES.fixed.length) {
    const id = BOSSES.fixed[index];
    return { species: id, name: { triceratops: '三角龍', trex: '暴龍' }[id], traitIds: [...SPECIES_TRAITS[id]], traits: null };
  }
  const all = Object.keys(TRAITS);
  const n = Math.min(all.length, 3 + Math.floor((index - 2) / 2));
  const pool = [...all], traits = {}, order = [];
  for (let i = 0; i < n; i++) { const t = pool.splice(Math.floor(rng() * pool.length), 1)[0]; traits[t] = 1 + Math.floor(rng() * (1 + index / 3)); order.push(t); }
  const P = HYBRID_NAMES;
  const name = P.prefix[Math.floor(rng() * P.prefix.length)] + P.suffix[Math.floor(rng() * P.suffix.length)];
  return { species: 'creature', name, traitIds: order, traits, hue: rng() };
}

function attackTypeFor(info) {
  if (info.species === 'triceratops') return 'charge';
  if (info.species === 'trex') return 'roar';
  const t = info.traits || {};
  if (t.roarThroat) return 'roar';
  if (t.hornTrio || t.chargeInstinct) return 'charge';
  return 'lunge';
}

function spawnBoss(run) {
  const p = run.player;
  const info = bossFor(run, run.bossCount);
  const a = run.rng() * TAU;
  const hp = BOSSES.hpBase * (1 + BOSSES.hpPerBoss * run.bossCount) * (1 + run.time / 600);
  run.boss = {
    id: run.nextId++, boss: true, info, name: info.name,
    x: p.x + Math.cos(a) * 14, z: p.z + Math.sin(a) * 14,
    hp, maxHp: hp, radius: 1.6 * BOSSES.radiusMult, speed: BOSSES.speed,
    dmg: BOSSES.dmg * (1 + 0.25 * run.bossCount), facing: 0,
    attack: attackTypeFor(info), atkCd: BOSSES.attackCd * 0.6, state: 'walk', stateT: 0, dir: 0,
    hitCd: 0, stun: 0, kbx: 0, kbz: 0, flash: 0, hitPlayer: false,
  };
  confine(run.boss, run.boss.radius);
  run.bossCount++;
  run.nextBossAt = run.time + BOSSES.interval;
  run.events.push({ type: 'bossSpawn', name: info.name });
}

function updateBoss(run, dt) {
  if (!run.boss && run.time >= run.nextBossAt) spawnBoss(run);
  const b = run.boss;
  if (!b) return;
  const p = run.player;
  b.flash = Math.max(0, b.flash - dt);
  b.hitCd = Math.max(0, b.hitCd - dt);
  b.x += b.kbx * dt; b.z += b.kbz * dt;
  b.kbx *= Math.exp(-6 * dt); b.kbz *= Math.exp(-6 * dt);
  b.stateT += dt;
  const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 0.001;
  if (b.stun > 0) { b.stun -= dt; }
  else if (b.state === 'walk') {
    b.facing = Math.atan2(dz, dx);
    b.x += (dx / d) * b.speed * dt; b.z += (dz / d) * b.speed * dt;
    b.atkCd -= dt;
    if (b.atkCd <= 0 && d < 14) { // 預告大招
      b.state = 'windup'; b.stateT = 0; b.dir = b.facing; b.hitPlayer = false;
      run.events.push({ type: 'bossWindup', attack: b.attack, x: b.x, z: b.z, dir: b.dir });
    }
  } else if (b.state === 'windup') {
    if (b.attack !== 'charge') b.facing = b.dir = Math.atan2(dz, dx);
    if (b.stateT >= 0.8) { b.state = 'attack'; b.stateT = 0; run.events.push({ type: 'bossAttack', attack: b.attack, x: b.x, z: b.z, dir: b.dir }); }
  } else if (b.state === 'attack') {
    if (b.attack === 'charge') { // 直線衝鋒
      b.x += Math.cos(b.dir) * 20 * dt; b.z += Math.sin(b.dir) * 20 * dt;
      if (!b.hitPlayer && d < b.radius + p.radius + 0.4) { b.hitPlayer = true; hurtPlayer(run, b.dmg * 1.6, b); }
      if (b.stateT >= 0.6) endBossAttack(b);
    } else if (b.attack === 'roar') { // 咆哮：範圍傷害＋減速
      if (!b.hitPlayer) {
        b.hitPlayer = true;
        if (d < 8.5) { hurtPlayer(run, b.dmg * 0.9, b); p.slow = 1.6; }
        run.events.push({ type: 'bossRoar', x: b.x, z: b.z });
      }
      if (b.stateT >= 0.5) endBossAttack(b);
    } else { // 撲咬
      b.x += Math.cos(b.dir) * 12 * dt; b.z += Math.sin(b.dir) * 12 * dt;
      if (!b.hitPlayer && d < b.radius + p.radius + 0.6) { b.hitPlayer = true; hurtPlayer(run, b.dmg * 1.4, b); }
      if (b.stateT >= 0.45) endBossAttack(b);
    }
  }
  confine(b, b.radius);
  if (d < b.radius + p.radius && b.hitCd <= 0) { b.hitCd = 0.8; hurtPlayer(run, b.dmg, b); }
}

function endBossAttack(b) { b.state = 'walk'; b.stateT = 0; b.atkCd = BOSSES.attackCd; }

function bossDefeated(run, b) {
  run.boss = null;
  run.events.push({ type: 'bossDown', x: b.x, z: b.z, name: b.name });
  for (let i = 0; i < 12; i++) run.gems.push({ x: b.x + (run.rng() - 0.5) * 4, z: b.z + (run.rng() - 0.5) * 4, xp: 4, pull: false });
  run.paused = { type: 'boss', name: b.name, options: b.info.traitIds.map((id) => ({ id, ...TRAITS[id], level: run.traits[id] || 0 })) };
}

// 打贏大王後選的特徵：這局立刻生效（存檔由畫面層處理）
export function claimBossTrait(run, traitId) {
  if (!run.paused || run.paused.type !== 'boss') return;
  if (TRAITS[traitId]) {
    run.traits[traitId] = (run.traits[traitId] || 0) + 1;
    for (const [id, w] of Object.entries(WEAPONS)) {
      if (w.trait !== traitId) continue;
      if (run.weapons[id]) { run.weapons[id].lvl += 1; run.weapons[id].temp = false; }
      else run.weapons[id] = { lvl: 1, cd: 0.5, temp: false };
    }
    recompute(run);
  }
  run.paused = null;
}

// ---- 基因與升級 ----
function updateGems(run, dt) {
  const p = run.player;
  const m2 = p.magnet * p.magnet;
  run.gems = run.gems.filter((g) => {
    const d2 = dist2(p, g);
    if (d2 < m2) g.pull = true;
    if (g.pull) {
      const d = Math.sqrt(d2) || 0.001, sp = 14;
      g.x += ((p.x - g.x) / d) * sp * dt; g.z += ((p.z - g.z) / d) * sp * dt;
    }
    if (d2 < (p.radius + 0.5) ** 2) {
      p.xp += g.xp;
      run.events.push({ type: 'gem', x: g.x, z: g.z });
      while (p.xp >= p.xpNext) { p.xp -= p.xpNext; p.level++; p.xpNext = Math.round(p.xpNext * PLAYER.xpGrowth); run.pendingLevels++; }
      return false;
    }
    return true;
  });
  if (run.gems.length > 260) run.gems.splice(0, run.gems.length - 260); // 太多就丟掉最舊的
}

function openLevelUp(run) {
  run.paused = { type: 'levelup', cards: rollCards(run) };
  run.events.push({ type: 'levelup', level: run.player.level });
}

export function rollCards(run) {
  const pool = [];
  for (const [id, w] of Object.entries(run.weapons)) {
    pool.push({ id: `up:${id}`, kind: 'up', weapon: id, name: `強化${WEAPONS[id].name}`, desc: `${WEAPONS[id].desc}（Lv${w.lvl}→${w.lvl + 1}）`, weight: 3 });
  }
  for (const [id, w] of Object.entries(WEAPONS)) {
    if (run.weapons[id] || !w.trait) continue;
    pool.push({ id: `new:${id}`, kind: 'new', weapon: id, name: `新攻擊：${w.name}`, desc: `${w.desc}（只限這局）`, weight: 1.6 });
  }
  for (const c of STAT_CARDS) {
    if (c.id === 'heal' && run.player.hp >= run.player.maxHp * 0.8) continue;
    pool.push({ ...c, id: `stat:${c.id}`, kind: 'stat', stat: c.id, weight: 1.2 });
  }
  const out = [];
  while (out.length < 3 && pool.length) {
    let r = run.rng() * pool.reduce((a, c) => a + c.weight, 0);
    const i = pool.findIndex((c) => (r -= c.weight) <= 0);
    out.push(pool.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return out;
}

export function chooseCard(run, cardId) {
  if (!run.paused || run.paused.type !== 'levelup') return;
  const c = run.paused.cards.find((x) => x.id === cardId) || run.paused.cards[0];
  if (c.kind === 'up') run.weapons[c.weapon].lvl += 1;
  else if (c.kind === 'new') run.weapons[c.weapon] = { lvl: 1, cd: 0.3, temp: true };
  else if (c.stat === 'heal') run.player.hp = Math.min(run.player.maxHp, run.player.hp + Math.round(run.player.maxHp * 0.35));
  else { run.cards[c.stat] += 1; recompute(run); }
  run.pendingLevels = Math.max(0, run.pendingLevels - 1);
  run.paused = null;
  if (run.pendingLevels > 0) openLevelUp(run);
}

// ---- 地圖邊界與岩石 ----
function confine(o, r) {
  for (const rock of MAP.rocks) {
    const dx = o.x - rock.x, dz = o.z - rock.z, d = Math.hypot(dx, dz) || 0.001, min = rock.r + r;
    if (d < min) { o.x = rock.x + (dx / d) * min; o.z = rock.z + (dz / d) * min; }
  }
  const max = MAP.radius - r, d = Math.hypot(o.x, o.z);
  if (d > max) { o.x *= max / d; o.z *= max / d; }
}
