import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES, ARENA_RADIUS } from '../src/data/species.js';
import { createWorld, step, moveTotal } from '../src/game/combat.js';
import { createAI, aiInput } from '../src/game/ai.js';
import { createRng } from '../src/game/rng.js';

const DT = 1 / 60;
const idle = { mx: 0, mz: 0 };
const run = (w, inputs, sec) => { for (let i = 0; i < Math.round(sec / DT); i++) step(w, inputs, DT); };

function faceOff(dist) {
  const w = createWorld(SPECIES.trex, SPECIES.triceratops);
  w.fighters[0].x = 0; w.fighters[0].z = 0; w.fighters[0].facing = 0;
  w.fighters[1].x = dist; w.fighters[1].z = 0; w.fighters[1].facing = Math.PI;
  return w;
}

test('近距離輕攻擊會命中並扣血', () => {
  const w = faceOff(3);
  step(w, [{ ...idle, light: true }, idle], DT);
  run(w, [idle, idle], 0.6);
  assert.equal(w.fighters[1].hp, SPECIES.triceratops.hp - SPECIES.trex.light.damage);
});

test('一招只會命中一次', () => {
  const w = faceOff(3);
  step(w, [{ ...idle, light: true }, idle], DT);
  run(w, [idle, idle], moveTotal(SPECIES.trex.light));
  assert.equal(SPECIES.triceratops.hp - w.fighters[1].hp, SPECIES.trex.light.damage);
});

test('距離太遠打不到', () => {
  const w = faceOff(9);
  step(w, [{ ...idle, light: true }, idle], DT);
  run(w, [idle, idle], 0.8);
  assert.equal(w.fighters[1].hp, SPECIES.triceratops.hp);
});

test('閃避無敵時間內不會被打中', () => {
  const w = faceOff(3);
  const m = SPECIES.trex.light;
  step(w, [{ ...idle, light: true }, idle], DT);
  // 在暴龍判定出來前一刻往側面閃
  run(w, [idle, idle], m.windup - 0.05);
  step(w, [idle, { mx: 0, mz: 1, dodge: true }], DT);
  run(w, [idle, idle], 0.5);
  assert.equal(w.fighters[1].hp, SPECIES.triceratops.hp);
});

test('閃避有冷卻時間', () => {
  const w = faceOff(6);
  step(w, [idle, { mx: 0, mz: 1, dodge: true }], DT);
  run(w, [idle, idle], SPECIES.triceratops.dodge.duration + 0.05);
  step(w, [idle, { mx: 0, mz: 1, dodge: true }], DT);
  assert.notEqual(w.fighters[1].state, 'dodge');
});

test('被打中會中斷對方蓄力', () => {
  const w = faceOff(3);
  step(w, [{ ...idle, light: true }, { ...idle, heavy: true }], DT); // 三角龍衝撞蓄力較久
  run(w, [idle, idle], 0.45);
  assert.equal(w.fighters[0].hp, SPECIES.trex.hp, '暴龍不該被打到');
});

test('走不出場地、兩隻不會重疊', () => {
  const w = faceOff(3);
  run(w, [{ mx: -1, mz: 0 }, { mx: -1, mz: 0 }], 8);
  for (const f of w.fighters) assert.ok(Math.hypot(f.x, f.z) <= ARENA_RADIUS - f.species.radius + 1e-6);
  const [a, b] = w.fighters;
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= a.species.radius + b.species.radius - 0.05);
});

test('血量歸零會倒下並決定勝負', () => {
  const w = faceOff(3);
  w.fighters[1].hp = 1;
  step(w, [{ ...idle, light: true }, idle], DT);
  run(w, [idle, idle], 0.6);
  assert.equal(w.fighters[1].state, 'ko');
  assert.equal(w.winner, 0);
});

function aiMatch(seed, a = SPECIES.trex, b = SPECIES.triceratops, level = 'normal') {
  const rng = createRng(seed);
  const w = createWorld(a, b);
  const ais = [createAI(rng, level), createAI(rng, level)];
  let t = 0;
  while (w.winner === null && t < 180) {
    step(w, [aiInput(ais[0], w, 0, DT), aiInput(ais[1], w, 1, DT)], DT);
    t += DT;
  }
  return { winner: w.winner, t, hp: w.fighters.map((f) => f.hp) };
}

test('同一個種子 → 同樣結果（可重現）', () => {
  assert.deepEqual(aiMatch(7), aiMatch(7));
});

test('AI 對打：每場都會分出勝負，時間合理，雙方勝率不失衡', () => {
  let wins = [0, 0], total = 0;
  const N = 200;
  for (let s = 1; s <= N; s++) {
    const r = aiMatch(s);
    assert.notEqual(r.winner, null, `seed ${s} 3 分鐘沒打完`);
    wins[r.winner]++; total += r.t;
  }
  const avg = total / N;
  console.log(`  暴龍 ${wins[0]} 勝 / 三角龍 ${wins[1]} 勝，平均 ${avg.toFixed(1)} 秒`);
  assert.ok(wins[0] / N > 0.3 && wins[0] / N < 0.7, '勝率應在 30%~70%');
  assert.ok(avg > 15 && avg < 120, '平均一場應在 15~120 秒');
});
