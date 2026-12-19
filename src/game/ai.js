// 單人模式的 AI：用簡單狀態機產生「跟玩家一樣格式」的輸入
// 狀態：approach 接近 → circle 繞圈找機會 → attack 出招 → retreat 後撤
import { moveTotal } from './combat.js';

export const DIFFICULTY = {
  easy:   { reaction: 0.45, dodgeChance: 0.15, aggression: 0.45, heavyChance: 0.2 },
  normal: { reaction: 0.28, dodgeChance: 0.35, aggression: 0.6,  heavyChance: 0.3 },
  hard:   { reaction: 0.16, dodgeChance: 0.6,  aggression: 0.75, heavyChance: 0.35 },
};

export function createAI(rng, level = 'normal') {
  return { rng, cfg: DIFFICULTY[level], mode: 'approach', modeT: 0, circleDir: 1, think: 0, pending: null };
}

export function aiInput(ai, world, me, dt = 1 / 60) {
  const f = world.fighters[me];
  const foe = world.fighters[1 - me];
  const { rng, cfg } = ai;
  ai.modeT += dt;
  ai.think -= dt;
  const input = { mx: 0, mz: 0, light: false, heavy: false, dodge: false };
  if (world.winner !== null || f.state === 'ko') return input;

  const dx = foe.x - f.x, dz = foe.z - f.z;
  const dist = Math.hypot(dx, dz);
  const ux = dx / (dist || 1), uz = dz / (dist || 1);
  const reach = Math.max(f.species.light.range, f.species.heavy.range * 0.8) + foe.species.radius;

  // 看到對手在蓄力且在範圍內 → 有機率閃（有反應時間）
  const foeAttacking = foe.state === 'light' || foe.state === 'heavy';
  if (foeAttacking && foe.t < foe.species[foe.state].windup && dist < reach + 1.5 && ai.think <= 0) {
    ai.think = cfg.reaction;
    if (rng() < cfg.dodgeChance) {
      // 往側面閃
      const side = rng() < 0.5 ? 1 : -1;
      return { ...input, mx: -uz * side - ux * 0.4, mz: ux * side - uz * 0.4, dodge: true };
    }
  }

  switch (ai.mode) {
    case 'approach':
      input.mx = ux; input.mz = uz;
      if (dist < reach + 1.2) setMode(ai, rng() < cfg.aggression ? 'attack' : 'circle');
      break;
    case 'circle': {
      // 繞著對手走，順便保持距離
      const keep = dist > reach + 2 ? 0.5 : dist < reach ? -0.4 : 0;
      input.mx = -uz * ai.circleDir * 0.8 + ux * keep;
      input.mz = ux * ai.circleDir * 0.8 + uz * keep;
      if (ai.modeT > 0.6 + rng() * 1.2) setMode(ai, dist < reach + 1.5 ? 'attack' : 'approach');
      break;
    }
    case 'attack':
      if (dist > reach) { input.mx = ux; input.mz = uz; }
      else if (ai.think <= 0) {
        ai.think = cfg.reaction + 0.1;
        if (rng() < cfg.heavyChance) input.heavy = true; else input.light = true;
        ai.pending = 'retreat';
      }
      if (ai.pending && (f.state === 'light' || f.state === 'heavy') && f.t > moveTotal(f.species[f.state]) * 0.9) {
        ai.pending = null;
        setMode(ai, rng() < 0.5 ? 'retreat' : 'circle');
      }
      if (ai.modeT > 2.5) setMode(ai, 'circle');
      break;
    case 'retreat':
      input.mx = -ux; input.mz = -uz;
      if (ai.modeT > 0.5 + rng() * 0.5) setMode(ai, 'circle');
      break;
  }
  return input;
}

function setMode(ai, mode) {
  ai.mode = mode;
  ai.modeT = 0;
  if (mode === 'circle') ai.circleDir = ai.rng() < 0.5 ? 1 : -1;
}
