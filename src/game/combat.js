// 即時戰鬥的純邏輯：只處理數字（XZ 平面座標），不碰 three.js 或畫面
// 每一幀呼叫 step(world, inputs, dt)；畫面層只負責「讀」world 來畫
import { ARENA_RADIUS } from '../data/species.js';

const DEG = Math.PI / 180;
const LOCK_RANGE = 9; // 出招時自動轉向對手的距離（手機上不用精準瞄準）

export function createFighter(species, x, z, facing) {
  return {
    species, x, z, facing,
    hp: species.hp,
    state: 'idle',   // idle | walk | light | heavy | dodge | hit | ko
    t: 0,            // 目前狀態已經過的秒數
    hitLanded: false,
    dodgeCd: 0,
    dodgeDir: { x: 0, z: 0 },
    kbx: 0, kbz: 0,  // 擊退速度
    moveSpeed: 0,    // 0..1，給走路動畫用
  };
}

export function createWorld(speciesA, speciesB) {
  return {
    fighters: [
      createFighter(speciesA, -4, 0, 0),
      createFighter(speciesB, 4, 0, Math.PI),
    ],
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

const canAct = (f) => f.state === 'idle' || f.state === 'walk';

function setState(f, state) {
  f.state = state;
  f.t = 0;
  f.hitLanded = false;
}

/**
 * inputs[i] = { mx, mz, light, heavy, dodge }
 * mx/mz：世界座標的移動方向（長度 0..1，畫面層已把搖桿換成世界方向）
 * light/heavy/dodge：這一幀「剛按下」才是 true
 */
export function step(world, inputs, dt) {
  world.events = [];
  if (world.winner !== null) {
    world.fighters.forEach((f) => { f.t += dt; });
    return world;
  }
  world.time += dt;

  world.fighters.forEach((f, i) => {
    const foe = world.fighters[1 - i];
    const inp = inputs[i] ?? {};
    const s = f.species;
    f.t += dt;
    f.dodgeCd = Math.max(0, f.dodgeCd - dt);

    // 擊退速度遞減
    f.x += f.kbx * dt; f.z += f.kbz * dt;
    const decay = Math.exp(-8 * dt);
    f.kbx *= decay; f.kbz *= decay;

    // 狀態結束
    if ((f.state === 'light' || f.state === 'heavy') && f.t >= moveTotal(s[f.state])) setState(f, 'idle');
    if (f.state === 'dodge' && f.t >= s.dodge.duration) setState(f, 'idle');
    if (f.state === 'hit' && f.t >= f.hitstun) setState(f, 'idle');

    // 新動作
    if (canAct(f)) {
      if (inp.dodge && f.dodgeCd <= 0) {
        let dx = inp.mx ?? 0, dz = inp.mz ?? 0;
        const len = Math.hypot(dx, dz);
        if (len < 0.2) { // 沒推搖桿 → 往後跳離對手
          const a = angleTo(foe, f); dx = Math.cos(a); dz = Math.sin(a);
        } else { dx /= len; dz /= len; }
        f.dodgeDir = { x: dx, z: dz };
        f.dodgeCd = s.dodge.cooldown;
        setState(f, 'dodge');
        world.events.push({ type: 'dodge', who: i });
      } else if (inp.heavy || inp.light) {
        const kind = inp.heavy ? 'heavy' : 'light';
        if (Math.hypot(foe.x - f.x, foe.z - f.z) < LOCK_RANGE) f.facing = angleTo(f, foe);
        setState(f, kind);
        world.events.push({ type: 'attack', who: i, move: kind, sfx: s[kind].sfx });
      }
    }

    // 移動
    f.moveSpeed = 0;
    if (canAct(f)) {
      const mx = inp.mx ?? 0, mz = inp.mz ?? 0;
      const mag = Math.min(1, Math.hypot(mx, mz));
      if (mag > 0.15) {
        const dir = Math.atan2(mz, mx);
        turnToward(f, dir, s.turnRate * dt);
        f.x += Math.cos(dir) * s.speed * mag * dt;
        f.z += Math.sin(dir) * s.speed * mag * dt;
        f.moveSpeed = mag;
        f.state = 'walk';
      } else {
        f.state = 'idle';
        turnToward(f, angleTo(f, foe), s.turnRate * 0.5 * dt); // 站著時慢慢面向對手
      }
    } else if (f.state === 'dodge') {
      const v = s.dodge.distance / s.dodge.duration;
      f.x += f.dodgeDir.x * v * dt; f.z += f.dodgeDir.z * v * dt;
    } else if (f.state === 'light' || f.state === 'heavy') {
      const m = s[f.state];
      if (f.t >= m.windup && f.t < m.windup + m.active && m.lunge > 0) {
        const v = m.lunge / m.active;
        f.x += Math.cos(f.facing) * v * dt; f.z += Math.sin(f.facing) * v * dt;
      }
    }
  });

  // 命中判定（兩邊都移動完才判定，順序不影響結果）
  const hits = world.fighters.map((f, i) => checkHit(f, world.fighters[1 - i]));
  hits.forEach((hit, i) => { if (hit) applyHit(world, i, hit); });

  for (let k = 0; k < 4; k++) { // 擠到牆邊時多迭代幾次，讓「不重疊」和「不出界」同時成立
    separate(world.fighters);
    world.fighters.forEach(confine);
  }

  world.fighters.forEach((f, i) => {
    if (f.hp <= 0 && f.state !== 'ko') {
      setState(f, 'ko');
      world.events.push({ type: 'ko', who: i });
    }
  });
  const ko = world.fighters.map((f) => f.state === 'ko');
  if (ko[0] || ko[1]) world.winner = ko[0] && ko[1] ? 1 : ko[0] ? 1 : 0; // 同時倒下算對手贏（極少發生）
  return world;
}

function checkHit(f, foe) {
  if (f.state !== 'light' && f.state !== 'heavy') return null;
  const m = f.species[f.state];
  if (f.hitLanded || f.t < m.windup || f.t >= m.windup + m.active) return null;
  if (isInvulnerable(foe)) return null;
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
  foe.kbx = Math.cos(a) * m.knockback * 2;
  foe.kbz = Math.sin(a) * m.knockback * 2;
  foe.hitstun = m.hitstun;
  setState(foe, 'hit'); // 被打中會中斷對方的蓄力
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

// 不能走出場地
function confine(f) {
  const max = ARENA_RADIUS - f.species.radius;
  const d = Math.hypot(f.x, f.z);
  if (d > max) { f.x *= max / d; f.z *= max / d; }
}
