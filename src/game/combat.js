// 即時戰鬥的純邏輯：只處理數字（XZ 平面＋高度 y），不碰 three.js 或畫面
// 每一幀呼叫 step(world, inputs, dt)；畫面層只負責「讀」world 來畫
//
// 狀態：idle walk light heavy grab grabWhiff throw grabbed block dodge hit stun down getup special ko
// 系統：連段（輕攻擊 3 段）、防禦／完美格擋、閃避、抓投（破防）、必殺技＋能量、霸體、倒地起身、頓幀、出招自動轉向
import { ARENA_RADIUS, OBSTACLES, SPAWNS, RULES } from '../data/species.js';

const DEG = Math.PI / 180;
const KNOCKBACK_MULT = 3;
const KB_DECAY = 7;      // 擊退速度每秒衰減率（距離 ≈ 速度 / 7）
const GRAVITY = 28;
const BUFFER = 0.2;      // 按鍵緩衝秒數：動作中提早按也會在可動時執行

export function createFighter(species, spawn) {
  return {
    species, x: spawn.x, z: spawn.z, y: 0, vy: 0, facing: spawn.facing,
    hp: species.hp, energy: 0,
    state: 'idle', t: 0,
    comboStep: 0, hitMask: 0, resolved: false,
    dodgeCd: 0, dodgeDir: { x: 0, z: 0 },
    kbx: 0, kbz: 0, hitstun: 0, stunT: 0,
    moveSpeed: 0,
    buf: {},            // 按鍵緩衝：{ light: 剩餘秒數, ... }
    holder: null,       // 被抓時：抓住我的人的索引
  };
}

export function createWorld(speciesA, speciesB) {
  return {
    fighters: [createFighter(speciesA, SPAWNS[0]), createFighter(speciesB, SPAWNS[1])],
    time: 0,
    hitstop: 0,       // 頓幀：> 0 時整個世界定格
    winner: null,
    events: [],
  };
}

export const moveTotal = (m) => m.windup + m.active + m.recovery;

export function currentMove(f) {
  if (f.state === 'light') return f.species.combo[f.comboStep];
  if (f.state === 'heavy') return f.species.heavy;
  return null;
}
const chargeCycle = (sp) => sp.dashWindup + sp.dashActive + sp.dashGap;
export const specialTotal = (sp) => (sp.type === 'roar' ? sp.total : chargeCycle(sp) * sp.dashes + 0.3);

// 對手是否「正在蓄力、即將打到」：AI 判斷防禦／閃避用
export function threat(f) {
  const m = currentMove(f);
  if (m) return { move: m, timeToHit: m.windup - f.t };
  if (f.state === 'grab') return { move: null, grab: true, timeToHit: f.species.grab.windup - f.t };
  if (f.state === 'special') {
    const sp = f.species.special;
    if (sp.type === 'roar') return { move: sp, timeToHit: (f.t < sp.roarAt ? sp.roarAt : sp.biteAt) - f.t, roar: f.t < sp.roarAt };
    const local = f.t % chargeCycle(sp);
    return { move: sp, timeToHit: sp.dashWindup - local };
  }
  return null;
}

// 動作進度 0..1，給模型動畫用
export function actionProgress(f) {
  const s = f.species, R = RULES;
  const m = currentMove(f);
  if (m) return Math.min(f.t / moveTotal(m), 1);
  switch (f.state) {
    case 'dodge': return Math.min(f.t / s.dodge.duration, 1);
    case 'hit': return Math.min(f.t / Math.max(f.hitstun, 0.01), 1);
    case 'stun': return Math.min(f.t / Math.max(f.stunT, 0.01), 1);
    case 'down': return Math.min(f.t / R.downTime, 1);
    case 'getup': return Math.min(f.t / R.getupTime, 1);
    case 'grab': return Math.min(f.t / s.grab.windup, 1);
    case 'grabWhiff': return Math.min(f.t / s.grab.whiff, 1);
    case 'throw': return Math.min(f.t / s.grab.hold, 1);
    case 'special': return Math.min(f.t / specialTotal(s.special), 1);
    case 'ko': return Math.min(f.t / 0.8, 1);
    case 'block': return Math.min(f.t / 0.15, 1);
    default: return 0;
  }
}

const angleTo = (a, b) => Math.atan2(b.z - a.z, b.x - a.x);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
function turnToward(f, target, maxStep) {
  const d = wrap(target - f.facing);
  f.facing = wrap(f.facing + Math.max(-maxStep, Math.min(maxStep, d)));
}

export function isInvulnerable(f) {
  return f.state === 'ko' || f.state === 'down' || f.state === 'getup' || f.state === 'grabbed'
    || (f.state === 'dodge' && f.t < f.species.dodge.iframes);
}
const canAct = (f) => f.state === 'idle' || f.state === 'walk' || f.state === 'block';

function setState(f, state) {
  f.state = state;
  f.t = 0;
  f.hitMask = 0;
  f.resolved = false;
}

function stickDir(inp) {
  const mx = inp.mx ?? 0, mz = inp.mz ?? 0;
  const l = Math.hypot(mx, mz);
  return l > 0.15 ? { x: mx / l, z: mz / l, mag: Math.min(1, l) } : null;
}

// 出招時自動轉向：對手在範圍內就面向對手，否則照搖桿
function aim(f, foe, stick) {
  if (dist(f, foe) < RULES.aimAssistRange + foe.species.radius) f.facing = angleTo(f, foe);
  else if (stick) f.facing = Math.atan2(stick.z, stick.x);
}

/**
 * inputs[i] = { mx, mz, light, heavy, grab, special, dodge, guard }
 * mx/mz：世界座標移動方向（長度 0..1）
 * light/heavy/grab/special/dodge：這一幀剛按下；guard：防禦鍵是否按住
 */
export function step(world, inputs, dt) {
  world.events = [];
  const F = world.fighters;

  // 先把按鍵存進緩衝（頓幀期間按的也不會漏掉）
  F.forEach((f, i) => {
    const inp = inputs[i] ?? {};
    for (const k of ['light', 'heavy', 'grab', 'special', 'dodge']) {
      if (inp[k]) f.buf[k] = BUFFER;
      else if (f.buf[k] > 0) f.buf[k] -= dt;
    }
  });

  if (world.winner !== null) {
    F.forEach((f) => { f.t += dt; physicsY(f, dt); });
    return world;
  }
  if (world.hitstop > 0) { world.hitstop -= dt; return world; }
  world.time += dt;

  F.forEach((f, i) => updateFighter(world, f, F[1 - i], i, inputs[i] ?? {}, dt));

  // 判定（兩邊都更新完才判定，順序不影響結果）
  const hits = F.map((f, i) => checkStrike(f, F[1 - i]));
  hits.forEach((m, i) => { if (m) applyHit(world, i, m); });

  for (let k = 0; k < 4; k++) {
    if (F[0].state !== 'grabbed' && F[1].state !== 'grabbed') separate(F);
    F.forEach(collideObstacles);
    F.forEach(confine);
  }

  F.forEach((f, i) => {
    if (f.hp <= 0 && f.state !== 'ko') {
      if (f.state === 'grabbed') F[1 - i].state = 'idle';
      setState(f, 'ko');
      world.events.push({ type: 'ko', who: i });
    }
  });
  const ko = F.map((f) => f.state === 'ko');
  if (ko[0] || ko[1]) world.winner = ko[0] ? 1 : 0;
  return world;
}

function updateFighter(world, f, foe, i, inp, dt) {
  const s = f.species, R = RULES;
  const stick = stickDir(inp);
  f.t += dt;
  f.dodgeCd = Math.max(0, f.dodgeCd - dt);

  if (f.state !== 'grabbed') {
    f.x += f.kbx * dt; f.z += f.kbz * dt;
    const decay = Math.exp(-KB_DECAY * dt);
    f.kbx *= decay; f.kbz *= decay;
  }
  physicsY(f, dt);

  // ---- 狀態結束與轉換 ----
  const m = currentMove(f);
  if (m) {
    const end = m.windup + m.active;
    // 連段：判定結束後的視窗內有按輕攻擊 → 接下一段
    if (f.state === 'light' && f.comboStep < s.combo.length - 1 && f.buf.light > 0 && f.t >= end && f.t <= end + R.comboWindow) {
      f.buf.light = 0;
      const next = f.comboStep + 1;
      setState(f, 'light');
      f.comboStep = next;
      aim(f, foe, stick);
      world.events.push({ type: 'attack', who: i, move: 'light', step: next, sfx: s.combo[next].sfx });
    } else if (f.t >= moveTotal(m)) { setState(f, 'idle'); f.comboStep = 0; }
  }
  switch (f.state) {
    case 'dodge': if (f.t >= s.dodge.duration) setState(f, 'idle'); break;
    case 'hit': if (f.t >= f.hitstun) setState(f, 'idle'); break;
    case 'stun': if (f.t >= f.stunT) setState(f, 'idle'); break;
    case 'down': if (f.t >= R.downTime) { setState(f, 'getup'); world.events.push({ type: 'getup', who: i }); } break;
    case 'getup': if (f.t >= R.getupTime) setState(f, 'idle'); break;
    case 'grabWhiff': if (f.t >= s.grab.whiff) setState(f, 'idle'); break;
    case 'grab':
      if (!f.resolved && f.t >= s.grab.windup) {
        f.resolved = true;
        resolveGrab(world, f, foe, i);
      }
      break;
    case 'throw':
      if (f.t >= s.grab.hold) releaseThrow(world, f, foe, i);
      break;
    case 'special':
      updateSpecial(world, f, foe, i, stick, dt);
      break;
    case 'block':
      if (!inp.guard) setState(f, 'idle');
      break;
  }

  // ---- 新動作（可動時）----
  if (canAct(f)) {
    const b = f.buf;
    if (b.special > 0 && s.special && f.energy >= R.energyMax) {
      b.special = 0;
      f.energy = 0;
      aim(f, foe, stick);
      setState(f, 'special');
      world.events.push({ type: 'special', who: i, name: s.special.name, sfx: s.special.sfx });
    } else if (b.grab > 0) {
      b.grab = 0;
      aim(f, foe, stick);
      setState(f, 'grab');
      world.events.push({ type: 'grabStart', who: i });
    } else if (b.heavy > 0) {
      b.heavy = 0;
      aim(f, foe, stick);
      setState(f, 'heavy');
      world.events.push({ type: 'attack', who: i, move: 'heavy', sfx: s.heavy.sfx });
    } else if (b.light > 0) {
      b.light = 0;
      aim(f, foe, stick);
      setState(f, 'light');
      f.comboStep = 0;
      world.events.push({ type: 'attack', who: i, move: 'light', step: 0, sfx: s.combo[0].sfx });
    } else if (b.dodge > 0 && f.dodgeCd <= 0) {
      b.dodge = 0;
      f.dodgeDir = stick ? { x: stick.x, z: stick.z } : { x: -Math.cos(f.facing), z: -Math.sin(f.facing) };
      f.dodgeCd = s.dodge.cooldown;
      setState(f, 'dodge');
      world.events.push({ type: 'dodge', who: i });
    } else if (inp.guard && f.state !== 'block') {
      setState(f, 'block');
    }
  }

  // ---- 移動 ----
  f.moveSpeed = 0;
  if (f.state === 'idle' || f.state === 'walk') {
    if (stick) {
      turnToward(f, Math.atan2(stick.z, stick.x), s.turnRate * dt);
      f.x += stick.x * s.speed * stick.mag * dt;
      f.z += stick.z * s.speed * stick.mag * dt;
      f.moveSpeed = stick.mag;
      f.state = 'walk';
    } else f.state = 'idle';
  } else if (f.state === 'block') {
    turnToward(f, angleTo(f, foe), s.turnRate * dt); // 防禦時自動面向對手
    if (stick) {
      f.x += stick.x * s.speed * R.blockMoveMult * dt;
      f.z += stick.z * s.speed * R.blockMoveMult * dt;
    }
  } else if (f.state === 'dodge') {
    const v = s.dodge.distance / s.dodge.duration;
    f.x += f.dodgeDir.x * v * dt; f.z += f.dodgeDir.z * v * dt;
  } else if (m && (f.state === 'light' || f.state === 'heavy')) {
    if (stick) {
      f.x += stick.x * s.speed * R.attackMoveMult * dt;
      f.z += stick.z * s.speed * R.attackMoveMult * dt;
    }
    if (f.t >= m.windup && f.t < m.windup + m.active && m.lunge > 0) {
      const v = m.lunge / m.active;
      f.x += Math.cos(f.facing) * v * dt; f.z += Math.sin(f.facing) * v * dt;
    }
  } else if (f.state === 'grabbed') {
    const h = world.fighters[f.holder];
    const reach = h.species.radius + f.species.radius * 0.5;
    f.x = h.x + Math.cos(h.facing) * reach;
    f.z = h.z + Math.sin(h.facing) * reach;
    f.y = 0.8 + Math.sin(h.t * 18) * 0.15; // 被叼起來晃
    f.facing = h.facing + Math.PI;
  }
}

function physicsY(f, dt) {
  if (f.state === 'grabbed') return;
  if (f.y > 0 || f.vy > 0) {
    f.vy -= GRAVITY * dt;
    f.y += f.vy * dt;
    if (f.y <= 0) { f.y = 0; f.vy = 0; }
  }
}

// ---- 必殺技 ----
function updateSpecial(world, f, foe, i, stick, dt) {
  const sp = f.species.special;
  if (sp.type === 'roar') {
    // 咆哮：前方扇形內的對手被嚇到定住（不能防禦，閃避無敵可以躲）
    if (!(f.hitMask & 1) && f.t >= sp.roarAt) {
      f.hitMask |= 1;
      world.events.push({ type: 'roar', who: i, x: f.x, z: f.z });
      const off = Math.abs(wrap(angleTo(f, foe) - f.facing));
      if (!isInvulnerable(foe) && dist(f, foe) - foe.species.radius <= sp.roarRange && off <= (sp.roarArc / 2) * DEG) {
        if (foe.state === 'grabbed') return;
        setState(foe, 'stun');
        foe.stunT = sp.stun;
        world.events.push({ type: 'stun', who: 1 - i, target: 1 - i });
      }
    }
    // 接著自動轉向撲咬
    if (f.t >= sp.biteAt - 0.12 && f.t < sp.biteAt) f.facing = angleTo(f, foe);
    if (f.t >= sp.biteAt && f.t < sp.biteAt + sp.biteActive) {
      const v = sp.lunge / sp.biteActive;
      f.x += Math.cos(f.facing) * v * dt; f.z += Math.sin(f.facing) * v * dt;
    }
    if (f.t >= sp.total) setState(f, 'idle');
  } else if (sp.type === 'charge3') {
    const cyc = chargeCycle(sp);
    const k = Math.floor(f.t / cyc), local = f.t - k * cyc;
    if (k >= sp.dashes) { if (f.t >= specialTotal(sp)) setState(f, 'idle'); return; }
    // 每一衝開始前：照搖桿轉向，沒推搖桿就自動對準對手
    if (local < sp.dashWindup) {
      if (stick) turnToward(f, Math.atan2(stick.z, stick.x), 20 * dt);
      else turnToward(f, angleTo(f, foe), 20 * dt);
    } else if (local < sp.dashWindup + sp.dashActive) {
      const v = sp.lunge / sp.dashActive;
      f.x += Math.cos(f.facing) * v * dt; f.z += Math.sin(f.facing) * v * dt;
    }
  }
}

// ---- 抓投 ----
function resolveGrab(world, f, foe, i) {
  const g = f.species.grab;
  const inReach = dist(f, foe) - foe.species.radius <= g.range && Math.abs(wrap(angleTo(f, foe) - f.facing)) <= 50 * DEG;
  if (!inReach || isInvulnerable(foe) || foe.y > 0.5) {
    setState(f, 'grabWhiff');
    world.events.push({ type: 'grabWhiff', who: i });
    return;
  }
  if (foe.state === 'grab' && !foe.resolved) { // 同時抓：互相彈開
    for (const [a, b] of [[f, foe], [foe, f]]) {
      const ang = angleTo(b, a);
      a.kbx = Math.cos(ang) * 6; a.kbz = Math.sin(ang) * 6;
      setState(a, 'hit'); a.hitstun = 0.3;
    }
    world.events.push({ type: 'clash', who: i, x: (f.x + foe.x) / 2, z: (f.z + foe.z) / 2 });
    return;
  }
  // 抓投成功（防禦擋不住抓）
  setState(f, 'throw');
  setState(foe, 'grabbed');
  foe.holder = i;
  foe.kbx = foe.kbz = 0;
  world.events.push({ type: 'grab', who: i, target: 1 - i });
}

function releaseThrow(world, f, foe, i) {
  const g = f.species.grab;
  setState(f, 'idle');
  if (foe.state !== 'grabbed') return;
  foe.holder = null;
  foe.hp = Math.max(0, foe.hp - g.damage);
  const v = g.throwDist * KB_DECAY * foe.species.weight / 0.7;
  foe.kbx = Math.cos(f.facing) * v; foe.kbz = Math.sin(f.facing) * v;
  foe.vy = g.launch * 2.5;
  foe.y = Math.max(foe.y, 0.3);
  setState(foe, 'down');
  gainEnergy(f, g.damage * RULES.energyOnDeal);
  gainEnergy(foe, g.damage * RULES.energyOnTake);
  world.hitstop = Math.min(RULES.hitstopMax, RULES.hitstopBase + g.damage * RULES.hitstopPerDamage + 0.03);
  world.events.push({ type: 'hit', who: i, target: 1 - i, damage: g.damage, heavy: true, throw: true, x: foe.x, z: foe.z });
}

// ---- 打擊判定 ----
function activeStrike(f) {
  const m = currentMove(f);
  if (m) return f.t >= m.windup && f.t < m.windup + m.active && !(f.hitMask & 1) ? m : null;
  if (f.state === 'special') {
    const sp = f.species.special;
    if (sp.type === 'roar') {
      return f.t >= sp.biteAt && f.t < sp.biteAt + sp.biteActive && !(f.hitMask & 2)
        ? { ...sp, class: 'heavy', knockdown: true, hitstun: 0.6, special: true, bit: 2 } : null;
    }
    const cyc = chargeCycle(sp), k = Math.floor(f.t / cyc), local = f.t - k * cyc;
    const bit = 1 << (k + 1);
    if (k < sp.dashes && local >= sp.dashWindup && local < sp.dashWindup + sp.dashActive && !(f.hitMask & bit)) {
      return { ...sp, class: 'heavy', knockdown: k === sp.dashes - 1, special: true, bit };
    }
  }
  return null;
}

export function checkStrike(f, foe) {
  const m = activeStrike(f);
  if (!m) return null;
  if (isInvulnerable(foe)) return null;
  if (dist(f, foe) - foe.species.radius > m.range) return null;
  const off = Math.abs(wrap(angleTo(f, foe) - f.facing));
  if (m.arc < 360 && off > (m.arc / 2) * DEG) return null;
  return m;
}

function gainEnergy(f, n) { f.energy = Math.min(RULES.energyMax, f.energy + n); }

function applyHit(world, i, m) {
  const R = RULES;
  const f = world.fighters[i];
  const foe = world.fighters[1 - i];
  f.hitMask |= m.bit ?? 1;
  const ang = angleTo(f, foe);

  // 防禦：正面才擋得住
  if (foe.state === 'block') {
    const blk = foe.species.block;
    const facingOff = Math.abs(wrap(angleTo(foe, f) - foe.facing));
    if (facingOff <= (blk.arc / 2) * DEG) {
      if (foe.t <= R.parryWindow) { // 完美格擋：對方踉蹌
        setState(f, 'hit');
        f.hitstun = R.parryStagger;
        f.comboStep = 0;
        gainEnergy(foe, R.energyOnParry);
        world.hitstop = 0.12;
        world.events.push({ type: 'parry', who: 1 - i, target: i, x: foe.x, z: foe.z });
        return;
      }
      const chip = Math.round(m.damage * blk.damageMult);
      foe.hp = Math.max(1, foe.hp - chip); // 擋招不會被磨死
      foe.kbx = Math.cos(ang) * m.knockback * blk.pushback;
      foe.kbz = Math.sin(ang) * m.knockback * blk.pushback;
      gainEnergy(foe, R.energyOnBlock);
      gainEnergy(f, chip * R.energyOnDeal);
      world.hitstop = 0.05;
      world.events.push({ type: 'block', who: 1 - i, target: 1 - i, damage: chip, x: foe.x, z: foe.z });
      return;
    }
  }

  foe.hp = Math.max(0, foe.hp - m.damage);
  gainEnergy(f, m.damage * R.energyOnDeal);
  gainEnergy(foe, m.damage * R.energyOnTake);

  // 霸體：出招中被輕攻擊打到不會被打斷（照樣扣血）
  const fm = currentMove(foe);
  const armored = foe.species.armor.includes(foe.state) && fm && foe.t < fm.windup + fm.active && m.class === 'light';
  const armoredSpecial = foe.state === 'special'; // 必殺技全程霸體
  const heavy = m.class === 'heavy' || m.knockdown || m.special;
  world.hitstop = Math.min(R.hitstopMax, R.hitstopBase + m.damage * R.hitstopPerDamage + (heavy ? 0.03 : 0));

  if (armored || (armoredSpecial && !m.special)) {
    world.events.push({ type: 'hit', who: i, target: 1 - i, damage: m.damage, heavy: false, armor: true, x: foe.x, z: foe.z });
    return;
  }
  const kb = m.knockback * KNOCKBACK_MULT * foe.species.weight;
  foe.kbx = Math.cos(ang) * kb;
  foe.kbz = Math.sin(ang) * kb;
  foe.comboStep = 0;
  if (m.knockdown) {
    setState(foe, 'down');
    foe.vy = 4;
  } else {
    setState(foe, 'hit');
    foe.hitstun = m.hitstun;
  }
  world.events.push({ type: 'hit', who: i, target: 1 - i, damage: m.damage, heavy, knockdown: !!m.knockdown, special: !!m.special, x: foe.x, z: foe.z });
}

// ---- 碰撞 ----
function separate([a, b]) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const d = Math.hypot(dx, dz) || 0.0001;
  const min = a.species.radius + b.species.radius;
  if (d < min) {
    const push = (min - d) / 2;
    a.x -= (dx / d) * push; a.z -= (dz / d) * push;
    b.x += (dx / d) * push; b.z += (dz / d) * push;
  }
}

// 障礙物最近點：岩石是圓，倒木是線段（膠囊）
export function obstacleClosest(o, x, z) {
  if (o.type === 'rock') return { x: o.x, z: o.z };
  const a = o.angle * DEG, hx = Math.cos(a) * o.len / 2, hz = Math.sin(a) * o.len / 2;
  const ax = o.x - hx, az = o.z - hz, bx = o.x + hx, bz = o.z + hz;
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t };
}

function collideObstacles(f) {
  if (f.state === 'grabbed') return;
  for (const o of OBSTACLES) {
    const c = obstacleClosest(o, f.x, f.z);
    const dx = f.x - c.x, dz = f.z - c.z;
    const d = Math.hypot(dx, dz) || 0.0001;
    const min = o.r + f.species.radius;
    if (d < min) {
      f.x = c.x + (dx / d) * min; f.z = c.z + (dz / d) * min;
      const dot = (f.kbx * dx + f.kbz * dz) / d;
      if (dot < 0) { f.kbx -= (dx / d) * dot; f.kbz -= (dz / d) * dot; }
    }
  }
}

function confine(f) {
  const max = ARENA_RADIUS - f.species.radius;
  const d = Math.hypot(f.x, f.z);
  if (d > max) { f.x *= max / d; f.z *= max / d; }
}
