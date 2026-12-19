import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES, ARENA_RADIUS, OBSTACLES } from '../src/data/species.js';
import { createWorld, step, moveTotal, obstacleClosest } from '../src/game/combat.js';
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

test('跳起來可以躲過貼地招式（甩尾）', () => {
  const w = faceOff(3);
  step(w, [{ ...idle, heavy: true }, idle], DT);
  run(w, [idle, idle], SPECIES.trex.heavy.windup - 0.1);
  step(w, [idle, { ...idle, jump: true }], DT);
  run(w, [idle, idle], 0.9);
  assert.equal(w.fighters[1].hp, SPECIES.triceratops.hp);
});

test('站著不跳就會被甩尾打到', () => {
  const w = faceOff(3);
  step(w, [{ ...idle, heavy: true }, idle], DT);
  run(w, [idle, idle], 1.2);
  assert.equal(w.fighters[1].hp, SPECIES.triceratops.hp - SPECIES.trex.heavy.damage);
});

test('沒有自動瞄準：背對對手咬不到', () => {
  const w = faceOff(3);
  w.fighters[0].facing = Math.PI; // 背對
  step(w, [{ ...idle, light: true }, idle], DT);
  run(w, [idle, idle], 0.7);
  assert.equal(w.fighters[1].hp, SPECIES.triceratops.hp);
});

test('出招時推搖桿可以決定方向', () => {
  const w = faceOff(3);
  w.fighters[0].facing = Math.PI;
  step(w, [{ mx: 1, mz: 0, light: true }, idle], DT);
  run(w, [idle, idle], 0.7);
  assert.equal(w.fighters[1].hp, SPECIES.triceratops.hp - SPECIES.trex.light.damage);
});

test('出招時還能移動', () => {
  const w = faceOff(10);
  step(w, [{ mx: 0, mz: 1, light: true }, idle], DT);
  run(w, [{ mx: 0, mz: 1 }, idle], 0.4);
  assert.ok(w.fighters[0].z > 0.5, `z=${w.fighters[0].z}`);
  assert.equal(w.fighters[0].state, 'light');
});

test('穿不過障礙物', () => {
  const w = createWorld(SPECIES.trex, SPECIES.triceratops);
  const rock = OBSTACLES.find((o) => o.type === 'rock');
  const f = w.fighters[0];
  f.x = rock.x - rock.r - 3; f.z = rock.z;
  run(w, [{ mx: 1, mz: 0 }, idle], 3);
  for (const o of OBSTACLES) {
    const c = obstacleClosest(o, f.x, f.z);
    assert.ok(Math.hypot(f.x - c.x, f.z - c.z) >= o.r + f.species.radius - 0.05);
  }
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

function aiMatch(seed, a = SPECIES.trex, b = SPECIES.triceratops, levels = ['normal', 'normal']) {
  const rng = createRng(seed);
  const w = createWorld(a, b);
  const ais = [createAI(rng, levels[0]), createAI(rng, levels[1])];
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

test('AI 對打：每場都會分出勝負，時間合理，暴龍與三角龍勝率不失衡', () => {
  let trexWins = 0, total = 0;
  const N = 200;
  for (let s = 1; s <= N; s++) {
    const swap = s % 2 === 0; // 輪流換邊
    const r = swap ? aiMatch(s, SPECIES.triceratops, SPECIES.trex) : aiMatch(s);
    assert.notEqual(r.winner, null, `seed ${s} 3 分鐘沒打完`);
    if ((r.winner === 0) !== swap) trexWins++;
    total += r.t;
  }
  const avg = total / N;
  console.log(`  暴龍 ${trexWins} 勝 / 三角龍 ${N - trexWins} 勝，平均 ${avg.toFixed(1)} 秒`);
  assert.ok(trexWins / N > 0.35 && trexWins / N < 0.65, '勝率應在 35%~65%');
  assert.ok(avg > 15 && avg < 120, '平均一場應在 15~120 秒');
});

test('難度有差：困難 AI 大多會贏簡單 AI', () => {
  let hardWins = 0;
  const N = 60;
  for (let s = 1; s <= N; s++) {
    const swap = s % 2 === 0;
    const r = aiMatch(s, SPECIES.trex, SPECIES.trex, swap ? ['easy', 'hard'] : ['hard', 'easy']);
    if ((r.winner === 0) !== swap) hardWins++;
  }
  console.log(`  困難 vs 簡單：困難贏 ${hardWins}/${N}`);
  assert.ok(hardWins / N > 0.7);
});
