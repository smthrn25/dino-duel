// 單人模式的 AI：用狀態機產生「跟玩家一樣格式」的輸入，沒有作弊（看到的資訊跟玩家一樣）
// 會做的事：靠近／繞圈／後撤、防禦、完美格擋、閃避、抓防禦中的對手、連段、抓破綻、放必殺、繞開障礙物
import { threat, currentMove } from './combat.js';
import { OBSTACLES, RULES } from '../data/species.js';
import { obstacleClosest } from './combat.js';

export const DIFFICULTY = {
  easy:   { label: '簡單', reaction: 0.45, blockChance: 0.25, parryChance: 0.0,  dodgeChance: 0.1,  grabChance: 0.2, comboChance: 0.35, aggression: 0.45, heavyChance: 0.2,  punish: 0.2,  specialUse: 0.4 },
  normal: { label: '普通', reaction: 0.24, blockChance: 0.5,  parryChance: 0.15, dodgeChance: 0.25, grabChance: 0.5, comboChance: 0.7,  aggression: 0.65, heavyChance: 0.28, punish: 0.6,  specialUse: 0.8 },
  hard:   { label: '困難', reaction: 0.13, blockChance: 0.7,  parryChance: 0.45, dodgeChance: 0.4,  grabChance: 0.8, comboChance: 0.95, aggression: 0.8,  heavyChance: 0.32, punish: 0.9,  specialUse: 1.0 },
};

export function createAI(rng, level = 'normal') {
  return { rng, cfg: DIFFICULTY[level], mode: 'approach', modeT: 0, circleDir: 1, think: 0, guarding: false, decided: null, comboT: 0 };
}

function steer(f, mx, mz) {
  let ax = mx, az = mz;
  for (const o of OBSTACLES) {
    const c = obstacleClosest(o, f.x, f.z);
    const dx = f.x - c.x, dz = f.z - c.z;
    const d = Math.hypot(dx, dz);
    const clear = d - o.r - f.species.radius;
    if (clear < 3 && d > 0.001) {
      const w = (3 - clear) / 3;
      const side = (-dz * mx + dx * mz) >= 0 ? 1 : -1;
      ax += (dx / d) * w * 0.6 + (-dz / d) * side * w * 0.9;
      az += (dz / d) * w * 0.6 + (dx / d) * side * w * 0.9;
    }
  }
  const l = Math.hypot(ax, az);
  return l > 1 ? { mx: ax / l, mz: az / l } : { mx: ax, mz: az };
}

export function aiInput(ai, world, me, dt = 1 / 60) {
  const f = world.fighters[me];
  const foe = world.fighters[1 - me];
  const { rng, cfg } = ai;
  ai.modeT += dt;
  ai.think -= dt;
  const input = { mx: 0, mz: 0, light: false, heavy: false, grab: false, special: false, dodge: false, guard: false };
  if (world.winner !== null || f.state === 'ko') return input;

  const dx = foe.x - f.x, dz = foe.z - f.z;
  const dist = Math.hypot(dx, dz);
  const ux = dx / (dist || 1), uz = dz / (dist || 1);
  const reach = f.species.combo[0].range + foe.species.radius;
  const free = f.state === 'idle' || f.state === 'walk' || f.state === 'block';

  // 1) 防守：對手的招快打到了，而且我在範圍內
  const th = threat(foe);
  const foeReach = th?.move ? (th.move.range ?? 3) + (th.move.lunge ?? 0) + f.species.radius + 0.5
    : th?.grab ? foe.species.grab.range + f.species.radius + 0.3 : 0;
  if (th && th.timeToHit > -0.05 && dist < (th.roar ? (th.move.roarRange + 1) : foeReach)) {
    if (ai.decided !== foe.state + foe.comboStep + (foe.state === 'special' ? Math.floor(foe.t * 2) : '')) {
      ai.decided = foe.state + foe.comboStep + (foe.state === 'special' ? Math.floor(foe.t * 2) : '');
      const r = rng();
      // 反應時間：太晚發現就來不及
      if (th.timeToHit < cfg.reaction * 0.5) ai.plan = 'none';
      else if (th.roar || th.grab) ai.plan = r < cfg.dodgeChance * 1.6 ? 'dodge' : (th.grab && r < 0.5 ? 'jab' : 'none');
      else if (r < cfg.parryChance) ai.plan = 'parry';
      else if (r < cfg.parryChance + cfg.blockChance) ai.plan = 'block';
      else if (r < cfg.parryChance + cfg.blockChance + cfg.dodgeChance) ai.plan = 'dodge';
      else ai.plan = 'none';
    }
    if (free) {
      if (ai.plan === 'block') { input.guard = true; ai.guarding = true; return input; }
      if (ai.plan === 'parry') {
        if (th.timeToHit <= RULES.parryWindow * 0.7) { input.guard = true; ai.guarding = true; }
        return input;
      }
      if (ai.plan === 'dodge' && th.timeToHit < 0.25) {
        ai.plan = 'none';
        const side = rng() < 0.5 ? 1 : -1;
        return { ...input, dodge: true, mx: -uz * side - ux * 0.5, mz: ux * side - uz * 0.5 };
      }
      if (ai.plan === 'jab') { ai.plan = 'none'; return { ...input, light: true }; }
    }
  } else {
    ai.decided = null;
    // 對手還在連段中途：繼續擋
    if (ai.guarding && foe.state === 'light' && foe.comboStep < 2 && rng() < 0.97) { input.guard = true; return input; }
    ai.guarding = false;
  }

  // 2) 連段：自己的輕攻擊打中了就接下一段
  if (f.state === 'light' && f.comboStep < f.species.combo.length - 1) {
    const m = currentMove(f);
    if (f.t > m.windup + m.active * 0.5 && (foe.state === 'hit' || foe.state === 'block') && ai.comboT <= 0) {
      ai.comboT = 0.3;
      if (rng() < cfg.comboChance) input.light = true;
    }
  }
  ai.comboT -= dt;
  if (!free) return input;

  // 3) 必殺技
  if (f.species.special && f.energy >= RULES.energyMax && ai.think <= 0) {
    const sp = f.species.special;
    const ok = sp.type === 'roar' ? dist < sp.roarRange * 0.8 : dist < 10;
    if (ok && rng() < cfg.specialUse * 0.05) { ai.think = cfg.reaction; return { ...input, special: true }; }
  }

  // 4) 對手在防禦：靠近抓
  if (foe.state === 'block' && ai.think <= 0) {
    if (dist < f.species.grab.range + foe.species.radius + 0.2) {
      ai.think = cfg.reaction + 0.2;
      if (rng() < cfg.grabChance) return { ...input, grab: true };
    } else Object.assign(input, steer(f, ux, uz));
  }

  // 5) 抓破綻：對手在收招、抓空、踉蹌、起身後
  const fm = currentMove(foe);
  const recovering = (fm && foe.t > fm.windup + fm.active) || foe.state === 'grabWhiff' || foe.state === 'hit' || foe.state === 'stun';
  if (recovering && dist < reach + 0.6 && ai.think <= 0) {
    ai.think = cfg.reaction;
    if (rng() < cfg.punish) return { ...input, [rng() < cfg.heavyChance ? 'heavy' : 'light']: true };
  }

  switch (ai.mode) {
    case 'approach':
      Object.assign(input, steer(f, ux, uz));
      if (dist < reach + 1.5) setMode(ai, rng() < cfg.aggression ? 'attack' : 'circle');
      break;
    case 'circle': {
      const keep = dist > reach + 3 ? 0.6 : dist < reach + 0.5 ? -0.5 : 0;
      Object.assign(input, steer(f, -uz * ai.circleDir * 0.8 + ux * keep, ux * ai.circleDir * 0.8 + uz * keep));
      if (ai.modeT > 0.5 + rng() * 1.0) setMode(ai, dist < reach + 2 ? 'attack' : 'approach');
      break;
    }
    case 'attack':
      if (dist > reach) Object.assign(input, steer(f, ux, uz));
      else if (ai.think <= 0) {
        ai.think = cfg.reaction + 0.2;
        const r = rng();
        if (r < 0.12 * cfg.grabChance) input.grab = true;
        else if (r < 0.12 * cfg.grabChance + cfg.heavyChance) input.heavy = true;
        else input.light = true;
        setMode(ai, 'press');
      }
      if (ai.modeT > 2.5) setMode(ai, 'circle');
      break;
    case 'press': // 出完招：看情況後撤或繞圈
      if (ai.modeT > 0.7) setMode(ai, rng() < 0.4 ? 'retreat' : 'circle');
      break;
    case 'retreat':
      Object.assign(input, steer(f, -ux, -uz));
      if (ai.modeT > 0.4 + rng() * 0.5) setMode(ai, 'circle');
      break;
  }
  return input;
}

function setMode(ai, mode) {
  ai.mode = mode;
  ai.modeT = 0;
  if (mode === 'circle') ai.circleDir = ai.rng() < 0.5 ? 1 : -1;
}
