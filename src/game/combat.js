// 即時戰鬥的純邏輯：只處理數字（XZ 平面座標＋跳躍高度 y），不碰 three.js 或畫面
// 每一幀呼叫 step(world, inputs, dt)；畫面層只負責「讀」world 來畫
import { ARENA_RADIUS, OBSTACLES, SPAWNS } from '../data/species.js';

const DEG = Math.PI / 180;
const ATTACK_MOVE = 0.35;  // 出招時還能用原本速度的幾成移動
const KNOCKBACK_MULT = 3;  // 擊退力道倍率（越大越容易拉開距離）

export function createFighter(species, spawn) {
  return {
    species, x: spawn.x, z: spawn.z, y: 0, facing: spawn.facing,
    hp: species.hp,
    state: 'idle',   // idle | walk | light | heavy | dodge | jump | hit | ko
    t: 0,            // 目前狀態已經過的秒數
    hitLanded: false,
    dodgeCd: 0,
    jumpCd: 0,
    dir: { x: 0, z: 0 }, // 閃避／跳躍的移動方向
    kbx: 0, kbz: 0,  // 擊退速度
    moveSpeed: 0,    // 0..1，給走路動畫用
    hitstun: 0,
  };
}

export function createWorld(speciesA, speciesB) {
  return {
    fighters: [createFighter(speciesA, SPAWNS[0]), createFighter(speciesB, SPAWNS[1])],
    time: 0,
    winner: null,     // null | 0 | 1
    events: [],       // 這一幀發生的事（命中、閃避、倒下），給畫面播特效與音效
  };
}

export const moveTotal = (m) => m.windup + m.active + m.recovery;

// 動作進度 0..1，給模型動畫用
export function actionProgress(f) {
  const s = f.species;
  if (f.state === 'light' || f.state === 'heavy') return Math.min(f.t / moveTotal(s[f.state]), 1);
  if (f.state === 'dodge') return Math.min(f.t / s.dodge.duration, 1);
  if (f.state === 'jump') return Math.min(f.t / s.jump.duration, 1);
  if (f.state === 'hit') return Math.min(f.t / Math.max(f.hitstun, 0.01), 1);
  if (f.state === 'ko') return Math.min(f.t / 0.8, 1);
  return 0;
}

const angleTo = (a, b) => Math.atan2(b.z - a.z, b.x - a.x);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function turnToward(f, target, maxStep) {
  const d = wrap(target - f.facing);
  f.facing = wrap(f.facing + Math.max(-maxStep, Math.min(maxStep, d)));
}

export function isInvulnerable(f) {
  return f.state === 'ko' || (f.state === 'dodge' && f.t < f.species.dodge.iframes);
}
// 跳到夠高時可以躲過貼地招式
export const isAirborne = (f) => f.state === 'jump' && f.y > 0.6;

const canAct = (f) => f.state === 'idle' || f.state === 'walk';

function setState(f, state) {
  f.state = state;
  f.t = 0;
  f.hitLanded = false;
}

function stickDir(inp) {
  const mx = inp.mx ?? 0, mz = inp.mz ?? 0;
  const mag = Math.min(1, Math.hypot(mx, mz));
  return mag > 0.15 ? { x: mx / Math.hypot(mx, mz), z: mz / Math.hypot(mx, mz), mag } : null;
}

/**
 * inputs[i] = { mx, mz, light, heavy, dodge, jump }
 * mx/mz：世界座標的移動方向（長度 0..1，畫面層已把搖桿換成世界方向）
 * light/heavy/dodge/jump：這一幀「剛按下」才是 true
 * 沒有自動瞄準：出招方向 = 按下時的搖桿方向（沒推搖桿就是目前面向）
 */
export function step(world, inputs, dt) {
  world.events = [];
  if (world.winner !== null) {
    world.fighters.forEach((f) => { f.t += dt; f.y = Math.max(0, f.y - 8 * dt); });
    return world;
  }
  world.time += dt;

  world.fighters.forEach((f, i) => {
    const foe = world.fighters[1 - i];
    const inp = inputs[i] ?? {};
    const s = f.species;
    const stick = stickDir(inp);
    f.t += dt;
    f.dodgeCd = Math.max(0, f.dodgeCd - dt);
    f.jumpCd = Math.max(0, f.jumpCd - dt);

    // 擊退速度遞減
    f.x += f.kbx * dt; f.z += f.kbz * dt;
    const decay = Math.exp(-7 * dt);
    f.kbx *= decay; f.kbz *= decay;

    // 狀態結束
    if ((f.state === 'light' || f.state === 'heavy') && f.t >= moveTotal(s[f.state])) setState(f, 'idle');
    if (f.state === 'dodge' && f.t >= s.dodge.duration) setState(f, 'idle');
    if (f.state === 'jump' && f.t >= s.jump.duration) { setState(f, 'idle'); world.events.push({ type: 'land', who: i }); }
    if (f.state === 'hit' && f.t >= f.hitstun) setState(f, 'idle');

    // 新動作
    if (canAct(f)) {
      if (inp.dodge && f.dodgeCd <= 0) {
        // 沒推搖桿 → 往後跳（面向的反方向）
        f.dir = stick ? { x: stick.x, z: stick.z } : { x: -Math.cos(f.facing), z: -Math.sin(f.facing) };
        f.dodgeCd = s.dodge.cooldown;
        setState(f, 'dodge');
        world.events.push({ type: 'dodge', who: i });
      } else if (inp.jump && f.jumpCd <= 0) {
        f.dir = stick ? { x: stick.x * stick.mag, z: stick.z * stick.mag } : { x: 0, z: 0 };
        f.jumpCd = s.jump.cooldown + s.jump.duration;
        setState(f, 'jump');
        world.events.push({ type: 'jump', who: i });
      } else if (inp.heavy || inp.light) {
        const kind = inp.heavy ? 'heavy' : 'light';
        if (stick) f.facing = Math.atan2(stick.z, stick.x);
        setState(f, kind);
        world.events.push({ type: 'attack', who: i, move: kind, sfx: s[kind].sfx });
      }
    }

    // 移動
    f.moveSpeed = 0;
    if (canAct(f)) {
      if (stick) {
        const dir = Math.atan2(stick.z, stick.x);
        turnToward(f, dir, s.turnRate * dt);
        f.x += stick.x * s.speed * stick.mag * dt;
        f.z += stick.z * s.speed * stick.mag * dt;
        f.moveSpeed = stick.mag;
        f.state = 'walk';
      } else {
        f.state = 'idle';
      }
    } else if (f.state === 'dodge') {
      const v = s.dodge.distance / s.dodge.duration;
      f.x += f.dir.x * v * dt; f.z += f.dir.z * v * dt;
    } else if (f.state === 'jump') {
      f.x += f.dir.x * s.speed * dt; f.z += f.dir.z * s.speed * dt;
      if (stick) turnToward(f, Math.atan2(stick.z, stick.x), s.turnRate * dt);
    } else if (f.state === 'light' || f.state === 'heavy') {
      const m = s[f.state];
      // 出招時可以慢慢移動（面向固定，不會轉身）
      if (stick) {
        f.x += stick.x * s.speed * ATTACK_MOVE * stick.mag * dt;
        f.z += stick.z * s.speed * ATTACK_MOVE * stick.mag * dt;
      }
      if (f.t >= m.windup && f.t < m.windup + m.active && m.lunge > 0) {
        const v = m.lunge / m.active;
        f.x += Math.cos(f.facing) * v * dt; f.z += Math.sin(f.facing) * v * dt;
      }
    }

    // 跳躍高度（拋物線）
    f.y = f.state === 'jump' ? s.jump.height * 4 * (f.t / s.jump.duration) * (1 - f.t / s.jump.duration) : 0;
  });

  // 命中判定（兩邊都移動完才判定，順序不影響結果）
  const hits = world.fighters.map((f, i) => checkHit(f, world.fighters[1 - i]));
  hits.forEach((hit, i) => { if (hit) applyHit(world, i, hit); });

  for (let k = 0; k < 4; k++) { // 多迭代幾次，讓「不重疊、不穿障礙、不出界」同時成立
    separate(world.fighters);
    world.fighters.forEach(collideObstacles);
    world.fighters.forEach(confine);
  }

  world.fighters.forEach((f, i) => {
    if (f.hp <= 0 && f.state !== 'ko') {
      setState(f, 'ko');
      world.events.push({ type: 'ko', who: i });
    }
  });
  const ko = world.fighters.map((f) => f.state === 'ko');
  if (ko[0] || ko[1]) world.winner = ko[0] ? 1 : 0; // 同時倒下算對手贏（極少發生）
  return world;
}

export function checkHit(f, foe) {
  if (f.state !== 'light' && f.state !== 'heavy') return null;
  const m = f.species[f.state];
  if (f.hitLanded || f.t < m.windup || f.t >= m.windup + m.active) return null;
  if (isInvulnerable(foe)) return null;
  if (m.ground && isAirborne(foe)) return null;
  const dist = Math.hypot(foe.x - f.x, foe.z - f.z) - foe.species.radius;
  if (dist > m.range) return null;
  const off = Math.abs(wrap(angleTo(f, foe) - f.facing));
  if (m.arc < 360 && off > (m.arc / 2) * DEG) return null;
  return m;
}

function applyHit(world, i, m) {
  const f = world.fighters[i];
  const foe = world.fighters[1 - i];
  f.hitLanded = true;
  foe.hp = Math.max(0, foe.hp - m.damage);
  const a = angleTo(f, foe);
  foe.kbx = Math.cos(a) * m.knockback * KNOCKBACK_MULT;
  foe.kbz = Math.sin(a) * m.knockback * KNOCKBACK_MULT;
  foe.hitstun = m.hitstun;
  setState(foe, 'hit'); // 被打中會中斷對方的動作
  world.events.push({ type: 'hit', who: i, target: 1 - i, damage: m.damage, heavy: m === f.species.heavy, x: foe.x, z: foe.z });
}

// 兩隻不能重疊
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
  for (const o of OBSTACLES) {
    const c = obstacleClosest(o, f.x, f.z);
    const dx = f.x - c.x, dz = f.z - c.z;
    const d = Math.hypot(dx, dz) || 0.0001;
    const min = o.r + f.species.radius;
    if (d < min) {
      f.x = c.x + (dx / d) * min; f.z = c.z + (dz / d) * min;
      // 撞到障礙物時，朝障礙物的擊退速度歸零
      const dot = (f.kbx * dx + f.kbz * dz) / d;
      if (dot < 0) { f.kbx -= (dx / d) * dot; f.kbz -= (dz / d) * dot; }
    }
  }
}

// 不能走出場地
function confine(f) {
  const max = ARENA_RADIUS - f.species.radius;
  const d = Math.hypot(f.x, f.z);
  if (d > max) { f.x *= max / d; f.z *= max / d; }
}
