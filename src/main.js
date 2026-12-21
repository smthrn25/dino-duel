import * as THREE from 'three';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import './style.css';
import { SPECIES } from './data/species.js';
import { TRAITS, FUSIONS, SLOTS, SLOT_NAMES, SOURCE_NAMES } from './data/traits.js';
import { MAP, BOSSES, ENEMIES, ANIMALS, HERDS } from './data/survivor.js';
import { createRun, stepRun, chooseCard, claimBossTrait } from './game/survivor.js';
import { newGenome, addTrait, recordRun, creatureSpecies, hybridColors, serialize, deserialize } from './game/evolution.js';
import { createModel } from './models/index.js';
import { buildArena, PALETTE } from './render/arena.js';
import { CameraRig } from './render/cameraRig.js';
import { Effects } from './render/effects.js';
import { Swarm, Gems, Allies, Spikes, Cracks, Gibs, ClawRing } from './render/swarm.js';
import { Input } from './ui/input.js';
import { CELL, AQUA, CELL_TRAITS, AQUA_TRAITS, STAGE_NAMES, HERD_ARROW_RANGE, SEA_CREATURES } from './data/stages.js';
import { createCellRun, stepCell, cellProgress } from './game/cell.js';
import { createAquaRun, stepAqua, aquaProgress, startShore } from './game/aqua.js';
import { Swallow, swallowMaterials } from './render/swallow.js';
import { completeCell, completeAqua, recordTry } from './game/evolution.js';
import { buildCellWorld, buildReefWorld } from './render/stageWorlds.js';
import { CellView, AquaView, buildCell, buildFish } from './render/stageViews.js';
import { sfx } from './audio/sfx.js';

const $ = (s) => document.querySelector(s);
const DT = 1 / 60;
const CLOSEUP_TIME = 1.3; // 拿到動物小特徵時鏡頭特寫幾秒
const SAVE_KEY = 'dino-duel-evolution';

// ---- three.js 基本設定 ----
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const outline = new OutlineEffect(renderer, { defaultThickness: 0.004, defaultColor: new THREE.Color(PALETTE.outline).toArray() });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 400);
const arena = buildArena(scene, { radius: MAP.radius, rocks: MAP.rocks });
const rig = new CameraRig(camera, { height: 19, back: 14, lookAhead: 1.5 }); // 拉遠一點，看得到周圍的怪群
const fx = new Effects(scene);
const swarm = new Swarm(scene, MAP.maxEnemies);
const gems = new Gems(scene);
const allies = new Allies(scene);
const spikes = new Spikes(scene);
const cracks = new Cracks(scene);
const gibs = new Gibs(scene);
const clawRing = new ClawRing(scene);
let hazardMeshes = new Set(); // 目前畫在場上的震地波
const input = new Input($('#app'));
// 細胞（顯微鏡水滴）／水生（淺海珊瑚礁）的世界與畫面
const cellLayer = new THREE.Group(); // 細胞的水滴和細胞都放這層：進化到水生時整層縮小，變成珊瑚礁裡的一小團水
scene.add(cellLayer);
const cellWorld = buildCellWorld(cellLayer, { radius: CELL.radius });
const reefWorld = buildReefWorld(scene, { radius: AQUA.radius });
const cellView = new CellView(cellLayer);
const swallow = new Swallow(scene);
const aquaView = new AquaView(scene);
let world = 'land';
function setWorld(stage) {
  world = stage;
  arena.root.visible = stage === 'land';
  cellWorld.root.visible = stage === 'cell';
  reefWorld.root.visible = stage === 'aqua';
  scene.fog = stage === 'cell' ? cellWorld.fog : stage === 'aqua' ? reefWorld.fog : arena.fog;
  scene.background = stage === 'cell' ? cellWorld.bg : stage === 'aqua' ? reefWorld.bg : null;
}
const worldUpdate = (t, focus) => (world === 'cell' ? cellWorld.update(t) : world === 'aqua' ? reefWorld.update(t) : arena.update(t, focus));

// 直向、橫向都能玩：直拿時鏡頭更高、更俯視，看得到上下更多範圍
let portrait = false;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  portrait = w / h < 1;
  camera.fov = portrait ? 66 : w / h < 1.5 ? 58 : 48;
  camera.updateProjectionMatrix();
  rig.baseH = rig.height = portrait ? 25 : 19;
  rig.baseB = rig.back = portrait ? 11 : 14;
  rig.lookAhead = portrait ? 0.5 : 1.5;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 150)); // iOS 轉向後尺寸要晚一點才更新
resize();

// ---- 遊戲狀態 ----
const game = {
  mode: 'title',          // title | hub | run | cards | paused | result
  genome: loadGenome() || newGenome(),
  run: null,
  player: null,           // 玩家模型
  boss: null,             // { id, model }
  showcase: [],           // 標題／巢穴展示用的模型
  halo: null,
  anim: { state: 'idle', t0: 0, dur: 0, sfx: null },
  absorbed: [],           // 這局永久吸收的特徵
  t: 0, acc: 0, shake: 0, slowmo: 0, lastHp: 0,
};

function loadGenome() { try { return deserialize(localStorage.getItem(SAVE_KEY) || ''); } catch { return null; } }
function saveGenome() { try { localStorage.setItem(SAVE_KEY, serialize(game.genome)); } catch { /* 私密瀏覽等存不了就算了 */ } }
const hasProgress = () => game.genome.stage !== 'cell' || (game.genome.cellTries || 0) > 0;
const stageOf = () => game.genome.stage || 'cell';
// 依階段做展示用的模型（標題、巢穴）
function showcaseModel() {
  const g = game.genome, st = stageOf();
  if (st === 'cell') { const m = buildCell(g.cellTraits); m.position.y = 0.8; return m; }
  if (st === 'aqua') { const m = buildFish(g.cellTraits); m.position.y = 0.6; return m; }
  return createModel(creatureSpecies(g));
}
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
  $('#hud').classList.toggle('hidden', !(game.mode === 'run' || game.mode === 'cards' || game.mode === 'paused') || id === 'screen-result');
}

function clearShowcase() { game.showcase.forEach((m) => scene.remove(m)); game.showcase = []; }
function clearRunModels() {
  if (game.player) scene.remove(game.player);
  if (game.boss) scene.remove(game.boss.model);
  if (game.halo) scene.remove(game.halo);
  game.player = game.boss = game.halo = null;
  swarm.clear(); gems.clear(); fx.clearAll();
  allies.clear(); spikes.clear(); cracks.clear(); gibs.clear(); clawRing.hide();
  cellView.clear(); aquaView.clear(); swallow.clear();
  for (const h of hazardMeshes) fx.dropHazard(h);
  hazardMeshes = new Set();
}

// ---- 標題 ----
function enterTitle() {
  game.mode = 'title';
  clearRunModels(); clearShowcase();
  setWorld(stageOf());
  if (stageOf() === 'land') {
    const a = createModel(creatureSpecies(game.genome)), b = createModel(SPECIES.trex);
    a.position.set(-4.5, 0, 1); b.position.set(5, 0, 1); b.rotation.y = Math.PI;
    scene.add(a, b);
    game.showcase = [a, b];
  } else {
    const a = showcaseModel(); a.scale.multiplyScalar(2.6); a.position.set(0, a.position.y * 2.6, 1);
    scene.add(a);
    game.showcase = [a];
  }
  $('#title-hint').textContent = ''; // 開發者要求：不寫怎麼玩
  $('#btn-continue').textContent = hasProgress() ? '繼續進化' : '開始進化';
  $('#btn-new').classList.toggle('hidden', !hasProgress());
  show('screen-title');
}

function askConfirm(text) {
  return new Promise((resolve) => {
    $('#confirm-text').textContent = text;
    $('#confirm').classList.remove('hidden');
    const done = (v) => { $('#confirm').classList.add('hidden'); resolve(v); };
    $('#confirm-yes').onclick = () => done(true);
    $('#confirm-no').onclick = () => done(false);
  });
}

// ---- 巢穴 ----
function enterHub() {
  game.mode = 'hub';
  clearRunModels(); clearShowcase();
  const g = game.genome;
  setWorld(stageOf());
  const m = showcaseModel();
  if (stageOf() !== 'land') { m.scale.multiplyScalar(1.6); m.position.y *= 1.6; }
  scene.add(m);
  game.showcase = [m];
  $('#hub-stage').innerHTML = ['cell', 'aqua', 'land'].map((st, i) => `<span class="${st === stageOf() ? 'now' : ['cell', 'aqua', 'land'].indexOf(stageOf()) > i ? 'done' : ''}">${STAGE_NAMES[st]}</span>`).join('<i>→</i>');
  if (stageOf() !== 'land') { stageHub(g); show('screen-hub'); return; }
  // 7 格部位：每格是哪種恐龍的部位
  const slotRows = SLOTS.map((sl) => {
    const id = Object.keys(g.traits).find((t) => TRAITS[t].slot === sl);
    return id ? `<div class="moveline slotrow"><b>${SLOT_NAMES[sl]}</b><span class="src">${SOURCE_NAMES[TRAITS[id].source]}</span>${TRAITS[id].name} Lv${g.traits[id]}：${TRAITS[id].desc}</div>`
      : `<div class="moveline slotrow empty"><b>${SLOT_NAMES[sl]}</b>（原始）</div>`;
  }).join('');
  $('#hub-me').innerHTML = `<div class="tagline">你的生物・7 格部位（打倒大王換部位）</div>${slotRows}`;
  $('#hub-rec').innerHTML = `<div class="tagline">紀錄</div>
    <div class="moveline"><b>最佳存活</b>${fmtTime(g.bestTime || 0)}</div>
    <div class="moveline"><b>最多擊殺</b>${g.bestKills || 0}</div>
    <div class="moveline"><b>打倒大王</b>${g.bossKills || 0} 隻</div>
    <div class="moveline"><b>出發次數</b>${g.runs || 0}</div>
    <div class="moveline" style="margin-top:6px"><b>第一隻大王</b>${fmtTime(BOSSES.first)} 出現，之後每 ${fmtTime(BOSSES.interval)} 一隻</div>
    <div class="tagline" style="margin-top:8px">組合進化（兩個特徵都有就合成）</div>
    ${Object.values(FUSIONS).map((f) => { const have = f.needs.filter((t) => g.traits[t]).length; return `<div class="moveline"><b>${have === 2 ? '★' : `${have}/2`}</b>${f.name}：${f.needs.map((t) => TRAITS[t].name).join('＋')}</div>`; }).join('')}
    <div class="tagline" style="margin-top:8px">地上獸群（打 ${HERDS.kills.join('／')} 隻升 Lv1／2／3，只限這局）</div>
    ${Object.values(ANIMALS).map((a) => `<div class="moveline"><b>${a.name}</b>${a.trait}：${a.desc}</div>`).join('')}
    ${earlyLines(g)}`;
  $('.hub-note').textContent = '';
  show('screen-hub');
}

// 細胞／水生帶上來的特徵（上岸後的小加成）
function earlyLines(g) {
  const ids = Object.keys(g.cellTraits || {});
  const lines = ids.map((id) => `<div class="moveline"><b>${CELL_TRAITS[id].name}</b>${CELL_TRAITS[id].landDesc}</div>`);
  if (g.aquaTrait) lines.push(`<div class="moveline"><b>${AQUA_TRAITS[g.aquaTrait].name}</b>${AQUA_TRAITS[g.aquaTrait].landDesc}</div>`);
  return lines.length ? `<div class="tagline" style="margin-top:8px">細胞／水生帶上來的特徵</div>${lines.join('')}` : '';
}

// 細胞／水生階段的巢穴：只留生物和已經擁有的特徵（開發者要求：不寫怎麼玩、不寫特徵介紹）
function stageHub(g) {
  const owned = Object.keys(g.cellTraits || {});
  const chips = owned.map((id) => `<span class="chip">${CELL_TRAITS[id].name}</span>`).join('') || '<span class="chip">還沒有特徵</span>';
  $('#hub-me').innerHTML = `<div class="tagline">你的特徵</div><div class="chips">${chips}</div>`;
  const tries = stageOf() === 'cell' ? g.cellTries || 0 : g.aquaTries || 0;
  $('#hub-rec').innerHTML = `<div class="tagline">紀錄</div><div class="moveline"><b>嘗試次數</b>${tries}</div>`;
  $('.hub-note').textContent = '';
}

// ---- 一局 ----
function startRun() {
  clearShowcase(); clearRunModels();
  setWorld(stageOf());
  if (stageOf() !== 'land') { startStageRun(); return; }
  game.run = createRun(game.genome, (Math.random() * 2 ** 32) >>> 0);
  game.absorbed = [];
  game.closeup = null;
  game.player = createModel(creatureSpecies(game.genome));
  scene.add(game.player);
  game.halo = fx.makeHalo(0xffd36b, 1.3 * creatureSpecies(game.genome).scale);
  game.anim = { state: 'idle', t0: 0, dur: 0 };
  game.lastHp = game.run.player.hp;
  rig.ready = false;
  game.mode = 'run';
  game.acc = 0;
  show(null);
  input.setEnabled(true);
  banner('出發！');
  setTimeout(() => banner(''), 900);
  sfx.play('start');
  updateHud(true);
  updateAnimalChips();
}

// ---- 細胞／水生的一局 ----
function startStageRun() {
  const st = stageOf(), seed = (Math.random() * 2 ** 32) >>> 0;
  game.run = st === 'cell' ? createCellRun(game.genome, seed) : createAquaRun(game.genome, seed);
  game.biteAnim = 0;
  rig.ready = false;
  game.mode = 'run';
  game.acc = 0;
  show(null);
  input.setEnabled(true);
  banner(st === 'cell' ? '吃小的、躲大的！' : '長大、打倒滄龍！', true);
  setTimeout(() => banner(''), 1500);
  sfx.play('start');
  updateStageHud();
}

// ---- 吃東西：被吸進嘴裡 ----
const swallowMat = { food: swallowMaterials.color(0xfff27a, { emissive: 0x665a10 }), cell: swallowMaterials.color(0x7affa0, { transparent: true, opacity: 0.8 }) };
const blobGeo = new THREE.IcosahedronGeometry(1, 1), foodGeo = new THREE.OctahedronGeometry(1, 0);
function cellMouth() { const p = game.run.player; return { x: p.x, y: p.r * 0.6, z: p.z }; }
function fishMouth() { const p = game.run.player; return { x: p.x + Math.cos(p.facing) * p.r, y: 0.5 * p.r + 0.3, z: p.z + Math.sin(p.facing) * p.r }; }
function landMouth() {
  const p = game.run.player, sc = creatureSpecies(game.genome).scale;
  return { x: p.x + Math.cos(p.facing) * 1.7 * sc, y: 1.2 * sc, z: p.z + Math.sin(p.facing) * 1.7 * sc };
}

function handleStageEvents(events) {
  const r = game.run;
  for (const ev of events) {
    switch (ev.type) {
      case 'eatFood':
        swallow.add(new THREE.Mesh(foodGeo, swallowMat.food), { x: ev.x, y: 0.25, z: ev.z }, CELL.foodR, cellMouth, 0.18);
        play('ui', { volume: 0.2, rate: 1.8 }, 0.08);
        break;
      case 'eatCell':
        swallow.add(new THREE.Mesh(blobGeo, ev.trait ? swallowMaterials.color(CELL_TRAITS[ev.trait].color) : swallowMat.cell), { x: ev.x, y: ev.r * 0.6, z: ev.z }, ev.r, cellMouth, 0.3);
        play('bite', { volume: 0.5, rate: 1.3 }, 0.08);
        break;
      case 'eat': {
        const mesh = aquaView.meshes[ev.kind];
        if (mesh) swallow.add(new THREE.Mesh(mesh.geometry, swallowMaterials.vertex), { x: ev.x, y: 0.3, z: ev.z }, SEA_CREATURES[ev.kind].r, fishMouth, 0.28);
        play('bite', { volume: 0.5, rate: 1.3 }, 0.08);
        break;
      }
      case 'reachShore': startAquaToLand(); break;
      case 'cellTrait': {
        const t = CELL_TRAITS[ev.id];
        banner(`吃到「${t.name}」！\n${t.cellDesc}`, true); setTimeout(() => banner(''), 1800);
        fx.shockwave(r.player.x, r.player.z, t.color, 6); play('start', { volume: 0.8, rate: 1.4 });
        game.slowmo = Math.max(game.slowmo, 0.6);
        updateStageHud();
        break;
      }
      case 'spike': fx.shockwave(ev.x, ev.z, 0xff6a8a, 4); play('hit', { volume: 0.8, rate: 1.5 }); game.shake = 0.2; break;
      case 'cellDeath': case 'aquaDeath': play('ko'); fx.shockwave(ev.x, ev.z, 0xff3d6e, 6); game.slowmo = 1.0; break;
      case 'cellWin': fx.pillar(ev.x, ev.z, 0x5cffb0, 12); fx.shockwave(ev.x, ev.z, 0xffd36b, 10); play('win'); game.slowmo = 1.0; break;
      case 'bite': game.biteAnim = 1; fx.burst(ev.x, 0.6, ev.z, false, undefined, 0.35); play('bite', { volume: 0.4 }, 0.1); break;
      case 'hit': if (ev.boss) { floater(ev.x, 3, ev.z, `-${ev.dmg}`, ev.dmg >= 30 ? 'heavy' : ''); play('hit', { volume: 0.6 }, 0.08); } break;
      case 'hurt':
        game.shake = Math.max(game.shake, ev.boss ? 0.4 : 0.15);
        $('#hurt-vignette').classList.add('on'); setTimeout(() => $('#hurt-vignette').classList.remove('on'), 60);
        play('hitHeavy', { volume: 0.6, rate: 0.9 }, 0.1);
        break;
      case 'bossSpawn': banner(`${ev.name}出現了！`); setTimeout(() => banner(''), 1800); play('roar', { volume: 1.2, rate: 0.7 }); game.shake = 0.5; break;
      case 'bossWindup': fx.telegraph('rect', ev.x, ev.z, -ev.dir, ev.len, 1.0); play('swing', { volume: 0.8, rate: 0.6 }); break;
      case 'bossLunge': play('charge', { volume: 1, rate: 0.8 }); break;
      case 'bossDown': fx.parry(ev.x, ev.z); fx.shockwave(ev.x, ev.z, 0xffd36b, 14); play('win'); game.shake = 0.6; game.slowmo = 0.8; break;
    }
  }
}

function updateStageHud() {
  const r = game.run, p = r.player, cell = r.kind === 'cell';
  const prog = cell ? cellProgress(r) : aquaProgress(r);
  const hpPct = cell ? 100 : Math.max(0, p.hp / p.maxHp) * 100;
  $('#p-hp').style.width = `${hpPct}%`; $('#p-lag').style.width = `${hpPct}%`;
  $('#hp-text').textContent = cell ? '細胞（被吃掉就重來）' : `血量 ${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`;
  $('#xp-fill').style.width = `${prog * 100}%`;
  $('#xp-lv').textContent = cell ? `體型 ${Math.round(prog * 100)}%` : r.boss || r.won ? '打倒滄龍！' : `體型 ${Math.round(prog * 100)}%`;
  $('#run-time').textContent = fmtTime(r.time);
  $('#run-kills').textContent = `吃掉 ${r.eaten}`;
  const b = r.boss;
  $('#bossbar').classList.toggle('hidden', !b);
  if (b) { $('#boss-name').textContent = b.name; const bp = `${Math.max(0, b.hp / b.maxHp) * 100}%`; $('#b-hp').style.width = bp; $('#b-lag').style.width = bp; }
  const ids = cell ? [...Object.keys(r.owned), ...r.gained] : Object.keys(r.cell || {});
  $('#animal-chips').innerHTML = ids.map((id) => `<span>${CELL_TRAITS[id].name}</span>`).join('');
}

// ---- 三個階段之間的連結（開發者選定：世界連在一起，只有第一次過關會看到）----
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => x * x * (3 - 2 * x);
function startCellToAqua() {
  const p = game.run.player;
  game.mode = 'transition'; input.setEnabled(false); show(null);
  game.trans = { kind: 'cellToAqua', t: 0, p: { x: p.x, z: p.z }, r: p.r, morphed: false };
  // 水滴就在珊瑚礁正中間：兩個世界同時顯示，水滴這層慢慢縮小
  world = 'aqua';
  reefWorld.root.visible = true; reefWorld.showBeach(false);
  scene.fog = reefWorld.fog; scene.background = reefWorld.bg;
  cellLayer.position.set(-p.x, 0.08, -p.z);
  cellWorld.root.traverse((o) => { if (o.material && o.userData.op0 === undefined) { o.userData.op0 = o.material.opacity; o.userData.tr0 = o.material.transparent; o.material.transparent = true; } });
  fx.pillar(0, 0, 0x5cffb0, 10);
  banner('進化！', true); setTimeout(() => banner(''), 1400);
  play('win');
}

function startAquaToLand() {
  game.mode = 'transition'; input.setEnabled(false); show(null);
  game.trans = { kind: 'aquaToLand', t: 0, switched: false };
  play('start', { volume: 0.8, rate: 0.8 });
}

function transitionFrame(dt, realDt) {
  const tr = game.trans;
  tr.t += realDt;
  if (tr.kind === 'cellToAqua') {
    const T = 4.2, u = clamp01(tr.t / T), z = smooth(clamp01((u - 0.08) / 0.62));
    const sc = 0.035 ** z;
    cellLayer.scale.setScalar(sc);
    cellLayer.position.set(-tr.p.x * sc, 0.08, -tr.p.z * sc);
    const fade = clamp01((u - 0.5) / 0.22);
    cellWorld.root.traverse((o) => { if (o.material && o.userData.op0 !== undefined) o.material.opacity = o.userData.op0 * (1 - fade); });
    if (u >= 0.7 && !tr.morphed) { // 細胞變成小魚
      tr.morphed = true;
      cellView.clear(); cellWorld.root.visible = false;
      game.run = createAquaRun(game.genome, (Math.random() * 2 ** 32) >>> 0);
      game.biteAnim = 0;
      fx.shockwave(0, 0, 0x5cffb0, 4); fx.burst(0, 0.5, 0, true, undefined, 0.6);
      play('start', { volume: 0.9, rate: 1.3 });
    }
    if (tr.morphed) {
      aquaView.update(game.run, game.t, 0);
      const k = clamp01((tr.t - T * 0.7) / 0.45);
      aquaView.player.scale.multiplyScalar(1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2); // 彈出來
    }
    const h0 = 0.42 + 0.3 * tr.r, h1 = 0.5 + 0.28 * AQUA.startR, h = h0 + (h1 - h0) * z;
    rig.height = rig.baseH * h; rig.back = rig.baseB * h;
    rig.update({ x: 0, z: 0 }, null, realDt);
    reefWorld.update(game.t);
    if (u >= 1) {
      cellLayer.scale.setScalar(1); cellLayer.position.set(0, 0, 0);
      cellWorld.root.traverse((o) => { if (o.material && o.userData.op0 !== undefined) { o.material.opacity = o.userData.op0; o.material.transparent = o.userData.tr0; delete o.userData.op0; } });
      game.trans = null;
      game.mode = 'run'; show(null); input.setEnabled(true);
      banner('長大、打倒滄龍！', true); setTimeout(() => banner(''), 1500);
      updateStageHud();
    }
  } else if (tr.kind === 'aquaToLand') {
    const T = 3.4;
    if (!tr.switched) { // 魚爬上沙灘
      const p = game.run.player;
      p.z += 3 * realDt; p.facing = Math.PI / 2;
      aquaView.update(game.run, game.t, 0);
      rig.update(p, null, realDt);
      reefWorld.update(game.t);
      if (tr.t > 0.9) $('#whiteout').classList.add('on');
      if (tr.t > 1.5) { // 白光中換成上岸的世界：一隻小爬蟲站在海邊
        tr.switched = true;
        startRun();
        game.mode = 'transition'; input.setEnabled(false); show(null);
        game.run.player.x = 0; game.run.player.z = MAP.radius - 12; game.run.player.facing = -Math.PI / 2; // 海邊（避開岩石）
        rig.ready = false;
        $('#whiteout').classList.remove('on');
        fx.pillar(0, MAP.radius - 12, 0x5cffb0, 9);
      }
    } else { // 爬蟲往陸地走幾步
      const p = game.run.player, pm = game.player;
      p.z -= 1.6 * realDt;
      pm.position.set(p.x, 0, p.z); pm.rotation.y = -p.facing;
      pm.userData.animate('walk', game.t, 0, 1);
      game.halo.position.set(p.x, 0.06, p.z);
      rig.update(p, null, realDt);
      arena.update(game.t, rig.focus);
      if (tr.t >= T) {
        game.trans = null;
        game.mode = 'run'; show(null); input.setEnabled(true);
        banner('上岸了！', true); setTimeout(() => banner(''), 1500);
      }
    }
  }
}

function stageFrame(dt, realDt) {
  const r = game.run;
  if (game.mode === 'run') {
    game.acc += dt;
    let steps = 0;
    while (game.acc >= DT && steps < 5) {
      const raw = input.read();
      (r.kind === 'cell' ? stepCell : stepAqua)(r, rig.stickToWorld(raw.sx, raw.sy), DT);
      handleStageEvents(r.events);
      game.acc -= DT; steps++;
      if (r.paused || r.over) break;
    }
    if (steps === 5) game.acc = 0;
    if (r.over) endStageRun();
    else if (r.paused) { game.acc = 0; openCards(); }
  }
  game.biteAnim = Math.max(0, (game.biteAnim || 0) - realDt * 4);
  if (r.kind === 'cell') cellView.update(r, game.t); else aquaView.update(r, game.t, game.biteAnim);
  // 鏡頭跟著體型拉遠
  const zoom = r.kind === 'cell' ? 0.42 + 0.3 * r.player.r : 0.5 + 0.28 * r.player.r;
  rig.height = (rig.baseH ?? 19) * zoom; rig.back = (rig.baseB ?? 14) * zoom;
  rig.update(r.player, null, realDt);
  if (game.shake > 0) { rig.shake(game.shake); game.shake = Math.max(0, game.shake - realDt * 2); }
  worldUpdate(game.t, rig.focus);
  updateStageHud();
  const b = r.boss || (r.shore ? { x: 0, z: AQUA.radius + 4 } : null), el = $('#foe-arrow'); // 上岸模式：箭頭指向沙灘
  const a = b && game.mode === 'run' ? rig.offscreenArrow(b, window.innerWidth, window.innerHeight) : null;
  el.style.display = a ? 'block' : 'none';
  if (a) el.style.transform = `translate(${a.x}px, ${a.y}px) rotate(${a.angle}rad)`;
}

function endStageRun() {
  if (game.mode === 'result' || game.mode === 'transition') return;
  if (game.run.kind === 'cell' && game.run.won) { // 第一次（也是唯一一次）過關：直接進化到水生，不跳結算
    game.genome = completeCell(game.genome, game.run.gained);
    saveGenome();
    startCellToAqua();
    return;
  }
  game.mode = 'result';
  input.setEnabled(false);
  const r = game.run;
  let title, sub, again;
  if (r.kind === 'cell' && r.won) {
    game.genome = completeCell(game.genome, r.gained);
    title = '進化成功！';
    sub = `你長成了水生生物！<br>帶走的細胞特徵：${r.gained.length ? r.gained.map((id) => CELL_TRAITS[id].name).join('、') : '沒有'}`;
    again = '進入水生';
  } else if (r.kind === 'aqua' && r.won) {
    title = '上岸了！';
    sub = `打倒滄龍，吸收了「${AQUA_TRAITS[game.genome.aquaTrait]?.name ?? ''}」<br>接下來是恐龍的世界！`;
    again = '上岸出發';
  } else {
    game.genome = recordTry(game.genome, r.kind);
    title = r.kind === 'cell' ? '被吃掉了' : '被吃掉了';
    sub = `存活 ${fmtTime(r.time)}｜吃掉 ${r.eaten}<br>${r.kind === 'cell' ? `體型 ${Math.round(cellProgress(r) * 100)}%（這局吃到的特徵沒帶走）` : `體型 ${Math.round(aquaProgress(r) * 100)}%`}`;
    again = '再試一次';
  }
  saveGenome();
  setTimeout(() => {
    $('#result-kicker').textContent = r.won ? 'EVOLVED' : 'TRY AGAIN';
    $('#result-text').textContent = title;
    $('#result-sub').innerHTML = sub;
    $('#btn-again').textContent = again;
    show('screen-result');
  }, 1300);
}

function rebuildPlayer() {
  const old = game.player;
  game.player = createModel(creatureSpecies({ traits: game.run.traits, order: Object.keys(game.run.traits), animals: game.run.animals, cellTraits: game.genome.cellTraits, aquaTrait: game.genome.aquaTrait }));
  if (old) { game.player.position.copy(old.position); game.player.rotation.copy(old.rotation); scene.remove(old); }
  scene.add(game.player);
}

function syncBoss() {
  const b = game.run.boss;
  if (b && (!game.boss || game.boss.id !== b.id)) {
    if (game.boss) scene.remove(game.boss.model);
    const info = b.info;
    let model;
    if (info.species === 'creature') model = createModel(creatureSpecies({ traits: info.traits, order: info.traitIds }, { colors: hybridColors(info.hue) }));
    else model = createModel(SPECIES[info.species]);
    model.scale.multiplyScalar(info.species === 'creature' ? 1.9 : 1.3);
    scene.add(model);
    game.boss = { id: b.id, model, kind: info.species };
  }
  if (!b && game.boss && game.mode === 'run') { scene.remove(game.boss.model); game.boss = null; }
}

function bossAnim(b) {
  const atk = b.attack;
  if (b.state === 'walk') return ['walk', 0, {}];
  const k = b.state === 'windup' ? (b.stateT / 0.8) * 0.4 : 0.4 + Math.min(1, b.stateT / 0.6) * 0.6;
  if (atk === 'quake') return ['heavy', k, { sfx: 'swing' }];
  if (atk === 'packPounce') return [b.state === 'windup' ? 'special' : 'light', k, { sfx: 'bite', step: 2 }];
  if (atk === 'roarSpin') return b.stateT > 0.5 && b.state === 'attack' ? ['heavy', 0.36 + (b.stateT - 0.5) * 0.7, { sfx: 'swing' }] : ['special', b.state === 'windup' ? k * 0.5 : 0.3, { sfx: 'roar' }];
  if (atk === 'roar') return ['special', b.state === 'windup' ? k * 0.5 : 0.25 + (k - 0.4) * 0.6, { sfx: 'roar' }];
  if (atk === 'charge') return [game.boss.kind === 'trex' ? 'light' : 'heavy', k, { sfx: 'charge', step: 2 }];
  return ['light', k, { sfx: 'bite', step: 2 }];
}

// 音效節流：同一種聲音太密集時跳過（怪一多會很吵）
const lastSound = {};
function play(name, opts, gap = 0.06) {
  const now = performance.now() / 1000;
  if (now - (lastSound[name] || 0) < gap) return;
  lastSound[name] = now;
  sfx.play(name, opts);
}

const v3 = new THREE.Vector3();
function floater(x, y, z, text, kind = '') {
  v3.set(x, y, z).project(camera);
  if (Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1) return;
  const el = document.createElement('div');
  el.className = 'floater' + (kind ? ` ${kind}` : '');
  el.textContent = text;
  el.style.left = `${(v3.x * 0.5 + 0.5) * window.innerWidth}px`;
  el.style.top = `${(-v3.y * 0.5 + 0.5) * window.innerHeight}px`;
  $('#floaters').appendChild(el);
  setTimeout(() => el.remove(), 850);
}

function setAnim(state, dur, sfxKind) { game.anim = { state, t0: game.t, dur, sfx: sfxKind }; }

function handleEvents(events) {
  for (const ev of events) {
    switch (ev.type) {
      case 'fire':
        if (ev.weapon === 'bite') { fx.burst(ev.x, 0.8, ev.z, false, undefined, 0.35); play('bite', { volume: 0.45 }, 0.1); setAnim('light', 0.32, 'bite'); }
        else if (ev.weapon === 'bigBite') { fx.cone(ev.x, ev.z, ev.dir, ev.range); play('bite', { volume: 0.8, rate: 0.8 }); setAnim('light', 0.4, 'bite'); }
        else if (ev.weapon === 'tailSweep') { fx.shockwave(ev.x, ev.z, 0xffd36b, ev.area - 1); play('swing', { volume: 0.8 }); setAnim('heavy', 0.7, 'swing'); }
        else if (ev.weapon === 'roar') { fx.shockwave(ev.x, ev.z, 0xff3d6e, ev.area - 1); fx.shockwave(ev.x, ev.z, 0xffffff, ev.area * 0.6); play('roar', { volume: 0.9 }); setAnim('special', 0.9, 'roar'); game.shake = Math.max(game.shake, 0.2); }
        else if (ev.weapon === 'fearMaw') { fx.cone(ev.x, ev.z, ev.dir, ev.range, 0xff3d6e); fx.cone(ev.x, ev.z, ev.dir, ev.range * 0.7, 0xffd36b); play('roar', { volume: 0.7, rate: 1.3 }); setAnim('light', 0.45, 'bite'); game.shake = Math.max(game.shake, 0.15); }
        else if (ev.weapon === 'meteorClub') { fx.shockwave(ev.x, ev.z, 0xff8a3d, ev.area - 1); fx.shockwave(ev.x, ev.z, 0xffd36b, ev.area * 0.6); fx.dust(ev.x, ev.z, 12); play('hitHeavy', { volume: 1 }); setAnim('heavy', 0.7, 'swing'); game.shake = Math.max(game.shake, 0.4); }
        else if (ev.weapon === 'tailClub') { fx.shockwave(ev.x, ev.z, 0xff8a3d, ev.area); fx.dust(ev.x, ev.z, 8); play('hitHeavy', { volume: 0.8, rate: 0.9 }); setAnim('heavy', 0.6, 'swing'); game.shake = Math.max(game.shake, 0.2); }
        else if (ev.weapon === 'spikes') play('dodge', { volume: 0.35, rate: 1.4 }, 0.15);
        else if (ev.weapon === 'stomp') { fx.shockwave(ev.x, ev.z, 0xd8b070, ev.area - 0.5); fx.dust(ev.x, ev.z, 5); play('step', { volume: 0.7, rate: 0.8 }, 0.1); game.shake = Math.max(game.shake, 0.08); }
        else if (ev.weapon === 'rake') { fx.burst(ev.x, 0.8, ev.z, false, undefined, 0.45); play('swing', { volume: 0.4, rate: 1.5 }, 0.08); }
        else { fx.dust(ev.x, ev.z, 6); play('charge', { volume: 0.8 }); setAnim('heavy', 0.45, 'charge'); }
        break;
      case 'levelup': fx.pillar(game.run.player.x, game.run.player.z); play('start', { volume: 0.7, rate: 1.2 }); break;
      case 'fusion':
        banner(`進化！${ev.name}`); setTimeout(() => banner(''), 1800);
        fx.pillar(game.run.player.x, game.run.player.z, 0xffd36b, 14); fx.shockwave(game.run.player.x, game.run.player.z, 0xffd36b, 10);
        play('win', { volume: 1 }); game.shake = 0.4;
        break;
      case 'bossSpin': fx.shockwave(ev.x, ev.z, 0xff3d6e, 5); play('swing', { volume: 1, rate: 0.7 }); break;
      case 'bossQuake': fx.dust(ev.x, ev.z, 14); play('hitHeavy', { volume: 1.2, rate: 0.6 }); game.shake = 0.6; break;
      case 'bossSummon': fx.dust(ev.x, ev.z, 10); play('roar', { volume: 1, rate: 1.4 }); break;
      case 'dashEnd': fx.dust(ev.x, ev.z, 5); break;
      case 'hit':
        if (ev.boss) { fx.burst(ev.x, 2.2, ev.z, ev.dmg >= 20, undefined, 0.7); floater(ev.x, 4, ev.z, `-${ev.dmg}`, ev.dmg >= 20 ? 'heavy' : ''); play('hit', { volume: 0.7 }, 0.08); }
        else if (ev.dmg >= 20) floater(ev.x, 1.8, ev.z, `-${ev.dmg}`);
        break;
      case 'kill':
        if (ev.swallow && swarm.meshes[ev.kind]) { // 被咬死：吸進嘴裡
          const sc = ANIMALS[ev.kind] ? 1 : ENEMIES[ev.kind].radius / 0.6;
          swallow.add(new THREE.Mesh(swarm.meshes[ev.kind].geometry, swallowMaterials.vertex), { x: ev.x, y: 0.2, z: ev.z }, sc, landMouth, 0.26);
          play('bite', { volume: 0.4, rate: 1.2 }, 0.06);
          break;
        }
        gibs.spawn(ev.x, ev.z, (ENEMIES[ev.kind] || ANIMALS[ev.kind])?.color ?? 0x888888, ev.dir ?? 0, ev.heavy || !!ANIMALS[ev.kind]);
        if (ev.heavy) fx.burst(ev.x, 0.6, ev.z, false, undefined, 0.4);
        play('hit', { volume: 0.35, rate: 1.3 }, 0.05);
        break;
      case 'animalKill': // 打倒一隻動物：顯示進度
        floater(ev.x, 2.2, ev.z, ev.next ? `${ANIMALS[ev.kind].name} ${ev.count}/${ev.next}` : `${ANIMALS[ev.kind].name} MAX`, 'info');
        break;
      case 'animalTrait': { // 拿到／升級動物小特徵：長出部位
        const a = ANIMALS[ev.kind];
        banner(`${a.trait} Lv${ev.level}\n${a.desc}${ev.level > 1 ? ` ×${ev.level}` : ''}`, true); setTimeout(() => banner(''), 1800);
        fx.shockwave(game.run.player.x, game.run.player.z, 0x5cffb0, 5);
        play('start', { volume: 0.8, rate: 1.4 });
        rebuildPlayer();
        updateAnimalChips();
        game.closeup = { t: 0, kind: ev.kind }; game.slowmo = Math.max(game.slowmo, 1.0); // 鏡頭拉近特寫、部位發光
        break;
      }
      case 'herdAngry': play('roar', { volume: 0.6, rate: 1.6 }, 0.5); fx.dust(ev.x, ev.z, 6); break;
      case 'gem': play('ui', { volume: 0.25, rate: 1.6 }, 0.05); break;
      case 'hurt':
        game.shake = Math.max(game.shake, ev.boss ? 0.4 : 0.15);
        $('#hurt-vignette').classList.add('on');
        setTimeout(() => $('#hurt-vignette').classList.remove('on'), 60);
        play('hitHeavy', { volume: 0.6, rate: 0.8 }, 0.1);
        setAnim('hit', 0.25);
        break;
      case 'bossSpawn': banner(`大王出現：${ev.name}`); setTimeout(() => banner(''), 1800); play('roar', { volume: 1.2, rate: 0.8 }); game.shake = 0.5; break;
      case 'bossWindup': {
        const kind = ev.attack === 'roar' ? 'ring' : 'rect';
        fx.telegraph(kind, ev.x, ev.z, -ev.dir, ev.attack === 'roar' ? 8.5 : ev.attack === 'charge' ? 12 : 5.5, 0.8);
        break;
      }
      case 'bossAttack': play(ev.attack === 'charge' ? 'charge' : 'bite', { volume: 1, rate: 0.7 }); break;
      case 'bossRoar': fx.roar(ev.x, ev.z); play('roar', { volume: 1.3, rate: 0.75 }); game.shake = 0.5; break;
      case 'bossDown': fx.parry(ev.x, ev.z); fx.shockwave(ev.x, ev.z, 0xffd36b, 16); play('win'); game.shake = 0.6; game.slowmo = 0.8; break;
      case 'death': play('ko'); fx.shockwave(ev.x, ev.z, 0xff3d6e, 10); game.slowmo = 1.2; setAnim('ko', 9); break;
    }
  }
}

// ---- 升級／打王選卡 ----
function openCards() {
  const pz = game.run.paused;
  game.mode = 'cards';
  input.setEnabled(false);
  const list = $('#card-list');
  list.innerHTML = '';
  if (pz.type === 'levelup') {
    $('#cards-kicker').textContent = 'LEVEL UP';
    $('#cards-title').textContent = `升到 Lv${game.run.player.level}！選一張（只限這局）`;
    $('#cards-hint').textContent = '';
    for (const c of pz.cards) {
      const badge = c.kind === 'fup' ? '<span class="badge up">進化攻擊強化</span>' : c.kind === 'up' ? '<span class="badge up">強化</span>' : c.kind === 'new' ? '<span class="badge temp">這局限定</span>' : '<span class="badge">能力</span>';
      const hint = c.fusion ? `<div class="fusion-hint">★ 選了會進化：${c.fusion}</div>` : '';
      addCard(list, `${badge}<div class="n">${c.name}</div><div class="d">${c.desc}</div>${hint}`, () => {
        chooseCard(game.run, c.id);
        play('ui', { volume: 0.6 });
        afterCards();
      });
    }
  } else if (pz.type === 'aquaBoss') {
    $('#cards-kicker').textContent = 'BOSS DOWN';
    $('#cards-title').textContent = `打倒了${pz.name}！選一個水生特徵帶上岸`;
    $('#cards-hint').textContent = '一生只能選一次，選了就上岸';
    for (const o of pz.options) {
      addCard(list, `<span class="badge">水生特徵</span><div class="n">${o.name}</div><div class="d">上岸後：${o.landDesc}</div>`, () => {
        game.genome = completeAqua(game.genome, o.id);
        saveGenome();
        play('win');
        startShore(game.run); // 珊瑚礁南邊出現沙灘，游過去上岸
        reefWorld.showBeach(true);
        game.mode = 'run'; show(null); input.setEnabled(true);
        banner('游到沙灘上岸！', true); setTimeout(() => banner(''), 2200);
      });
    }
  } else {
    $('#cards-kicker').textContent = 'BOSS DOWN';
    $('#cards-title').textContent = `打倒了${pz.name}！永久吸收一個部位`;
    $('#cards-hint').textContent = '每一格只能放一種恐龍的部位；吸收後永久保留';
    for (const o of pz.options) {
      const badge = o.level ? `<span class="badge up">升級 Lv${o.level}→${o.level + 1}</span>` : o.replaces ? '<span class="badge temp">替換</span>' : '<span class="badge">新部位</span>';
      const swap = o.replaces ? `<div class="swap">會換掉：${TRAITS[o.replaces].name}（${SOURCE_NAMES[TRAITS[o.replaces].source]}）</div>` : '';
      addCard(list, `${badge}<div class="n">${o.name}</div><div class="p">${SLOT_NAMES[o.slot]}｜${SOURCE_NAMES[o.source]}</div><div class="d">${o.desc}</div>${swap}`, () => {
        claimBossTrait(game.run, o.id);
        game.genome = addTrait(game.genome, o.id);
        saveGenome();
        game.absorbed.push(o.name);
        if (game.boss) { scene.remove(game.boss.model); game.boss = null; }
        rebuildPlayer();
        play('win');
        toast(`永久吸收了「${o.name}」！`);
        afterCards();
      });
    }
  }
  show('screen-cards');
}

function addCard(list, html, onPick) {
  const el = document.createElement('button');
  el.className = 'absorb';
  el.innerHTML = html;
  el.addEventListener('click', onPick, { once: true });
  list.appendChild(el);
}

function afterCards() {
  if (game.run.paused) { openCards(); return; }
  game.mode = 'run';
  show(null);
  input.setEnabled(true);
}

function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  $('#app').appendChild(el);
  setTimeout(() => el.remove(), 2500);
}

function banner(text, small = false) {
  const b = $('#banner');
  if (b.textContent !== text) { b.classList.remove('show'); void b.offsetWidth; }
  b.textContent = text;
  b.classList.toggle('small', small); // 小字、放上方：不擋住特寫中的生物
  b.classList.toggle('show', !!text);
}

// ---- 結算 ----
function endRun() {
  if (game.mode === 'result') return;
  game.mode = 'result';
  input.setEnabled(false);
  const r = game.run;
  game.genome = recordRun(game.genome, { time: r.time, kills: r.kills });
  saveGenome();
  setTimeout(() => {
    $('#result-kicker').textContent = 'RUN OVER';
    $('#btn-again').textContent = '再出發';
    $('#result-text').textContent = `存活 ${fmtTime(r.time)}`;
    const bosses = r.bossCount - (r.boss ? 1 : 0);
    $('#result-sub').innerHTML = `擊殺 ${r.kills}｜打倒大王 ${bosses}｜等級 ${r.player.level}<br>`
      + (game.absorbed.length ? `這局永久吸收：${game.absorbed.join('、')}` : '這局沒有吸收新特徵')
      + `<br>最佳存活 ${fmtTime(game.genome.bestTime)}`;
    show('screen-result');
  }, 1500);
}

// ---- HUD ----
function updateHud(instant = false) {
  const r = game.run, p = r.player;
  const pct = `${Math.max(0, p.hp / p.maxHp) * 100}%`;
  $('#p-hp').style.width = pct;
  const lag = $('#p-lag');
  if (instant) { lag.style.transition = 'none'; lag.style.width = pct; void lag.offsetWidth; lag.style.transition = ''; } else lag.style.width = pct;
  $('#hp-text').textContent = `血量 ${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`;
  $('#xp-fill').style.width = `${(p.xp / p.xpNext) * 100}%`;
  $('#xp-lv').textContent = `Lv${p.level}`;
  $('#run-time').textContent = fmtTime(r.time);
  $('#run-kills').textContent = `擊殺 ${r.kills}`;
  const b = r.boss;
  $('#bossbar').classList.toggle('hidden', !b);
  if (b) {
    $('#boss-name').textContent = b.name;
    const bp = `${Math.max(0, b.hp / b.maxHp) * 100}%`;
    $('#b-hp').style.width = bp; $('#b-lag').style.width = bp;
  }
}

// 地上獸群：還在吃草、而且在畫面外的群，畫面邊緣顯示綠色小箭頭
const herdArrows = [];
const herdTop = () => (portrait ? 150 : 100); // 上方留給血條、計時器
// 鏡頭不轉：世界 +x＝畫面右、世界 +z＝畫面下，所以直接用世界方向算箭頭（南方在鏡頭背後也不會反）
function herdArrow(h, p) {
  v3.set(h.x, 1, h.z).project(camera);
  if (v3.z < 1 && Math.abs(v3.x) < 0.92 && Math.abs(v3.y) < 0.88) return null; // 在畫面內
  const W = window.innerWidth, H = window.innerHeight, m = 30;
  const ang = Math.atan2(h.z - p.z, h.x - p.x);
  const cx = W / 2, cy = (herdTop() + H - m) / 2, hw = W / 2 - m, hh = (H - m - herdTop()) / 2; // 上方留給血條、計時器
  const k = Math.min(hw / Math.abs(Math.cos(ang) || 1e-6), hh / Math.abs(Math.sin(ang) || 1e-6));
  return { x: cx + Math.cos(ang) * k, y: cy + Math.sin(ang) * k, angle: ang };
}

function updateHerdArrows() {
  const p0 = game.run?.player;
  const herds = game.mode === 'run' && game.run ? game.run.herds.filter((h) => !h.angry && (p0.sense || Math.hypot(h.x - p0.x, h.z - p0.z) < HERD_ARROW_RANGE)) : []; // 電感應：不限距離
  herds.forEach((h, i) => {
    if (!herdArrows[i]) { const el = document.createElement('div'); el.className = 'herd-arrow'; el.innerHTML = '<div class="tri"></div><span></span>'; $('#hud').appendChild(el); herdArrows[i] = el; }
    const el = herdArrows[i];
    const a = herdArrow(h, game.run.player);
    el.style.display = a ? 'block' : 'none';
    if (a) { el.style.transform = `translate(${a.x}px, ${a.y}px)`; el.firstChild.style.transform = `rotate(${a.angle}rad)`; el.lastChild.textContent = ANIMALS[h.kind].name; }
  });
  for (let i = herds.length; i < herdArrows.length; i++) herdArrows[i].style.display = 'none';
}

function updateAnimalChips() {
  const r = game.run;
  $('#animal-chips').innerHTML = r ? Object.entries(r.animals).map(([k, lv]) => `<span>${ANIMALS[k].trait}<i>${lv}</i></span>`).join('') : '';
}

function updateBossArrow() {
  const el = $('#foe-arrow');
  const b = game.run?.boss;
  const a = b && game.mode === 'run' ? rig.offscreenArrow(b, window.innerWidth, window.innerHeight) : null;
  el.style.display = a ? 'block' : 'none';
  if (a) el.style.transform = `translate(${a.x}px, ${a.y}px) rotate(${a.angle}rad)`;
}

// ---- 按鈕 ----
$('#btn-continue').addEventListener('click', async () => { await sfx.unlock(); sfx.play('ui'); enterHub(); });
$('#btn-new').addEventListener('click', async () => {
  await sfx.unlock();
  if (!(await askConfirm('重新開始會刪除你的生物和所有永久特徵，從細胞重新進化，確定嗎？'))) return;
  game.genome = newGenome();
  saveGenome();
  enterHub();
});
$('#btn-hub-back').addEventListener('click', () => { sfx.play('ui'); enterTitle(); });
$('#btn-go').addEventListener('click', () => { sfx.play('ui'); startRun(); });
$('#btn-again').addEventListener('click', () => { sfx.play('ui'); startRun(); });
$('#btn-to-hub').addEventListener('click', () => { sfx.play('ui'); enterHub(); });
$('#btn-pause').addEventListener('click', () => {
  if (game.mode !== 'run') return;
  game.mode = 'paused'; input.setEnabled(false); show('screen-pause');
});
$('#btn-resume').addEventListener('click', () => { game.mode = 'run'; show(null); input.setEnabled(true); });
$('#btn-giveup').addEventListener('click', () => { game.run.over = true; if (game.run.kind) endStageRun(); else endRun(); });
function syncMute() { for (const b of document.querySelectorAll('.mute-toggle')) b.querySelector('use').setAttribute('href', sfx.muted ? '#i-mute' : '#i-sound'); }
for (const b of document.querySelectorAll('.mute-toggle')) b.addEventListener('click', async () => { await sfx.unlock(); sfx.setMuted(!sfx.muted); syncMute(); });
syncMute();

// ---- 每一幀 ----
let last = performance.now();
function frame(now) {
  const realDt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const dt = game.slowmo > 0 ? realDt * 0.3 : realDt;
  game.slowmo = Math.max(0, game.slowmo - realDt);
  game.t += dt;

  if (game.mode === 'title') {
    const a = Math.sin(game.t * 0.25) * 0.35, far = portrait ? 1.9 : 1;
    camera.position.set(Math.sin(a) * 20 * far, 11 * far, Math.cos(a) * 20 * far);
    camera.lookAt(0, portrait ? 1.5 : 3.4, 0);
    game.showcase[0]?.userData.animate?.('idle', game.t);
    game.showcase[1]?.userData.animate?.('idle', game.t + 1.3);
    if (world !== 'land' && game.showcase[0]) game.showcase[0].rotation.y = game.t * 0.4;
    worldUpdate(game.t, { x: 0, z: 0 });
  } else if (game.mode === 'hub') {
    const m = game.showcase[0];
    if (m) { m.rotation.y = game.t * 0.5; m.userData.animate?.('idle', game.t); }
    const sc = (world === 'land' ? creatureSpecies(game.genome).scale : 0.8) * (portrait ? 1.6 : 1); // 生物長大了（或直拿）鏡頭就拉遠
    camera.position.set(0, 4.2 * sc, 9.5 * sc);
    camera.lookAt(0, 1.3 * sc, 0);
    worldUpdate(game.t, { x: 0, z: 0 });
  } else if (game.mode === 'transition' && game.trans) {
    transitionFrame(dt, realDt);
  } else if (game.run && game.run.kind) {
    stageFrame(dt, realDt);
  } else if (game.run && game.player) {
    const r = game.run;
    if (game.mode === 'run') {
      game.acc += dt;
      let steps = 0;
      while (game.acc >= DT && steps < 5) {
        const raw = input.read();
        stepRun(r, rig.stickToWorld(raw.sx, raw.sy), DT);
        handleEvents(r.events);
        game.acc -= DT; steps++;
        if (r.paused || r.over) break;
      }
      if (steps === 5) game.acc = 0;
      if (r.over) endRun();
      else if (r.paused) { game.acc = 0; openCards(); }
    }
    // 玩家模型
    const p = r.player, pm = game.player;
    pm.position.set(p.x, 0, p.z);
    pm.rotation.y = -p.facing;
    const an = game.anim;
    const k = an.dur ? (game.t - an.t0) / an.dur : 1;
    if (r.over) pm.userData.animate('ko', game.t, Math.min(1, k * 3));
    else if (k < 1) pm.userData.animate(an.state, game.t, k, 1, { sfx: an.sfx, step: 2, time: game.t - an.t0 });
    else pm.userData.animate(p.moving ? 'walk' : 'idle', game.t, 0, 1);
    pm.visible = !(p.iframes > 0 && !p.dash && Math.floor(game.t * 20) % 2 === 0); // 被打後閃爍
    game.halo.position.set(p.x, 0.06, p.z);
    // 大王
    syncBoss();
    if (game.boss && r.boss) {
      const b = r.boss, bm = game.boss.model;
      bm.position.set(b.x, 0, b.z);
      bm.rotation.y = -b.facing;
      const [st, bk, ex] = bossAnim(b);
      bm.userData.animate(st, game.t, bk, 1, ex);
      for (const mat of bm.userData.materials) mat.emissive?.setScalar(b.flash > 0 ? 0.6 : 0);
    } else if (game.boss && !r.boss) game.boss.model.userData.animate('ko', game.t, 1);
    swarm.update(r.enemies, game.t);
    gems.update(r.gems, game.t);
    allies.update(r.minions, game.t);
    spikes.update(r.projectiles);
    cracks.update(r.traps, game.t);
    clawRing.update(r.aura, p, game.t);
    const live = new Set(r.hazards);
    for (const h of r.hazards) { fx.hazardRing(h); hazardMeshes.add(h); }
    for (const h of hazardMeshes) if (!live.has(h)) { fx.dropHazard(h); hazardMeshes.delete(h); }
    // 拿到動物小特徵：鏡頭拉近約 1.3 秒，新部位發光
    const cu = game.closeup;
    let zoom = 0;
    if (cu) {
      cu.t += realDt;
      const T = CLOSEUP_TIME, u = cu.t / T;
      zoom = Math.max(0, Math.min(1, u / 0.2, (1 - u) / 0.3));
      const glow = u < 1 ? 0.35 + 0.35 * Math.sin(cu.t * 14) : 0;
      for (const mat of game.player.userData.materials) if (mat.userData.animal === cu.kind) mat.emissive?.setHex(0xffffff).multiplyScalar(glow);
      if (u >= 1) game.closeup = null;
    }
    rig.height = (rig.baseH ?? rig.height) * (1 - 0.6 * zoom);
    rig.back = (rig.baseB ?? rig.back) * (1 - 0.55 * zoom);
    rig.update(p, null, realDt);
    if (game.shake > 0) { rig.shake(game.shake); game.shake = Math.max(0, game.shake - realDt * 2); }
    arena.update(game.t, rig.focus);
    updateHud();
    updateBossArrow();
    updateHerdArrows();
  }

  fx.update(dt);
  swallow.update(realDt);
  gibs.update(dt);
  outline.render(scene, camera);
  requestAnimationFrame(frame);
}

window.__game = game; // 方便自動化測試讀狀態
window.__sfx = sfx;

enterTitle();
requestAnimationFrame(frame);
