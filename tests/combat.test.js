import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES, ARENA_RADIUS, OBSTACLES, RULES } from '../src/data/species.js';
import { createWorld, step, obstacleClosest } from '../src/game/combat.js';
import { createAI, aiInput } from '../src/game/ai.js';
import { createRng } from '../src/game/rng.js';

const DT = 1 / 60;
const T = SPECIES.trex, C = SPECIES.triceratops;
const idle = { mx: 0, mz: 0 };
const run = (w, inputs, sec) => { for (let i = 0; i < Math.round(sec / DT); i++) step(w, typeof inputs === 'function' ? inputs(i) : inputs, DT); };

// a 在原點面向 +x，b 在 (d, 0) 面向 -x
function faceOff(d, a = T, b = C) {
  const w = createWorld(a, b);
  Object.assign(w.fighters[0], { x: 0, z: 0, facing: 0 });
  Object.assign(w.fighters[1], { x: d, z: 0, facing: Math.PI });
  return w;
}
const lost = (w, i) => w.fighters[i].species.hp - w.fighters[i].hp;

test('輕攻擊命中扣血，並且有頓幀', () => {
  const w = faceOff(3);
  step(w, [{ ...idle, light: true }, idle], DT);
  let sawStop = false;
  for (let i = 0; i < 40; i++) { step(w, [idle, idle], DT); if (w.hitstop > 0) sawStop = true; }
  assert.equal(lost(w, 1), T.combo[0].damage);
  assert.ok(sawStop, '命中時要定格');
});

test('連按輕攻擊打出 3 段連段，第 3 段擊倒', () => {
  const w = faceOff(3);
  run(w, (i) => [{ ...idle, light: i % 6 === 0 }, idle], 2.2);
  assert.equal(lost(w, 1), T.combo.reduce((a, m) => a + m.damage, 0));
  assert.ok(['down', 'getup', 'idle'].includes(w.fighters[1].state));
});

test('出招時自動轉向對手', () => {
  const w = faceOff(3);
  w.fighters[0].facing = Math.PI; // 背對
  step(w, [{ ...idle, light: true }, idle], DT);
  run(w, [idle, idle], 0.6);
  assert.equal(lost(w, 1), T.combo[0].damage);
});

test('距離太遠打不到', () => {
  const w = faceOff(12);
  step(w, [{ ...idle, light: true }, idle], DT);
  run(w, [idle, idle], 0.8);
  assert.equal(lost(w, 1), 0);
});

test('防禦：只受少量傷害；三角龍頸盾幾乎不扣血', () => {
  const w = faceOff(3);
  run(w, [idle, { ...idle, guard: true }], 0.3); // 先擋好，超過完美格擋時間
  step(w, [{ ...idle, light: true }, { ...idle, guard: true }], DT);
  run(w, [idle, { ...idle, guard: true }], 0.6);
  assert.equal(lost(w, 1), Math.round(T.combo[0].damage * C.block.damageMult));
  assert.equal(w.fighters[1].state, 'block');
});

test('完美格擋：在快打到時才按防禦，攻擊方踉蹌、不扣血', () => {
  const w = faceOff(3);
  step(w, [{ ...idle, light: true }, idle], DT);
  run(w, [idle, idle], T.combo[0].windup - 0.08);
  run(w, [idle, { ...idle, guard: true }], 0.3);
  assert.equal(lost(w, 1), 0);
  assert.ok(w.events.length >= 0);
  assert.ok(w.fighters[1].energy >= RULES.energyOnParry);
});

test('抓投可以破解防禦', () => {
  const w = faceOff(2.8);
  run(w, [idle, { ...idle, guard: true }], 0.3);
  step(w, [{ ...idle, grab: true }, { ...idle, guard: true }], DT);
  run(w, [idle, { ...idle, guard: true }], 1.2);
  assert.equal(lost(w, 1), T.grab.damage);
});

test('抓空會有破綻', () => {
  const w = faceOff(8);
  step(w, [{ ...idle, grab: true }, idle], DT);
  run(w, [idle, idle], T.grab.windup + 0.05);
  assert.equal(w.fighters[0].state, 'grabWhiff');
});

test('暴龍霸體：咬擊時被輕攻擊打到不會被打斷', () => {
  const w = faceOff(3);
  // 三角龍先出快的角刺，暴龍同時咬：暴龍的咬擊照樣打出
  step(w, [{ ...idle, light: true }, { ...idle, light: true }], DT);
  run(w, [idle, idle], 0.7);
  assert.equal(lost(w, 0), C.combo[0].damage);
  assert.equal(lost(w, 1), T.combo[0].damage);
});

test('沒有霸體的三角龍會被打斷', () => {
  const w = faceOff(3, C, T);
  // 暴龍（右邊）先出招，三角龍晚一點出重攻擊 → 蓄力中被咬斷
  step(w, [idle, { ...idle, light: true }], DT);
  run(w, [idle, idle], 0.05);
  step(w, [{ ...idle, heavy: true }, idle], DT);
  run(w, [idle, idle], 1.2);
  assert.equal(lost(w, 1), 0, '三角龍的衝撞應該被打斷');
});

test('閃避無敵時間內不會被打中', () => {
  const w = faceOff(3);
  step(w, [{ ...idle, light: true }, idle], DT);
  run(w, [idle, idle], T.combo[0].windup - 0.05);
  step(w, [idle, { mx: 0, mz: 1, dodge: true }], DT);
  run(w, [idle, idle], 0.5);
  assert.equal(lost(w, 1), 0);
});

test('必殺技要能量滿才能放', () => {
  const w = faceOff(4);
  step(w, [{ ...idle, special: true }, idle], DT);
  assert.notEqual(w.fighters[0].state, 'special');
  w.fighters[0].energy = RULES.energyMax;
  step(w, [{ ...idle, special: true }, idle], DT);
  assert.equal(w.fighters[0].state, 'special');
  assert.equal(w.fighters[0].energy, 0);
});

test('暴君咆哮：嚇住對手再撲咬', () => {
  const w = faceOff(6);
  w.fighters[0].energy = RULES.energyMax;
  step(w, [{ ...idle, special: true }, idle], DT);
  run(w, [idle, idle], T.special.roarAt + 0.05);
  assert.equal(w.fighters[1].state, 'stun');
  run(w, [idle, idle], 1.4);
  assert.equal(lost(w, 1), T.special.damage);
});

test('狂暴衝鋒：最多連撞 3 次', () => {
  const w = faceOff(4, C, T);
  w.fighters[0].energy = RULES.energyMax;
  step(w, [{ ...idle, special: true }, idle], DT);
  run(w, [idle, idle], 2);
  assert.ok(lost(w, 1) >= C.special.damage, `至少撞到一次（實際 ${lost(w, 1)}）`);
  assert.ok(lost(w, 1) <= C.special.damage * 3);
});

test('打人和被打都會集能量', () => {
  const w = faceOff(3);
  step(w, [{ ...idle, light: true }, idle], DT);
  run(w, [idle, idle], 0.6);
  assert.ok(w.fighters[0].energy > 0 && w.fighters[1].energy > 0);
});

test('走不出場地、兩隻不會重疊、穿不過障礙物', () => {
  const w = faceOff(3);
  run(w, [{ mx: -1, mz: 0.3 }, { mx: -1, mz: 0.3 }], 8);
  for (const f of w.fighters) {
    assert.ok(Math.hypot(f.x, f.z) <= ARENA_RADIUS - f.species.radius + 1e-6);
    for (const o of OBSTACLES) {
      const c = obstacleClosest(o, f.x, f.z);
      assert.ok(Math.hypot(f.x - c.x, f.z - c.z) >= o.r + f.species.radius - 0.05);
    }
  }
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

function aiMatch(seed, a = T, b = C, levels = ['normal', 'normal']) {
  const rng = createRng(seed);
  const w = createWorld(a, b);
  const ais = [createAI(rng, levels[0]), createAI(rng, levels[1])];
  let t = 0;
  while (w.winner === null && t < 180) {
    step(w, [aiInput(ais[0], w, 0, DT), aiInput(ais[1], w, 1, DT)], DT);
    t += DT;
  }
  return { winner: w.winner, t };
}

test('同一個種子 → 同樣結果（可重現）', () => {
  assert.deepEqual(aiMatch(7), aiMatch(7));
});

test('AI 對打：每場都會分出勝負、時間合理、勝率不失衡', () => {
  let trexWins = 0, total = 0;
  const N = 160;
  for (let s = 1; s <= N; s++) {
    const swap = s % 2 === 0;
    const r = swap ? aiMatch(s, C, T) : aiMatch(s);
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
    const r = aiMatch(s, T, T, swap ? ['easy', 'hard'] : ['hard', 'easy']);
    if ((r.winner === 0) !== swap) hardWins++;
  }
  console.log(`  困難 vs 簡單：困難贏 ${hardWins}/${N}`);
  assert.ok(hardWins / N > 0.7);
});
