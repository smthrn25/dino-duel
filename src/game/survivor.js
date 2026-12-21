// 割草進化模式的純邏輯（不碰畫面）。畫面層每幀呼叫 stepRun，只讀 run 的資料來畫
// 一局：自動攻擊清小怪 → 撿基因升級（只限這局）→ 每隔一段時間出大王 → 打贏從大王特徵選 1 個「永久吸收」→ 死了結算
import { MAP, PLAYER, WEAPONS, FUSION_WEAPONS, PASSIVES, WEAPON_LEVEL, ENEMIES, WAVES, BOSSES, STAT_CARDS, ANIMALS, HERDS } from '../data/survivor.js';
import { TRAITS, FUSIONS, SPECIES_TRAITS, HYBRID_NAMES, BOSS_CHOICES, SLOTS } from '../data/traits.js';
import { createRng } from './rng.js';
import { LAND_BONUS } from '../data/stages.js';
import { SPECIES } from '../data/species.js';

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
    early: [...Object.keys(genome.cellTraits || {}), ...(genome.aquaTrait ? [genome.aquaTrait] : [])], // 細胞／水生階段帶上來的特徵
    cards: { maxhp: 0, speed: 0, magnet: 0, might: 0 },
    weapons: {},
    player: { x: 0, z: 0, facing: 0, hp: 0, maxHp: 0, iframes: 0, slow: 0, xp: 0, level: 1, xpNext: PLAYER.xpBase, dash: null, moving: false },
    enemies: [], gems: [],
    projectiles: [],         // 尖刺
    traps: [],               // 地裂
    minions: [],             // 小迅猛龍（友軍）
    hazards: [],             // 大王的震地波
    fusions: {},             // 組合進化後的攻擊 { id: { lvl, cd } }
    suppressed: new Set(),   // 被組合進化取代、暫停使用的攻擊
    aura: null,              // 目前的持續範圍（給畫面畫旋風）
    boss: null, bossCount: 0, nextBossAt: BOSSES.first,
    spawnAcc: 0, nextId: 1, novaSpin: 0,
    herds: [], herdCd: 0,    // 地上獸群
    animals: {},             // 這局拿到的動物小特徵 { 動物 id: 等級 }
    animalKills: {},         // 這局各種動物打倒幾隻
  };
  run.weapons.bite = { lvl: 1, cd: 0.5, temp: false };
  for (const [id, w] of Object.entries(WEAPONS)) {
    if (w.trait && run.traits[w.trait]) run.weapons[id] = { lvl: run.traits[w.trait], cd: 0.3 + run.rng() * 0.5, temp: false };
  }
  recompute(run, true);
  refreshFusions(run, false);
  for (let i = 0; i < HERDS.count; i++) spawnHerd(run);
  return run;
}

// 有沒有某個特徵：永久特徵，或這局暫時拿到它的攻擊都算
export function hasTrait(run, t) {
  if (run.traits[t]) return true;
  return Object.entries(WEAPONS).some(([id, w]) => w.trait === t && run.weapons[id]);
}

// 檢查組合進化：兩個特徵都有就合成，取代原本的攻擊
export function refreshFusions(run, announce = true) {
  run.suppressed = new Set();
  for (const [id, f] of Object.entries(FUSIONS)) {
    if (!f.needs.every((t) => hasTrait(run, t))) { delete run.fusions[id]; continue; } // 部位被換掉 → 組合消失
    const def = FUSION_WEAPONS[id];
    const lvl = Math.max(1, ...def.replaces.map((w) => run.weapons[w]?.lvl || 0));
    if (!run.fusions[id]) {
      run.fusions[id] = { lvl, cd: 0.4 };
      if (announce) run.events.push({ type: 'fusion', id, name: f.name });
    } else run.fusions[id].lvl = Math.max(run.fusions[id].lvl, lvl);
    for (const w of def.replaces) run.suppressed.add(w);
  }
}

// 這個選擇會不會完成某個組合進化（給升級卡片顯示提示）
function fusionIfAdded(run, trait) {
  for (const f of Object.values(FUSIONS)) {
    if (!f.needs.includes(trait)) continue;
    if (f.needs.every((t) => t === trait || hasTrait(run, t)) && !f.needs.every((t) => hasTrait(run, t))) return f.name;
  }
  return null;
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
  p.armor = Math.min(0.75, pas('frill', 'armor') + pas('boneArmor', 'armor'));
  p.thorns = pas('boneArmor', 'thorns');
  p.haste = Math.min(0.5, pas('swift', 'haste'));
  p.speed *= 1 + pas('swift', 'speed');
  p.might = 1 + 0.1 * run.cards.might;
  p.dashBonus = 1 + pas('chargeInstinct', 'dashDmg');
  p.dashIframes = lv('chargeInstinct') > 0;
  p.radius = PLAYER.radius;
  // 動物小特徵（只限這局）
  const al = (b) => Object.entries(run.animals || {}).reduce((a, [k, l]) => a + (ANIMALS[k].bonus === b ? ANIMALS[k].per * l : 0), 0);
  p.maxHp = Math.round(p.maxHp * (1 + al('hp')));
  p.might *= 1 + al('might');
  p.leech = al('leech');
  p.armor = Math.min(0.75, p.armor + al('armor'));
  p.bossDmg = 1 + al('bossDmg');
  p.thorns += al('thorns');
  p.speed *= 1 + al('speed');
  // 細胞／水生階段帶上來的小加成
  const eb = (k) => (run.early || []).reduce((a, id) => a + (LAND_BONUS[id]?.[k] || 0), 0);
  p.speed *= 1 + eb('speed');
  p.thorns += eb('thorns');
  p.regen = eb('regen');
  p.magnet *= 1 + eb('magnet');
  p.maxHp += Math.round(eb('hp'));
  p.biteMult = 1 + eb('biteDmg');
  p.sense = (run.early || []).includes('electro');
  p.hp = fill ? p.maxHp : Math.min(p.maxHp, Math.round(p.hp * p.maxHp / oldMax));
}

// 武器目前數值（含等級）
export function weaponStats(id, lvl) {
  const w = WEAPONS[id] || FUSION_WEAPONS[id];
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
  if (p.regen) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt); // 葉綠素：慢慢回血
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
  updateMinions(run, dt);
  updateProjectiles(run, dt);
  updateTraps(run, dt);
  spawnEnemies(run, dt);
  updateHerds(run, dt);
  updateEnemies(run, dt);
  updateBoss(run, dt);
  updateHazards(run, dt);
  updateGems(run, dt);

  if (p.hp <= 0 && !run.over) {
    run.over = true;
    run.events.push({ type: 'death', x: p.x, z: p.z });
  }
  if (!run.over && !run.paused && run.pendingLevels > 0) openLevelUp(run);
  return run;
}

// ---- 武器 ----
function activeWeapons(run) {
  const list = [];
  for (const [id, w] of Object.entries(run.weapons)) if (!run.suppressed.has(id)) list.push([id, w]);
  for (const [id, w] of Object.entries(run.fusions)) list.push([id, w]);
  return list;
}

function updateWeapons(run, dt) {
  const p = run.player;
  run.aura = null;
  run.summon = null;
  for (const [id, w] of activeWeapons(run)) {
    const s = weaponStats(id, w.lvl);
    if (w.temp) s.dmg *= PLAYER.tempWeaponMult; // 這局限定的弱化版
    if (s.kind === 'summon') { run.summon = { ...s, lvl: w.lvl, id }; continue; } // 小弟另外處理
    if (s.kind === 'aura') run.aura = { area: s.area, id };
    w.cd -= dt;
    if (w.cd > 0 || (p.dash && s.kind !== 'aura')) continue;
    let fired = false;
    if (s.kind === 'nearest') {
      const t = nearestTarget(run, s.range);
      if (t) {
        p.facing = Math.atan2(t.z - p.z, t.x - p.x);
        damage(run, t, s.dmg * (id === 'bite' ? p.biteMult || 1 : 1), { kb: 1.5, swallow: true });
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
          const a = Math.atan2(e.z - p.z, e.x - p.x) - p.facing;
          if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) <= half || d < 0.5) damage(run, e, s.dmg, { kb: s.knockback || 4, stun: s.stun || 0, swallow: true });
        }
        run.events.push({ type: 'fire', weapon: id, x: p.x, z: p.z, dir: p.facing, range: s.range, arc: s.arc });
        fired = true;
      }
    } else if (s.kind === 'ring') {
      if ((!s.whenMoving || p.moving) && nearestTarget(run, s.area)) { // 柱腳：走路時才踩
        for (const e of allTargets(run)) {
          if (Math.sqrt(dist2(p, e)) - e.radius <= s.area) damage(run, e, s.dmg, { kb: s.knockback || 0, stun: s.stun || 0, from: p });
        }
        if (s.cracks) for (let i = 0; i < s.cracks; i++) {
          const a = (i / s.cracks) * TAU + run.rng(), r = s.area * (0.4 + run.rng() * 0.5);
          addTrap(run, p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, s.crack);
        }
        run.events.push({ type: 'fire', weapon: id, x: p.x, z: p.z, area: s.area });
        fired = true;
      }
    } else if (s.kind === 'slam') { // 尾錘：砸最近的敵人那一帶，留下裂縫
      const t = nearestTarget(run, s.range);
      if (t) {
        for (const e of allTargets(run)) if (Math.sqrt(dist2(t, e)) - e.radius <= s.area) damage(run, e, s.dmg, { kb: 6, from: t });
        addTrap(run, t.x, t.z, s.crack);
        run.events.push({ type: 'fire', weapon: id, x: t.x, z: t.z, area: s.area });
        fired = true;
      }
    } else if (s.kind === 'multi') { // 羽爪：同時抓最近的幾隻
      const list = allTargets(run).map((e) => [Math.sqrt(dist2(p, e)) - e.radius, e]).filter(([d]) => d <= s.range).sort((a, b) => a[0] - b[0]).slice(0, s.count);
      for (const [, e] of list) { damage(run, e, s.dmg, { kb: 2, from: p }); run.events.push({ type: 'fire', weapon: id, x: e.x, z: e.z, fromX: p.x, fromZ: p.z }); }
      fired = list.length > 0;
    } else if (s.kind === 'nova') { // 尖刺：向四周射出
      if (nearestTarget(run, s.speed * s.life + 2)) { spikeNova(run, s); fired = true; }
    } else if (s.kind === 'aura') { // 旋風：範圍內持續傷害
      for (const e of allTargets(run)) if (Math.sqrt(dist2(p, e)) - e.radius <= s.area) damage(run, e, s.dmg, { kb: 0.8, quiet: true });
      fired = true;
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
        startDash(run, id, s, p.facing, (s.chain || 1) - 1);
        fired = true;
      }
    }
    w.cd = fired ? s.cd * (1 - p.haste) : 0.15; // 沒目標就等一下再試
  }
}

function startDash(run, id, s, dir, chainLeft) {
  const p = run.player;
  p.facing = dir;
  p.dash = { dir, t: 0, time: s.time, speed: s.dist / s.time, dmg: s.dmg * p.dashBonus, width: s.width, hit: new Set(), weapon: id, chainLeft, stats: s };
  if (id === 'doomCharge') p.iframes = Math.max(p.iframes, s.time + 0.05);
  run.events.push({ type: 'fire', weapon: id, x: p.x, z: p.z, dir });
}

function spikeNova(run, s) {
  const p = run.player;
  const t = nearestTarget(run, 30);
  run.novaSpin = t ? Math.atan2(t.z - p.z, t.x - p.x) : run.novaSpin + 0.5; // 第一根對準最近的怪
  for (let i = 0; i < s.count; i++) {
    const a = (i / s.count) * TAU + run.novaSpin;
    run.projectiles.push({ x: p.x, z: p.z, vx: Math.cos(a) * s.speed, vz: Math.sin(a) * s.speed, life: s.life, dmg: s.dmg, pierce: s.pierce, hit: new Set(), dir: a });
  }
  run.events.push({ type: 'fire', weapon: 'spikes', x: p.x, z: p.z });
}

function addTrap(run, x, z, c) {
  run.traps.push({ x, z, r: c.r, life: c.life, max: c.life, tick: 0, every: c.tick, dmg: c.dmg });
  if (run.traps.length > 40) run.traps.shift();
}

function updateProjectiles(run, dt) {
  run.projectiles = run.projectiles.filter((pr) => {
    pr.x += pr.vx * dt; pr.z += pr.vz * dt; pr.life -= dt;
    for (const e of allTargets(run)) {
      if (pr.hit.has(e.id) || e.dead) continue;
      if ((e.x - pr.x) ** 2 + (e.z - pr.z) ** 2 < (e.radius + 0.35) ** 2) {
        pr.hit.add(e.id);
        damage(run, e, pr.dmg, { kb: 2, from: { x: pr.x - pr.vx, z: pr.z - pr.vz } });
        if (--pr.pierce < 0) return false;
      }
    }
    return pr.life > 0;
  });
}

function updateTraps(run, dt) {
  run.traps = run.traps.filter((tr) => {
    tr.life -= dt; tr.tick -= dt;
    if (tr.tick <= 0) {
      tr.tick = tr.every;
      for (const e of allTargets(run)) if ((e.x - tr.x) ** 2 + (e.z - tr.z) ** 2 < (tr.r + e.radius) ** 2) damage(run, e, tr.dmg, { quiet: true });
    }
    return tr.life > 0;
  });
}

// 小迅猛龍：有怪就去咬，沒怪就跟在身邊
function updateMinions(run, dt) {
  const s = run.summon, p = run.player;
  const want = s ? Math.min(8, s.count + (s.lvl - 1)) : 0;
  while (run.minions.length < want) {
    const a = run.rng() * TAU;
    run.minions.push({ id: run.nextId++, x: p.x + Math.cos(a) * 1.5, z: p.z + Math.sin(a) * 1.5, facing: a, cd: 0, big: !!s.big, moving: false, biteT: 0 });
  }
  if (run.minions.length > want) run.minions.length = want;
  run.minions.forEach((m, i) => {
    m.big = !!s?.big;
    m.cd -= dt; m.biteT = Math.max(0, m.biteT - dt);
    let target = null, bd = 81;
    for (const e of allTargets(run)) {
      const d = (e.x - m.x) ** 2 + (e.z - m.z) ** 2;
      if (d < bd && (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < 144) { bd = d; target = e; }
    }
    let tx, tz;
    if (target) { tx = target.x; tz = target.z; }
    else { const a = (i / Math.max(1, want)) * TAU + run.time * 0.5; tx = p.x + Math.cos(a) * 2.2; tz = p.z + Math.sin(a) * 2.2; }
    const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz) || 0.001;
    m.moving = d > 0.6;
    if (target && d < target.radius + 0.9) {
      if (m.cd <= 0) { damage(run, target, s.dmg, { kb: 1.5, from: m, quiet: true }); m.cd = s.cd * (1 - p.haste); m.biteT = 0.2; }
    } else if (m.moving) {
      const sp = s.speed * (d > 6 ? 1.5 : 1);
      m.x += (dx / d) * sp * dt; m.z += (dz / d) * sp * dt;
    }
    m.facing = Math.atan2(dz, dx);
    confine(m, 0.4);
  });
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
      damage(run, e, d.dmg, { kb: 6, from: p, stun: d.stats.stun || 0 });
    }
  }
  if (d.t >= d.time) {
    p.dash = null;
    run.events.push({ type: 'dashEnd', x: p.x, z: p.z });
    if (d.chainLeft > 0) { // 毀滅衝鋒：轉向最近的怪再衝
      const t = nearestTarget(run, 12);
      startDash(run, d.weapon, d.stats, t ? Math.atan2(t.z - p.z, t.x - p.x) : d.dir, d.chainLeft - 1);
    }
  }
}

function damage(run, e, dmg, { kb = 0, stun = 0, from = run.player, quiet = false, swallow = false } = {}) {
  if (e.dead) return;
  const amount = Math.round(dmg * run.player.might * (e.boss ? run.player.bossDmg : 1));
  e.hp -= amount;
  if (e.herd && !e.herd.angry) { e.herd.angry = true; run.events.push({ type: 'herdAngry', x: e.x, z: e.z, kind: e.kind }); } // 被打到才整群反擊
  e.flash = 0.12;
  if (stun) e.stun = Math.max(e.stun || 0, e.boss ? stun * 0.3 : stun);
  if (kb) {
    const a = Math.atan2(e.z - from.z, e.x - from.x);
    const k = e.boss ? kb * 0.15 : kb;
    e.kbx = (e.kbx || 0) + Math.cos(a) * k * 3; e.kbz = (e.kbz || 0) + Math.sin(a) * k * 3;
  }
  if (!quiet || e.boss) run.events.push({ type: 'hit', x: e.x, z: e.z, dmg: amount, boss: !!e.boss });
  if (e.hp <= 0) {
    e.dead = true;
    if (e.boss) bossDefeated(run, e);
    else {
      run.kills++;
      const p = run.player;
      if (p.leech > 0) p.hp = Math.min(p.maxHp, p.hp + p.leech); // 恐狼狼鬃：殺怪回血
      if (e.animal) animalKilled(run, e);
      run.gems.push({ x: e.x, z: e.z, xp: e.xp, pull: false });
      const a = Math.atan2(e.z - from.z, e.x - from.x);
      run.events.push({ type: 'kill', x: e.x, z: e.z, kind: e.kind, heavy: amount >= 22 || kb >= 5, dir: a, swallow }); // swallow：被咬死 → 畫面上吸進嘴裡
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
      const def = ENEMIES[e.kind] || ANIMALS[e.kind];
      let sp = e.speed;
      if (e.herd && !e.herd.angry) { graze(run, e, dt); sp = 0; }
      if (def.dash) { // 小角龍：靠近時衝刺
        e.dashCd -= dt;
        if (e.dashT > 0) { e.dashT -= dt; sp = def.dash.speed; }
        else if (e.dashCd <= 0 && d < def.dash.range) { e.dashT = def.dash.time; e.dashCd = def.dash.cd; run.events.push({ type: 'enemyDash', x: e.x, z: e.z }); }
      }
      if (sp > 0) {
        e.facing = Math.atan2(dz, dx);
        e.x += (dx / d) * sp * dt; e.z += (dz / d) * sp * dt;
      }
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
    if (d < e.radius + p.radius + 0.1 && e.hitCd <= 0 && !(e.herd && !e.herd.angry)) { e.hitCd = 0.8; hurtPlayer(run, e.dmg, e); }
  }
}

function hurtPlayer(run, dmg, src) {
  const p = run.player;
  if (p.iframes > 0 || run.over) return;
  const amount = Math.max(1, Math.round(dmg * (1 - p.armor)));
  p.hp -= amount;
  p.iframes = PLAYER.hurtIframes;
  run.events.push({ type: 'hurt', x: p.x, z: p.z, dmg: amount, boss: !!src?.boss });
  if (p.thorns > 0 && src && !src.dead && src.hp !== undefined) damage(run, src, p.thorns, { kb: 4, quiet: true }); // 骨甲反傷
  if (run.fusions.hedgehog) spikeNova(run, weaponStats('hedgehog', run.fusions.hedgehog.lvl)); // 刺蝟要塞：被打就炸出尖刺
}

// ---- 地上獸群 ----
function spawnHerd(run) {
  const p = run.player, rng = run.rng;
  const onMap = new Set(run.herds.map((h) => h.kind));
  const kinds = Object.keys(ANIMALS).filter((k) => !onMap.has(k));
  const kind = kinds[Math.floor(rng() * kinds.length)] || Object.keys(ANIMALS)[0];
  let cx = 0, cz = 0;
  for (let tries = 0; tries < 40; tries++) {
    const a = rng() * TAU, r = rng() * (MAP.radius - 7);
    cx = Math.cos(a) * r; cz = Math.sin(a) * r;
    const ok = Math.hypot(cx - p.x, cz - p.z) >= HERDS.minDist
      && MAP.rocks.every((k) => Math.hypot(cx - k.x, cz - k.z) > k.r + HERDS.spread + 1)
      && run.herds.every((h) => Math.hypot(cx - h.x, cz - h.z) > 12);
    if (ok) break;
  }
  const def = ANIMALS[kind];
  const herd = { id: run.nextId++, kind, x: cx, z: cz, angry: false, members: [] };
  const n = def.size[0] + Math.floor(rng() * (def.size[1] - def.size[0] + 1));
  const hp = def.hp * WAVES.hpScale(run.time);
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU, r = rng() * HERDS.spread;
    const e = {
      id: run.nextId++, kind, animal: true, herd, x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r,
      hp, maxHp: hp, speed: def.speed * (0.9 + rng() * 0.2), dmg: def.dmg * WAVES.dmgScale(run.time),
      radius: def.radius, xp: def.xp, hitCd: 0, stun: 0, kbx: 0, kbz: 0, flash: 0, dashT: 0, dashCd: 0,
      facing: rng() * TAU, wx: cx, wz: cz, wt: rng() * 3,
    };
    confine(e, e.radius);
    herd.members.push(e);
    run.enemies.push(e);
  }
  run.herds.push(herd);
  run.events.push({ type: 'herdSpawn', kind, x: cx, z: cz });
}

function updateHerds(run, dt) {
  const before = run.herds.length;
  run.herds = run.herds.filter((h) => h.members.some((e) => !e.dead));
  if (run.herds.length < before && run.herdCd <= 0) run.herdCd = HERDS.respawn;
  if (run.herds.length < HERDS.count) {
    run.herdCd -= dt;
    if (run.herdCd <= 0) { spawnHerd(run); run.herdCd = run.herds.length < HERDS.count ? HERDS.respawn : 0; }
  }
}

// 吃草：在群的中心附近慢慢走來走去
function graze(run, e, dt) {
  e.wt -= dt;
  const dx = e.wx - e.x, dz = e.wz - e.z, d = Math.hypot(dx, dz);
  if (e.wt <= 0 || d < 0.3) {
    const a = run.rng() * TAU, r = run.rng() * HERDS.spread;
    e.wx = e.herd.x + Math.cos(a) * r; e.wz = e.herd.z + Math.sin(a) * r;
    e.wt = 2 + run.rng() * 4;
    e.grazing = run.rng() < 0.5; // 一半時間低頭吃草不動
  }
  if (e.grazing || d < 0.3) return;
  e.facing = Math.atan2(dz, dx);
  e.x += (dx / d) * HERDS.grazeSpeed * dt; e.z += (dz / d) * HERDS.grazeSpeed * dt;
}

export function animalLevelFor(kills) {
  let lv = 0;
  for (const k of HERDS.kills) if (kills >= k) lv++;
  return lv;
}

function animalKilled(run, e) {
  const k = e.kind;
  const n = (run.animalKills[k] = (run.animalKills[k] || 0) + 1);
  const lv = animalLevelFor(n), was = run.animals[k] || 0;
  const next = HERDS.kills[lv];
  run.events.push({ type: 'animalKill', kind: k, x: e.x, z: e.z, count: n, next: next ?? null, level: lv });
  if (lv > was) {
    run.animals[k] = lv;
    recompute(run);
    run.events.push({ type: 'animalTrait', kind: k, level: lv });
  }
}

// ---- 大王 ----
export function bossFor(run, index) {
  const rng = createRng(0x9e3779b9 ^ Math.imul(index + 1, 2654435761));
  if (index < BOSSES.fixed.length) {
    const id = BOSSES.fixed[index];
    return { species: id, name: { triceratops: '三角龍', trex: '暴龍', ankylosaurus: '甲龍', velociraptor: '迅猛龍' }[id], traitIds: [...SPECIES_TRAITS[id]], traits: null };
  }
  const all = Object.keys(TRAITS);
  const n = Math.min(SLOTS.length, 3 + Math.floor((index - 2) / 2));
  let pool = [...all];
  const traits = {}, order = [];
  for (let i = 0; i < n && pool.length; i++) { // 混種：每格一個部位
    const t = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    traits[t] = 1 + Math.floor(rng() * (1 + index / 3)); order.push(t);
    pool = pool.filter((x) => TRAITS[x].slot !== TRAITS[t].slot);
  }
  const P = HYBRID_NAMES;
  const name = P.prefix[Math.floor(rng() * P.prefix.length)] + P.suffix[Math.floor(rng() * P.suffix.length)];
  return { species: 'creature', name, traitIds: order, traits, hue: rng() };
}

// 每隻大王的大招：三角龍衝鋒、暴龍咆哮接甩尾、甲龍震地、迅猛龍叫群再撲擊；混種依特徵決定
function attackTypeFor(info) {
  const fixed = { triceratops: 'charge', trex: 'roarSpin', ankylosaurus: 'quake', velociraptor: 'packPounce' };
  if (fixed[info.species]) return fixed[info.species];
  const t = info.traits || {};
  if (t.packHunt) return 'packPounce';
  if (t.clubTail) return 'quake';
  if (t.roarThroat) return t.thickTail ? 'roarSpin' : 'roar';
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
    // 碰撞大小跟著物種實際體型（迅猛龍小而快）
    hp, maxHp: hp, radius: (SPECIES[info.species]?.radius ?? 1.4) * BOSSES.radiusMult * (info.species === 'velociraptor' ? 1.6 : 1),
    speed: BOSSES.speed * (info.species === 'velociraptor' ? 1.15 : info.species === 'ankylosaurus' ? 0.85 : 1),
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
      b.state = 'windup'; b.stateT = 0; b.dir = b.facing; b.hitPlayer = b.hit2 = b.summoned = false;
      run.events.push({ type: 'bossWindup', attack: b.attack, x: b.x, z: b.z, dir: b.dir });
    }
  } else if (b.state === 'windup') {
    if (b.attack !== 'charge') b.facing = b.dir = Math.atan2(dz, dx);
    if (b.stateT >= 0.8) { b.state = 'attack'; b.stateT = 0; run.events.push({ type: 'bossAttack', attack: b.attack, x: b.x, z: b.z, dir: b.dir }); }
  } else if (b.state === 'attack') {
    const once = (key) => { if (b[key]) return false; b[key] = true; return true; };
    if (b.attack === 'charge') { // 直線衝鋒
      b.x += Math.cos(b.dir) * 20 * dt; b.z += Math.sin(b.dir) * 20 * dt;
      if (d < b.radius + p.radius + 0.4 && once('hitPlayer')) hurtPlayer(run, b.dmg * 1.6, b);
      if (b.stateT >= 0.6) endBossAttack(b);
    } else if (b.attack === 'roar' || b.attack === 'roarSpin') { // 咆哮：範圍傷害＋減速；暴龍接著甩尾
      if (once('hitPlayer')) {
        if (d < 8.5) { hurtPlayer(run, b.dmg * 0.9, b); p.slow = 1.6; }
        run.events.push({ type: 'bossRoar', x: b.x, z: b.z });
      }
      if (b.attack === 'roarSpin' && b.stateT >= 0.55 && once('hit2')) {
        run.events.push({ type: 'bossSpin', x: b.x, z: b.z });
        if (d < 5.8) { p.iframes = 0; hurtPlayer(run, b.dmg * 1.2, b); }
      }
      if (b.stateT >= (b.attack === 'roarSpin' ? 0.95 : 0.5)) endBossAttack(b);
    } else if (b.attack === 'quake') { // 甲龍：尾錘震地，地上一圈圈擴散
      if (once('hitPlayer')) {
        for (let i = 0; i < 3; i++) run.hazards.push({ x: b.x, z: b.z, r: b.radius, speed: 10, max: 14, delay: i * 0.4, dmg: b.dmg * 0.9, hit: false });
        run.events.push({ type: 'bossQuake', x: b.x, z: b.z });
      }
      if (b.stateT >= 0.6) endBossAttack(b);
    } else if (b.attack === 'packPounce') { // 迅猛龍：先叫出一群，再撲過來
      if (once('summoned')) {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU, def = ENEMIES.raptorling;
          run.enemies.push({ id: run.nextId++, kind: 'raptorling', x: b.x + Math.cos(a) * 2, z: b.z + Math.sin(a) * 2, hp: def.hp * WAVES.hpScale(run.time) * 1.5, maxHp: def.hp * WAVES.hpScale(run.time) * 1.5, speed: def.speed * 1.1, dmg: def.dmg * WAVES.dmgScale(run.time), radius: def.radius, xp: def.xp, hitCd: 0, stun: 0, kbx: 0, kbz: 0, flash: 0, dashT: 0, dashCd: 0, facing: a });
        }
        run.events.push({ type: 'bossSummon', x: b.x, z: b.z });
        b.dir = Math.atan2(dz, dx);
      }
      b.x += Math.cos(b.dir) * 16 * dt; b.z += Math.sin(b.dir) * 16 * dt;
      if (d < b.radius + p.radius + 0.6 && once('hitPlayer')) hurtPlayer(run, b.dmg * 1.3, b);
      if (b.stateT >= 0.5) endBossAttack(b);
    } else { // 撲咬
      b.x += Math.cos(b.dir) * 12 * dt; b.z += Math.sin(b.dir) * 12 * dt;
      if (d < b.radius + p.radius + 0.6 && once('hitPlayer')) hurtPlayer(run, b.dmg * 1.4, b);
      if (b.stateT >= 0.45) endBossAttack(b);
    }
  }
  confine(b, b.radius);
  if (d < b.radius + p.radius && b.hitCd <= 0) { b.hitCd = 0.8; hurtPlayer(run, b.dmg, b); }
}

function endBossAttack(b) { b.state = 'walk'; b.stateT = 0; b.atkCd = BOSSES.attackCd; b.hitPlayer = b.hit2 = b.summoned = false; }

// 震地波：圓圈往外擴，碰到玩家就受傷（每一圈只傷一次）
function updateHazards(run, dt) {
  const p = run.player;
  run.hazards = run.hazards.filter((h) => {
    if (h.delay > 0) { h.delay -= dt; return true; }
    h.r += h.speed * dt;
    const d = Math.hypot(p.x - h.x, p.z - h.z);
    if (!h.hit && Math.abs(d - h.r) < 0.9 && !p.dash) { h.hit = true; hurtPlayer(run, h.dmg, null); }
    return h.r < h.max;
  });
}

function bossDefeated(run, b) {
  run.boss = null;
  run.events.push({ type: 'bossDown', x: b.x, z: b.z, name: b.name });
  for (let i = 0; i < 12; i++) run.gems.push({ x: b.x + (run.rng() - 0.5) * 4, z: b.z + (run.rng() - 0.5) * 4, xp: 4, pull: false });
  const pool = [...b.info.traitIds], picks = [];
  while (picks.length < BOSS_CHOICES && pool.length) picks.push(pool.splice(Math.floor(run.rng() * pool.length), 1)[0]);
  run.paused = { type: 'boss', name: b.name, options: picks.map((id) => ({ id, ...TRAITS[id], level: run.traits[id] || 0, replaces: slotTrait(run, TRAITS[id].slot, id) })) };
}

// 這一格目前放的是哪個部位（不算 except 自己）
export function slotTrait(run, slot, except) {
  return Object.keys(run.traits).find((t) => t !== except && run.traits[t] > 0 && TRAITS[t]?.slot === slot) || null;
}

// 打贏大王後選的特徵：這局立刻生效（存檔由畫面層處理）
export function claimBossTrait(run, traitId) {
  if (!run.paused || run.paused.type !== 'boss') return;
  if (TRAITS[traitId]) {
    const old = slotTrait(run, TRAITS[traitId].slot, traitId);
    if (old) { // 換掉同一格原本的部位：它的攻擊也一起拿掉
      delete run.traits[old];
      for (const [id, w] of Object.entries(WEAPONS)) if (w.trait === old && run.weapons[id] && !run.weapons[id].temp) delete run.weapons[id];
    }
    run.traits[traitId] = (run.traits[traitId] || 0) + 1;
    for (const [id, w] of Object.entries(WEAPONS)) {
      if (w.trait !== traitId) continue;
      if (run.weapons[id]) { run.weapons[id].lvl += 1; run.weapons[id].temp = false; }
      else run.weapons[id] = { lvl: 1, cd: 0.5, temp: false };
    }
    recompute(run);
    refreshFusions(run);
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
    if (run.suppressed.has(id)) continue;
    pool.push({ id: `up:${id}`, kind: 'up', weapon: id, name: `強化${WEAPONS[id].name}`, desc: `${WEAPONS[id].desc}（Lv${w.lvl}→${w.lvl + 1}）`, weight: 3 });
  }
  for (const [id, w] of Object.entries(run.fusions)) {
    pool.push({ id: `fup:${id}`, kind: 'fup', weapon: id, name: `強化${FUSION_WEAPONS[id].name}`, desc: `${FUSION_WEAPONS[id].desc}（Lv${w.lvl}→${w.lvl + 1}）`, weight: 3.5 });
  }
  for (const [id, w] of Object.entries(WEAPONS)) {
    if (run.weapons[id] || !w.trait) continue;
    const fusion = fusionIfAdded(run, w.trait);
    pool.push({ id: `new:${id}`, kind: 'new', weapon: id, name: `新攻擊：${w.name}`, desc: `${w.desc}（只限這局、威力減半）`, fusion, weight: fusion ? 3 : 1.6 });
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
  else if (c.kind === 'fup') run.fusions[c.weapon].lvl += 1;
  else if (c.kind === 'new') run.weapons[c.weapon] = { lvl: 1, cd: 0.3, temp: true };
  else if (c.stat === 'heal') run.player.hp = Math.min(run.player.maxHp, run.player.hp + Math.round(run.player.maxHp * 0.35));
  else { run.cards[c.stat] += 1; recompute(run); }
  refreshFusions(run);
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
