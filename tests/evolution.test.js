import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGenome, addTrait, recordRun, serialize, deserialize, creatureSpecies, completeCell, completeAqua } from '../src/game/evolution.js';

test('永久吸收：新特徵、重複吸收升級', () => {
  let g = addTrait(newGenome(), 'trexJaw');
  g = addTrait(g, 'trexJaw');
  g = addTrait(g, 'frill');
  assert.deepEqual(g.traits, { trexJaw: 2, frill: 1 });
  assert.deepEqual(g.order, ['trexJaw', 'frill']);
  assert.equal(g.bossKills, 3);
});

test('部位格子：存檔裡同一格只留最新吸收的；舊版（v3）上岸特徵清掉、細胞／水生保留', () => {
  let g = addTrait(newGenome(), 'thickTail');
  g = addTrait(g, 'clubTail');
  assert.deepEqual(g.traits, { clubTail: 1 });
  const v3 = deserialize(JSON.stringify({ version: 3, stage: 'land', cellTraits: { flagellum: 1 }, aquaTrait: 'gill', traits: { trexJaw: 2 }, order: ['trexJaw'] }));
  assert.deepEqual(v3.traits, {});
  assert.equal(v3.stage, 'land');
  assert.equal(v3.aquaTrait, 'gill');
});

test('不存在的特徵不會被加進去', () => {
  assert.deepEqual(addTrait(newGenome(), 'nope').traits, {});
});

test('一局結束更新最佳紀錄', () => {
  let g = recordRun(newGenome(), { time: 100, kills: 50 });
  g = recordRun(g, { time: 80, kills: 70 });
  assert.equal(g.runs, 2);
  assert.equal(g.bestTime, 100);
  assert.equal(g.bestKills, 70);
});

test('存讀檔；細胞／水生之前的舊存檔清掉重來；壞檔回傳 null', () => {
  const g = addTrait(newGenome(), 'hornTrio');
  assert.deepEqual(deserialize(serialize(g)), g);
  assert.equal(deserialize(JSON.stringify({ version: 2, traits: { thickTail: 2 }, order: ['thickTail'] })), null);
  assert.equal(deserialize('亂碼'), null);
});

test('新存檔從細胞開始；細胞過關帶走特徵 → 水生；打倒滄龍 → 上岸', () => {
  let g = newGenome();
  assert.equal(g.stage, 'cell');
  g = completeCell(g, ['flagellum', 'sucker', 'bogus']);
  assert.equal(g.stage, 'aqua');
  assert.deepEqual(g.cellTraits, { flagellum: 1, sucker: 1 });
  g = completeAqua(g, 'gill');
  assert.equal(g.stage, 'land');
  assert.equal(g.aquaTrait, 'gill');
  assert.deepEqual(deserialize(serialize(g)), g);
});

test('模型資料帶著特徵', () => {
  const s = creatureSpecies(addTrait(newGenome(), 'frill'));
  assert.equal(s.model, 'creature');
  assert.equal(s.genome.traits.frill, 1);
});
