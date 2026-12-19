// 單人模式的 AI：用狀態機產生「跟玩家一樣格式」的輸入（沒有任何作弊：一樣要自己瞄準）
// 狀態：approach 接近 → circle 繞圈找機會 → attack 出招 → retreat 後撤
// 另外隨時會：看到對手蓄力就閃避／跳躍、看到對手收招破綻就反擊、繞開障礙物
import { moveTotal, obstacleClosest } from './combat.js';
import { OBSTACLES } from '../data/species.js';

export const DIFFICULTY = {
  easy:   { label: '簡單', reaction: 0.5,  dodgeChance: 0.12, jumpChance: 0.15, aggression: 0.45, heavyChance: 0.2,  punish: 0.15, aimError: 0.35 },
  normal: { label: '普通', reaction: 0.24, dodgeChance: 0.4,  jumpChance: 0.5,  aggression: 0.65, heavyChance: 0.3,  punish: 0.55, aimError: 0.12 },
  hard:   { label: '困難', reaction: 0.12, dodgeChance: 0.65, jumpChance: 0.8,  aggression: 0.8,  heavyChance: 0.35, punish: 0.9,  aimError: 0.04 },
};

export function createAI(rng, level = 'normal') {
  return { rng, cfg: DIFFICULTY[level], mode: 'approach', modeT: 0, circleDir: 1, think: 0, reacted: null };
}

// 把想走的方向加上「避開障礙物」的推力
function steer(f, mx, mz) {
  let ax = mx, az = mz;
  for (const o of OBSTACLES) {
    const c = obstacleClosest(o, f.x, f.z);
    const dx = f.x - c.x, dz = f.z - c.z;
    const d = Math.hypot(dx, dz);
    const clear = d - o.r - f.species.radius;
    if (clear < 3 && d > 0.001) {
      const w = (3 - clear) / 3;
      // 往側面繞（垂直於障礙物方向），比直接後退更自然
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
  const input = { mx: 0, mz: 0, light: false, heavy: false, dodge: false, jump: false };
  if (world.winner !== null || f.state === 'ko') return input;

  const dx = foe.x - f.x, dz = foe.z - f.z;
  const dist = Math.hypot(dx, dz);
  const ux = dx / (dist || 1), uz = dz / (dist || 1);
  const myReach = f.species.light.range + foe.species.radius;
  const foeReach = Math.max(foe.species.light.range, foe.species.heavy.range + foe.species.heavy.lunge * 0.6) + f.species.radius;

  const foeAttacking = foe.state === 'light' || foe.state === 'heavy';
  const foeMove = foeAttacking ? foe.species[foe.state] : null;

  // 1) 防守反應：對手蓄力中且打得到我
  if (foeMove && foe.t < foeMove.windup && dist < foeReach + 1 && ai.reacted !== foe) {
    if (ai.think <= 0) {
      ai.think = cfg.reaction;
      ai.reacted = foe; // 同一招只反應一次
      ai.reactedT = foe.t;
      if (foeMove.ground && rng() < cfg.jumpChance) return { ...input, jump: true, mx: -ux * 0.5, mz: -uz * 0.5 };
      if (rng() < cfg.dodgeChance) {
        const side = rng() < 0.5 ? 1 : -1;
        return { ...input, dodge: true, mx: -uz * side - ux * 0.4, mz: ux * side - uz * 0.4 };
      }
    }
  }
  if (!foeAttacking) ai.reacted = null;

  // 2) 抓破綻：對手在收招，而且我打得到
  const foeRecovering = foeMove && foe.t > foeMove.windup + foeMove.active;
  if ((foeRecovering || foe.state === 'hit') && dist < myReach + 0.5 && ai.think <= 0 && rng() < cfg.punish) {
    ai.think = cfg.reaction;
    return aim(ai, { ...input, [rng() < cfg.heavyChance ? 'heavy' : 'light']: true }, ux, uz);
  }

  switch (ai.mode) {
    case 'approach':
      Object.assign(input, steer(f, ux, uz));
      if (dist < myReach + 1.5) setMode(ai, rng() < cfg.aggression ? 'attack' : 'circle');
      break;
    case 'circle': {
      const keep = dist > myReach + 3 ? 0.6 : dist < myReach + 0.5 ? -0.5 : 0;
      Object.assign(input, steer(f, -uz * ai.circleDir * 0.8 + ux * keep, ux * ai.circleDir * 0.8 + uz * keep));
      if (ai.modeT > 0.5 + rng() * 1.0) setMode(ai, dist < myReach + 2 ? 'attack' : 'approach');
      break;
    }
    case 'attack':
      if (dist > myReach) Object.assign(input, steer(f, ux, uz));
      else if (ai.think <= 0 && (f.state === 'idle' || f.state === 'walk')) {
        ai.think = cfg.reaction + 0.15;
        aim(ai, input, ux, uz);
        if (rng() < cfg.heavyChance) input.heavy = true; else input.light = true;
        ai.pending = true;
      }
      if (ai.pending && (f.state === 'light' || f.state === 'heavy') && f.t > moveTotal(f.species[f.state]) * 0.9) {
        ai.pending = false;
        setMode(ai, rng() < 0.5 ? 'retreat' : 'circle');
      }
      if (ai.modeT > 2.5) setMode(ai, 'circle');
      break;
    case 'retreat':
      Object.assign(input, steer(f, -ux, -uz));
      if (ai.modeT > 0.4 + rng() * 0.5) setMode(ai, 'circle');
      break;
  }
  return input;
}

// 出招方向 = 對手方向 + 依難度的瞄準誤差
function aim(ai, input, ux, uz) {
  const err = (ai.rng() * 2 - 1) * ai.cfg.aimError;
  const a = Math.atan2(uz, ux) + err;
  input.mx = Math.cos(a); input.mz = Math.sin(a);
  return input;
}

function setMode(ai, mode) {
  ai.mode = mode;
  ai.modeT = 0;
  if (mode === 'circle') ai.circleDir = ai.rng() < 0.5 ? 1 : -1;
}
