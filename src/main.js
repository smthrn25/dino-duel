import * as THREE from 'three';
import './style.css';
import { SPECIES, SPECIES_LIST } from './data/species.js';
import { createWorld, step, actionProgress } from './game/combat.js';
import { createAI, aiInput } from './game/ai.js';
import { createRng } from './game/rng.js';
import { createModel } from './models/index.js';
import { buildArena } from './render/arena.js';
import { CameraRig } from './render/cameraRig.js';
import { Effects } from './render/effects.js';
import { Input } from './ui/input.js';
import { sfx } from './audio/sfx.js';

const $ = (s) => document.querySelector(s);
const DT = 1 / 60;
const AI_LEVEL = 'normal';

// ---- three.js 基本設定 ----
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
buildArena(scene);
const rig = new CameraRig(camera);
const fx = new Effects(scene);
const input = new Input($('#app'));

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // 直向或很窄時把視角放寬，避免恐龍被切掉
  camera.fov = w / h < 1.5 ? 55 : 45;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---- 遊戲狀態 ----
const game = {
  mode: 'title',        // title | select | countdown | fight | result
  pick: SPECIES_LIST[0].id,
  world: null,
  models: [],
  ai: null,
  t: 0,
  modeT: 0,
  acc: 0,
  shake: 0,
  stepTimer: 0,
};

function clearModels() {
  game.models.forEach((m) => scene.remove(m));
  game.models = [];
}

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
  $('#hud').classList.toggle('hidden', id !== null);
}

// 標題畫面：兩隻恐龍對峙、鏡頭慢慢繞
function enterTitle() {
  game.mode = 'title'; game.modeT = 0;
  clearModels();
  const a = createModel(SPECIES.trex), b = createModel(SPECIES.triceratops);
  a.position.set(-3.2, 0, 0); a.rotation.y = 0;
  b.position.set(3.2, 0, 0); b.rotation.y = Math.PI;
  scene.add(a, b);
  game.models = [a, b];
  show('screen-title');
}

function enterSelect() {
  game.mode = 'select'; game.modeT = 0;
  clearModels();
  renderCards();
  showPreview();
  show('screen-select');
}

function showPreview() {
  clearModels();
  const m = createModel(SPECIES[game.pick]);
  scene.add(m);
  game.models = [m];
}

function renderCards() {
  const max = { hp: 320, speed: 5, light: 20, heavy: 32 };
  $('#cards').innerHTML = '';
  SPECIES_LIST.forEach((s, i) => {
    const el = document.createElement('button');
    el.className = 'card' + (s.id === game.pick ? ' selected' : '');
    const bar = (label, v, m) => `<div class="stat"><span>${label}</span><i><b style="width:${Math.round((v / m) * 100)}%"></b></i></div>`;
    el.innerHTML = `<div class="n">${s.name}</div><div class="l">${s.latin}</div><div class="b">${s.blurb}</div>
      ${bar('血量', s.hp, max.hp)}${bar('速度', s.speed, max.speed)}${bar('輕攻', s.light.damage, max.light)}${bar('重攻', s.heavy.damage, max.heavy)}
      <div class="moves">輕：${s.light.name}｜重：${s.heavy.name}</div>`;
    el.addEventListener('click', () => {
      game.pick = s.id;
      document.querySelectorAll('.card').forEach((c) => c.classList.remove('selected'));
      el.classList.add('selected');
      showPreview();
    });
    // 卡片放兩側：第一張左、第二張右（中間留給模型）
    el.style.order = i;
    $('#cards').appendChild(el);
  });
}

function startFight() {
  const me = SPECIES[game.pick];
  // 第一版只有兩隻：對手是另一隻
  const foe = SPECIES_LIST.find((s) => s.id !== me.id) ?? me;
  game.world = createWorld(me, foe);
  game.ai = createAI(createRng(Date.now() & 0xffffffff), AI_LEVEL);
  clearModels();
  game.models = game.world.fighters.map((f) => { const m = createModel(f.species); scene.add(m); return m; });
  rig.ready = false;
  $('#p-name').textContent = `${me.name}（你）`;
  $('#e-name').textContent = foe.name;
  $('#lbl-light').textContent = me.light.name;
  $('#lbl-heavy').textContent = me.heavy.name;
  updateHud();
  show(null);
  game.mode = 'countdown'; game.modeT = 0;
  input.setEnabled(false);
  sfx.play('start');
}

function updateHud() {
  const [p, e] = game.world.fighters;
  const set = (el, f) => {
    const r = f.hp / f.species.hp;
    el.style.width = `${r * 100}%`;
    el.style.background = r > 0.5 ? '#58d68d' : r > 0.25 ? '#f4d03f' : '#e74c3c';
  };
  set($('#p-hp'), p); set($('#e-hp'), e);
}

function banner(text) {
  const b = $('#banner');
  b.textContent = text;
  b.classList.toggle('show', !!text);
}

function endFight() {
  game.mode = 'result'; game.modeT = 0;
  input.setEnabled(false);
  const won = game.world.winner === 0;
  $('#result-text').textContent = won ? '勝利！' : '落敗…';
  $('#result-text').style.color = won ? '#f4d03f' : '#e74c3c';
  sfx.play(won ? 'win' : 'lose');
  setTimeout(() => { if (game.mode === 'result') show('screen-result'); }, 1200);
}

// ---- 按鈕 ----
$('#btn-start').addEventListener('click', async () => { await sfx.unlock(); sfx.play('ui'); enterSelect(); });
$('#btn-back').addEventListener('click', () => { sfx.play('ui'); enterTitle(); });
$('#btn-fight').addEventListener('click', () => { sfx.play('ui'); startFight(); });
$('#btn-again').addEventListener('click', () => { sfx.play('ui'); startFight(); });
$('#btn-change').addEventListener('click', () => { sfx.play('ui'); enterSelect(); });
$('#btn-exit').addEventListener('click', () => { sfx.play('ui'); banner(''); enterSelect(); });
function syncMute() { for (const b of document.querySelectorAll('.mute-toggle')) b.textContent = sfx.muted ? '🔇' : '🔊'; }
for (const b of document.querySelectorAll('.mute-toggle')) {
  b.addEventListener('click', async () => { await sfx.unlock(); sfx.setMuted(!sfx.muted); syncMute(); });
}
syncMute();

// ---- 每一幀 ----
function animateFighter(model, f, t) {
  model.position.set(f.x, 0, f.z);
  model.rotation.y = -f.facing;
  const state = f.state === 'idle' && f.moveSpeed > 0 ? 'walk' : f.state;
  model.userData.animate(state, t, actionProgress(f), f.moveSpeed);
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'attack') sfx.play(ev.sfx, { volume: ev.who === 0 ? 1 : 0.8 });
    if (ev.type === 'dodge') sfx.play('dodge', { volume: 0.7 });
    if (ev.type === 'hit') {
      fx.burst(ev.x, 2, ev.z, ev.heavy ? 20 : 12, ev.heavy ? 8 : 6);
      fx.flash(game.models[ev.target]);
      sfx.play(ev.heavy ? 'hitHeavy' : 'hit');
      game.shake = ev.heavy ? 0.35 : 0.15;
      updateHud();
    }
    if (ev.type === 'ko') sfx.play('ko');
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  game.t += dt;
  game.modeT += dt;

  if (game.mode === 'title') {
    const a = game.t * 0.15;
    camera.position.set(Math.cos(a) * 17, 5, Math.sin(a) * 17);
    camera.lookAt(0, 3.2, 0); // 看高一點，恐龍落在標題和按鈕之間
    game.models[0].userData.animate('idle', game.t);
    game.models[1].userData.animate('idle', game.t + 1.3);
  } else if (game.mode === 'select') {
    const m = game.models[0];
    m.rotation.y = game.t * 0.6;
    m.userData.animate('idle', game.t);
    camera.position.set(0, 4.5, 10.5);
    camera.lookAt(0, 2.2, 0);
  } else if (game.world) {
    const w = game.world;
    if (game.mode === 'countdown') {
      const n = 3 - Math.floor(game.modeT / 0.7);
      banner(n > 0 ? String(n) : '開打！');
      if (game.modeT > 2.1 && game.mode === 'countdown') { game.mode = 'fight'; input.setEnabled(true); sfx.play('roar'); }
    } else if (game.mode === 'fight' && game.modeT > 0.6) banner('');

    // 固定步長跑邏輯（每秒 60 次），畫面幀率不同也一樣公平
    game.acc += dt;
    let steps = 0;
    while (game.acc >= DT && steps < 5) {
      const raw = input.read();
      const mv = rig.stickToWorld(raw.sx, raw.sy);
      const pIn = game.mode === 'fight' ? { ...mv, light: raw.light, heavy: raw.heavy, dodge: raw.dodge } : {};
      const eIn = game.mode === 'fight' ? aiInput(game.ai, w, 1, DT) : {};
      step(w, [pIn, eIn], DT);
      handleEvents(w.events);
      game.acc -= DT; steps++;
      if (w.winner !== null && game.mode === 'fight') { endFight(); break; }
    }
    if (steps === 5) game.acc = 0;

    // 腳步聲（只有玩家，避免太吵）
    const p = w.fighters[0];
    if (p.state === 'walk') {
      game.stepTimer -= dt * Math.max(p.moveSpeed, 0.4);
      if (game.stepTimer <= 0) { sfx.play('step', { volume: 0.35 }); game.stepTimer = 0.32; }
    }

    w.fighters.forEach((f, i) => animateFighter(game.models[i], f, game.t + i));
    rig.update(w.fighters[0], w.fighters[1], dt);
    if (game.shake > 0) { rig.shake(camera, game.shake); game.shake = Math.max(0, game.shake - dt * 1.5); }
  }

  fx.update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// 方便自動化測試讀狀態
window.__game = game;
window.__sfx = sfx;

enterTitle();
requestAnimationFrame(frame);
