import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRAITS, BASE, ENEMY } from '../src/data/traits.js';
import { newGenome, buildCreature, makeEnemy, recordWin, recordLoss, absorbOptions, serialize, deserialize, aiLevelFor } from '../src/game/evolution.js';
import { createWorld, step } from '../src/game/combat.js';
import { createAI, aiInput } from '../src/game/ai.js';
import { createRng } from '../src/game/rng.js';

test('沒有特徵時是基本生物，沒有必殺技', () => {
  const c = buildCreature(newGenome(1));
  assert.equal(c.hp, BASE.hp);
  assert.equal(c.special, null);
  assert.deepEqual(c.combo.map((m) => m.name), BASE.combo.map((m) => m.name));
});

test('招式融合：兩個攻擊特徵輪流組成連段，第 3 段是終結技', () => {
  let g = newGenome(1);
  g = recordWin(g, 'trexJaw');
  g = recordWin(g, 'hornTrio');
  const c = buildCreature(g);
  assert.deepEqual(c.combo.map((m) => m.name), [TRAITS.trexJaw.combo.name, TRAITS.hornTrio.combo.name, TRAITS.trexJaw.finisher.name]);
});

test('重攻擊／抓投／必殺取最強的特徵', () => {
  let g = newGenome(1);
  for (const t of ['thickTail', 'hornTrio', 'roarThroat']) g = recordWin(g, t);
  const c = buildCreature(g);
  assert.ok([TRAITS.thickTail.heavy.name, TRAITS.hornTrio.heavy.name].includes(c.heavy.name));
  assert.equal(c.special.name, TRAITS.roarThroat.special.name);
});

test('重複吸收 = 升級：招式變痛、不會多一個特徵', () => {
  let g = recordWin(newGenome(1), 'trexJaw');
  const d1 = buildCreature(g).combo[0].damage;
  g = recordWin(g, 'trexJaw');
  assert.equal(g.order.length, 1);
  assert.equal(g.traits.trexJaw, 2);
  assert.ok(buildCreature(g).combo[0].damage > d1);
});

test('被動加成會疊加但遞減', () => {
  let g = newGenome(1);
  const hp0 = buildCreature(g).hp;
  g = recordWin(g, 'thickHide'); const hp1 = buildCreature(g).hp;
  g = recordWin(g, 'thickHide'); const hp2 = buildCreature(g).hp;
  assert.ok(hp1 > hp0 && hp2 > hp1);
  assert.ok(hp2 - hp1 < hp1 - hp0);
});

test('對手：前兩場是三角龍、暴龍；之後是混種，越後面越強', () => {
  const g = newGenome(7);
  assert.equal(makeEnemy(g, 0).species.id, 'triceratops');
  assert.equal(makeEnemy(g, 1).species.id, 'trex');
  const e5 = makeEnemy(g, 5), e20 = makeEnemy(g, 20);
  assert.equal(e5.species.id, 'hybrid');
  assert.ok(e20.traitIds.length >= e5.traitIds.length);
  assert.ok(e20.power > e5.power);
  assert.deepEqual(makeEnemy(g, 9).traitIds, makeEnemy(g, 9).traitIds, '同一場對手固定');
});

test('打贏可以從對手的特徵選', () => {
  const g = newGenome(3);
  const opts = absorbOptions(g, makeEnemy(g, 0));
  assert.deepEqual(opts.map((o) => o.id), ['hornTrio', 'frill', 'thickHide', 'chargeInstinct']);
});

test('每 5 勝一個檢查點；輸了退回並失去之後吸收的特徵', () => {
  let g = newGenome(1);
  const ids = Object.keys(TRAITS);
  for (let i = 0; i < 7; i++) g = recordWin(g, ids[i % ids.length]);
  assert.equal(g.checkpoint.wins, ENEMY.checkpointEvery);
  const before = Object.keys(g.checkpoint.traits).length;
  g = recordLoss(g);
  assert.equal(g.wins, 5);
  assert.equal(Object.keys(g.traits).length, before);
});

test('存檔可以存讀；壞掉的存檔回傳 null', () => {
  const g = recordWin(newGenome(9), 'frill');
  assert.deepEqual(deserialize(serialize(g)), g);
  assert.equal(deserialize('亂碼'), null);
  assert.equal(deserialize(JSON.stringify({ version: 999 })), null);
});

test('AI 難度隨勝場提高', () => {
  assert.equal(aiLevelFor(0), 'easy');
  assert.equal(aiLevelFor(6), 'normal');
  assert.equal(aiLevelFor(30), 'hard');
});

test('組出來的生物可以直接拿去打（沒有必殺技也不會壞）', () => {
  const g = newGenome(5);
  const me = buildCreature(g);
  const enemy = makeEnemy(g, 0);
  const rng = createRng(1);
  const w = createWorld(me, enemy.species);
  w.fighters[0].energy = 100;
  const ais = [createAI(rng, 'normal'), createAI(rng, enemy.ai)];
  let t = 0;
  while (w.winner === null && t < 180) { step(w, [{ ...aiInput(ais[0], w, 0), special: true }, aiInput(ais[1], w, 1)], 1 / 60); t += 1 / 60; }
  assert.notEqual(w.winner, null);
});
