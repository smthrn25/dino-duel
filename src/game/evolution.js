// 進化模式的純邏輯（不碰畫面）：特徵 → 戰鬥用的物種資料、招式融合、升級、敵人生成、檢查點、存檔格式
import { BASE, TRAITS, LEVEL, SPECIES_TRAITS, ENEMY, HYBRID_NAMES, GROWTH } from '../data/traits.js';
import { SPECIES } from '../data/species.js';
import { createRng } from './rng.js';

export const SAVE_VERSION = 1;
export const PLAYER_COLORS = { skin: 0x2f8f83, belly: 0xd6e3b0, stripe: 0x1d4f48, accent: 0xffd36b };

export function newGenome(seed = (Math.random() * 2 ** 32) >>> 0) {
  return { version: SAVE_VERSION, seed, traits: {}, order: [], wins: 0, best: 0, checkpoint: { traits: {}, order: [], wins: 0 } };
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const levelFactor = (lvl) => { let s = 0; for (let k = 0; k < lvl; k++) s += LEVEL.modDecay ** k; return s; };
const dmgMult = (lvl) => 1 + LEVEL.damagePerLevel * (lvl - 1);

function scaleMove(m, mult) {
  if (!m) return m;
  const out = { ...m };
  if (out.damage) out.damage = Math.round(out.damage * mult);
  return out;
}

// 同一類招式有好幾個：取 power 最高的，同分取等級高的
function strongest(traits, key) {
  let best = null;
  for (const [id, lvl] of Object.entries(traits)) {
    const t = TRAITS[id];
    if (!t?.[key]) continue;
    if (!best || t.power > best.t.power || (t.power === best.t.power && lvl > best.lvl)) best = { id, t, lvl };
  }
  return best;
}

/**
 * 依特徵組出戰鬥用的「物種」資料（格式跟 species.js 一樣，combat.js 不用改）
 * opts.power：敵人強度倍率（血量與所有傷害一起乘）
 */
export function buildCreature(genome, { name = BASE.name, colors = PLAYER_COLORS, power = 1, id = 'creature' } = {}) {
  const traits = genome.traits || {};
  const order = (genome.order || Object.keys(traits)).filter((t) => traits[t] > 0 && TRAITS[t]);
  const s = clone(BASE);

  // 被動加成（每級遞減）
  const mods = { hp: 0, speed: 0, radius: 0, weight: 0, blockMult: 0, dodgeDistance: 0, scale: 0 };
  for (const t of order) for (const [k, v] of Object.entries(TRAITS[t].mods || {})) mods[k] += v * levelFactor(traits[t]);

  // 招式融合：攻擊特徵依吸收順序輪流組成 3 段連段，第 3 段用該特徵的終結技
  const attackers = order.filter((t) => TRAITS[t].combo);
  if (attackers.length) {
    s.combo = [0, 1, 2].map((i) => {
      const t = attackers[i % attackers.length];
      const move = i === 2 ? TRAITS[t].finisher : TRAITS[t].combo;
      return scaleMove(move, dmgMult(traits[t]));
    });
  }
  for (const key of ['heavy', 'grab', 'special']) {
    const b = strongest(traits, key);
    if (b) s[key] = scaleMove(clone(b.t[key]), dmgMult(b.lvl));
  }
  s.armor = [...new Set(order.flatMap((t) => TRAITS[t].armor || []))];

  s.hp = Math.round((s.hp + mods.hp) * power);
  s.speed = +(s.speed + mods.speed).toFixed(2);
  s.radius = +(s.radius + mods.radius + mods.scale * 0.6).toFixed(2);
  s.weight = Math.max(0.4, +(s.weight + mods.weight).toFixed(2));
  s.scale = +(s.scale + mods.scale).toFixed(2);
  s.block.damageMult = Math.max(0.05, +(s.block.damageMult + mods.blockMult).toFixed(2));
  s.dodge.distance = +(s.dodge.distance + mods.dodgeDistance).toFixed(2);
  if (power !== 1) {
    s.combo = s.combo.map((m) => scaleMove(m, power));
    for (const key of ['heavy', 'grab', 'special']) if (s[key]) s[key] = scaleMove(s[key], power);
  }

  const traitNames = order.map((t) => TRAITS[t].name);
  return {
    ...s,
    id, name, model: 'creature', latin: '', role: traitNames.length ? `${traitNames.length} 種特徵` : '尚未進化',
    blurb: traitNames.join('、') || '什麼特徵都還沒有',
    colors, genome: { traits: { ...traits }, order: [...order] },
  };
}

// 固定物種（暴龍、三角龍）依強度倍率放大
export function scaleSpecies(sp, power) {
  const s = clone(sp);
  s.hp = Math.round(s.hp * power);
  s.combo = s.combo.map((m) => scaleMove(m, power));
  for (const key of ['heavy', 'grab', 'special']) if (s[key]) s[key] = scaleMove(s[key], power);
  return s;
}

export const enemyPower = (wins) => 1 + ENEMY.powerPerWin * wins;
export const playerPower = (wins) => 1 + GROWTH.perWin * wins;

export function aiLevelFor(wins) {
  let lvl = 'easy';
  for (const [w, l] of ENEMY.aiByWins) if (wins >= w) lvl = l;
  return lvl;
}

function hybridColors(rng) {
  const c = new HSL(rng() * 360, 0.45 + rng() * 0.25, 0.32 + rng() * 0.12);
  return { skin: c.hex(), belly: new HSL(c.h + 30, 0.3, 0.7).hex(), stripe: new HSL(c.h, c.s, c.l * 0.55).hex(), accent: new HSL(c.h + 180, 0.7, 0.55).hex() };
}

/**
 * 第 wins 場的對手。同一個存檔、同一場永遠是同一個對手（可預覽、重開也一樣）
 * 回傳 { species, traitIds（打贏可吸收的特徵）, ai, power, hybrid }
 */
export function makeEnemy(genome, wins = genome.wins) {
  const rng = createRng((genome.seed ^ Math.imul(wins + 1, 2654435761)) >>> 0);
  const power = enemyPower(wins);
  const ai = aiLevelFor(wins);
  if (wins < ENEMY.fixed.length) {
    const id = ENEMY.fixed[wins];
    return { species: scaleSpecies(SPECIES[id], power), traitIds: [...SPECIES_TRAITS[id]], ai, power, hybrid: false };
  }
  const all = Object.keys(TRAITS);
  const n = Math.min(all.length, ENEMY.hybridTraitsBase + Math.floor(wins / ENEMY.hybridTraitsPerWins));
  const maxLvl = 1 + Math.floor(wins / ENEMY.hybridMaxLevelPerWins);
  const pool = [...all];
  const traits = {}, order = [];
  for (let i = 0; i < n; i++) {
    const t = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    traits[t] = 1 + Math.floor(rng() * maxLvl);
    order.push(t);
  }
  const P = HYBRID_NAMES;
  const name = P.prefix[Math.floor(rng() * P.prefix.length)] + P.suffix[Math.floor(rng() * P.suffix.length)];
  const species = buildCreature({ traits, order }, { name, colors: hybridColors(rng), power, id: 'hybrid' });
  return { species, traitIds: order, ai, power, hybrid: true };
}

// 打贏後可選的特徵（附上目前等級，方便畫面顯示「新特徵／升級」）
export function absorbOptions(genome, enemy) {
  return enemy.traitIds.map((id) => ({ id, ...TRAITS[id], level: genome.traits[id] || 0 }));
}

// 打贏並吸收一個特徵；每 checkpointEvery 勝存一個檢查點
export function recordWin(genome, traitId) {
  const g = clone(genome);
  if (traitId && TRAITS[traitId]) {
    if (!g.traits[traitId]) g.order.push(traitId);
    g.traits[traitId] = (g.traits[traitId] || 0) + 1;
  }
  g.wins += 1;
  g.best = Math.max(g.best || 0, g.wins);
  if (g.wins % ENEMY.checkpointEvery === 0) g.checkpoint = { traits: { ...g.traits }, order: [...g.order], wins: g.wins };
  return g;
}

// 輸了：退回最近的檢查點（之後吸收的特徵消失）
export function recordLoss(genome) {
  const g = clone(genome);
  g.traits = { ...g.checkpoint.traits };
  g.order = [...g.checkpoint.order];
  g.wins = g.checkpoint.wins;
  return g;
}

export const nextCheckpointAt = (wins) => (Math.floor(wins / ENEMY.checkpointEvery) + 1) * ENEMY.checkpointEvery;

export function serialize(genome) { return JSON.stringify(genome); }

// 讀檔：格式不對或版本不符就回傳 null（畫面層會改成開新存檔）
export function deserialize(text) {
  try {
    const g = JSON.parse(text);
    if (!g || g.version !== SAVE_VERSION || typeof g.wins !== 'number' || typeof g.traits !== 'object') return null;
    g.order = (g.order || []).filter((t) => TRAITS[t] && g.traits[t] > 0);
    for (const t of Object.keys(g.traits)) if (!TRAITS[t]) delete g.traits[t];
    g.checkpoint = g.checkpoint || { traits: {}, order: [], wins: 0 };
    return g;
  } catch { return null; }
}

// 小工具：HSL → 0xRRGGBB（不依賴 three.js，保持邏輯層獨立）
class HSL {
  constructor(h, s, l) { this.h = ((h % 360) + 360) % 360; this.s = s; this.l = l; }
  hex() {
    const { h, s, l } = this;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
  }
}
