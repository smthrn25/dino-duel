import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGenome, addTrait, recordRun, serialize, deserialize, creatureSpecies } from '../src/game/evolution.js';

test('永久吸收：新特徵、重複吸收升級', () => {
  let g = addTrait(newGenome(), 'trexJaw');
  g = addTrait(g, 'trexJaw');
  g = addTrait(g, 'frill');
  assert.deepEqual(g.traits, { trexJaw: 2, frill: 1 });
  assert.deepEqual(g.order, ['trexJaw', 'frill']);
  assert.equal(g.bossKills, 3);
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

test('存讀檔；舊版存檔保留特徵；壞檔回傳 null', () => {
  const g = addTrait(newGenome(), 'hornTrio');
  assert.deepEqual(deserialize(serialize(g)), g);
  const old = deserialize(JSON.stringify({ version: 1, traits: { thickTail: 2, bogus: 1 }, order: ['thickTail'], wins: 9 }));
  assert.deepEqual(old.traits, { thickTail: 2 });
  assert.equal(deserialize('亂碼'), null);
});

test('模型資料帶著特徵', () => {
  const s = creatureSpecies(addTrait(newGenome(), 'frill'));
  assert.equal(s.model, 'creature');
  assert.equal(s.genome.traits.frill, 1);
});
