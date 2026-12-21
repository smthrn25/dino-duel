// 進化存檔（只存在這支手機）：永久特徵＋紀錄。純邏輯，不碰畫面
import { TRAITS } from '../data/traits.js';
import { CELL_TRAITS, AQUA_TRAITS } from '../data/stages.js';

export const SAVE_VERSION = 4; // 3：加入細胞／水生階段（舊存檔清掉）；4：部位格子（上岸的永久特徵清掉，細胞／水生保留）
export const PLAYER_COLORS = { skin: 0x2f8f83, belly: 0xd6e3b0, stripe: 0x1d4f48, accent: 0xffd36b };

export function newGenome() {
  return { version: SAVE_VERSION, stage: 'cell', cellTraits: {}, aquaTrait: null, traits: {}, order: [], runs: 0, bestTime: 0, bestKills: 0, bossKills: 0, cellTries: 0, aquaTries: 0 };
}

// 細胞階段過關：這局吃到的特徵全部永久保留，進化到水生
export function completeCell(genome, gained) {
  const g = clone(genome);
  for (const id of gained) if (CELL_TRAITS[id]) g.cellTraits[id] = 1;
  g.stage = 'aqua';
  return g;
}

// 打倒滄龍：4 選 1 水生特徵（一生一次），上岸
export function completeAqua(genome, traitId) {
  const g = clone(genome);
  if (AQUA_TRAITS[traitId]) g.aquaTrait = traitId;
  g.stage = 'land';
  return g;
}

// 細胞／水生沒過關：只記次數
export function recordTry(genome, stage) {
  const g = clone(genome);
  if (stage === 'cell') g.cellTries = (g.cellTries || 0) + 1;
  if (stage === 'aqua') g.aquaTries = (g.aquaTries || 0) + 1;
  return g;
}

const clone = (o) => JSON.parse(JSON.stringify(o));

// 永久吸收一個特徵（重複吸收 = 升級）
export function addTrait(genome, id) {
  const g = clone(genome);
  if (!TRAITS[id]) return g;
  // 部位格子：同一格原本的部位被換掉
  for (const t of Object.keys(g.traits)) if (t !== id && TRAITS[t]?.slot === TRAITS[id].slot) { delete g.traits[t]; g.order = g.order.filter((x) => x !== t); }
  if (!g.traits[id]) g.order.push(id);
  g.traits[id] = (g.traits[id] || 0) + 1;
  g.bossKills = (g.bossKills || 0) + 1;
  return g;
}

// 一局結束：更新紀錄（永久特徵在打王當下就已經存了）
export function recordRun(genome, { time, kills }) {
  const g = clone(genome);
  g.runs = (g.runs || 0) + 1;
  g.bestTime = Math.max(g.bestTime || 0, time);
  g.bestKills = Math.max(g.bestKills || 0, kills);
  return g;
}

// 模型用的生物資料（外觀依特徵長出部位）
// 體型隨進化變大：每一級特徵 +5%，最多 1.7 倍（讓「變強」一眼看得出來）
export const growthScale = (traits) => Math.min(1.7, 1 + 0.05 * Object.values(traits || {}).reduce((a, b) => a + b, 0));

export function creatureSpecies(genome, { name = '你的生物', colors = PLAYER_COLORS, scale = growthScale(genome.traits) } = {}) {
  const traits = genome.traits || {};
  const order = (genome.order || Object.keys(traits)).filter((t) => traits[t] > 0 && TRAITS[t]);
  return { id: 'creature', name, model: 'creature', scale, radius: 1.1 * scale, colors, genome: { traits: { ...traits }, order, animals: { ...(genome.animals || {}) }, cellTraits: { ...(genome.cellTraits || {}) }, aquaTrait: genome.aquaTrait || null } };
}

export function hybridColors(hue) {
  const hsl = (h, s, l) => {
    h = ((h % 360) + 360) % 360;
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
  };
  const h = hue * 360;
  return { skin: hsl(h, 0.5, 0.36), belly: hsl(h + 30, 0.3, 0.7), stripe: hsl(h, 0.5, 0.2), accent: hsl(h + 180, 0.7, 0.55) };
}

export function serialize(genome) { return JSON.stringify(genome); }

// 讀檔：版本不同（細胞／水生階段之前的舊存檔）一律清掉重來（開發者選定）；壞檔回傳 null
export function deserialize(text) {
  try {
    const g = JSON.parse(text);
    if (!g || (g.version !== SAVE_VERSION && g.version !== 3) || typeof g.traits !== 'object') return null;
    if (g.version === 3) { g.traits = {}; g.order = []; g.bossKills = 0; } // 部位格子改版：上岸的永久特徵清掉重來（開發者選定）
    const out = newGenome();
    out.stage = ['cell', 'aqua', 'land'].includes(g.stage) ? g.stage : 'cell';
    for (const id of Object.keys(g.cellTraits || {})) if (CELL_TRAITS[id]) out.cellTraits[id] = 1;
    out.aquaTrait = AQUA_TRAITS[g.aquaTrait] ? g.aquaTrait : null;
    for (const [id, lv] of Object.entries(g.traits)) if (TRAITS[id] && lv > 0 && !Object.keys(out.traits).some((t) => TRAITS[t].slot === TRAITS[id].slot)) out.traits[id] = Math.floor(lv);
    out.order = (g.order || []).filter((t) => out.traits[t]);
    for (const t of Object.keys(out.traits)) if (!out.order.includes(t)) out.order.push(t);
    for (const k of ['runs', 'bestTime', 'bestKills', 'bossKills', 'cellTries', 'aquaTries']) out[k] = g[k] || 0;
    return out;
  } catch { return null; }
}
