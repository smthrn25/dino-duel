import * as THREE from 'three';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import './style.css';
import { SPECIES, SPECIES_LIST, ALT_COLORS, RULES } from './data/species.js';
import { createWorld, step, actionProgress } from './game/combat.js';
import { createAI, aiInput, DIFFICULTY } from './game/ai.js';
import { createRng } from './game/rng.js';
import { createModel } from './models/index.js';
import { buildArena, PALETTE } from './render/arena.js';
import { CameraRig } from './render/cameraRig.js';
import { Effects } from './render/effects.js';
import { Input } from './ui/input.js';
import { sfx } from './audio/sfx.js';

const $ = (s) => document.querySelector(s);
const DT = 1 / 60;
const DIFF_KEY = 'dino-duel-difficulty';
const ICONS = { bite: 'i-bite', stab: 'i-stab', swing: 'i-swing', charge: 'i-charge' };


// ---- three.js 基本設定 ----
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
// 卡通描邊：逐物件描邊，比全畫面後製省效能（手機友善）
const outline = new OutlineEffect(renderer, { defaultThickness: 0.004, defaultColor: new THREE.Color(PALETTE.outline).toArray() });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
const arena = buildArena(scene);
const rig = new CameraRig(camera);
const fx = new Effects(scene);
const input = new Input($('#app'));

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 1.5 ? 52 : 42;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---- 遊戲狀態 ----
const game = {
  mode: 'title',        // title | select | countdown | fight | result
  pick: SPECIES_LIST[0].id,
  difficulty: DIFFICULTY[localStorage.getItem(DIFF_KEY)] ? localStorage.getItem(DIFF_KEY) : 'normal',
  foeId: null,
  world: null,
  models: [],
  halos: [],
  ai: null,
  t: 0, modeT: 0, acc: 0, shake: 0, stepTimer: 0,
  slowmo: 0,            // 擊倒最後一下的慢動作（剩餘秒數，真實時間）
};

function clearModels() {
  game.models.forEach((m) => scene.remove(m));
  game.halos.forEach((h) => scene.remove(h));
  game.models = []; game.halos = [];
}

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
  $('#hud').classList.toggle('hidden', id !== null);
}

// 標題：兩隻在場中對峙，鏡頭慢慢繞
function enterTitle() {
  game.mode = 'title'; game.modeT = 0;
  clearModels();
  const a = createModel(SPECIES.trex), b = createModel(SPECIES.triceratops);
  a.position.set(-5.5, 0, 1); b.position.set(5, 0, 1); b.rotation.y = Math.PI;
  scene.add(a, b);
  game.models = [a, b];
  show('screen-title');
}

function enterSelect() {
  game.mode = 'select'; game.modeT = 0;
  renderCards();
  renderDifficulty();
  showPreview();
  show('screen-select');
}

function showPreview() {
  clearModels();
  const m = createModel(SPECIES[game.pick]);
  scene.add(m);
  game.models = [m];
  const halo = fx.makeHalo(0xffd36b, 3.2);
  game.halos = [halo];
}

function renderCards() {
  const max = { hp: 380, speed: 8, combo: 45, heavy: 30 };
  $('#cards').innerHTML = '';
  SPECIES_LIST.forEach((s) => {
    const el = document.createElement('button');
    el.className = 'card' + (s.id === game.pick ? ' selected' : '');
    const bar = (label, v, m) => `<div class="stat"><span>${label}</span><i><b style="width:${Math.round((v / m) * 100)}%"></b></i></div>`;
    const comboDmg = s.combo.reduce((a, m) => a + m.damage, 0);
    el.innerHTML = `<div class="tag">已選擇</div><div class="n">${s.name}</div><div class="l">${s.latin}｜${s.role}</div><div class="b">${s.blurb}</div>
      ${bar('血量', s.hp, max.hp)}${bar('速度', s.speed, max.speed)}${bar('連段', comboDmg, max.combo)}${bar('重攻', s.heavy.damage, max.heavy)}
      <div class="moves"><span>${s.heavy.name}</span><span>${s.grab.name}</span><span>★${s.special.name}</span></div>`;
    el.addEventListener('click', () => {
      sfx.play('ui');
      game.pick = s.id;
      document.querySelectorAll('.card').forEach((c) => c.classList.remove('selected'));
      el.classList.add('selected');
      showPreview();
    });
    $('#cards').appendChild(el);
  });
}

function renderDifficulty() {
  const seg = $('#difficulty');
  seg.innerHTML = '';
  for (const [key, d] of Object.entries(DIFFICULTY)) {
    const b = document.createElement('button');
    b.textContent = d.label;
    b.className = key === game.difficulty ? 'on' : '';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', key === game.difficulty);
    b.addEventListener('click', () => {
      sfx.play('ui');
      game.difficulty = key;
      localStorage.setItem(DIFF_KEY, key);
      renderDifficulty();
    });
    seg.appendChild(b);
  }
}

function startFight(sameFoe = false) {
  const me = SPECIES[game.pick];
  // 對手隨機（可能同種）；「再來一場」沿用同一個對手
  if (!sameFoe || !game.foeId) game.foeId = SPECIES_LIST[Math.floor(Math.random() * SPECIES_LIST.length)].id;
  const foe = SPECIES[game.foeId];
  const mirror = foe.id === me.id;
  game.world = createWorld(me, foe);
  game.ai = createAI(createRng((Math.random() * 2 ** 32) >>> 0), game.difficulty);
  clearModels();
  game.models = [createModel(me), createModel(foe, mirror ? ALT_COLORS[foe.id] : foe.colors)];
  game.models.forEach((m) => scene.add(m));
  game.halos = [fx.makeHalo(0xffd36b, me.radius + 0.3), fx.makeHalo(0xff3d6e, foe.radius + 0.3)];
  rig.ready = false;
  $('#p-name').textContent = `${me.name}・你`;
  $('#e-name').textContent = `${foe.name}${mirror ? '（異色）' : ''}・${DIFFICULTY[game.difficulty].label}`;
  $('#p-por').textContent = me.name[0];
  $('#e-por').textContent = foe.name[0];
  $('#lbl-light').textContent = me.combo[0].name;
  $('#lbl-heavy').textContent = me.heavy.name;
  $('#lbl-grab').textContent = me.grab.name;
  $('#lbl-special').textContent = me.special.name;
  $('#ico-light').setAttribute('href', `#${ICONS[me.combo[0].sfx] ?? 'i-bite'}`);
  $('#ico-heavy').setAttribute('href', `#${ICONS[me.heavy.sfx] ?? 'i-swing'}`);
  updateHud(true);
  show(null);
  game.mode = 'countdown'; game.modeT = 0;
  input.setEnabled(false);
  sfx.play('start');
}

function updateHud(instant = false) {
  const set = (fill, lag, f) => {
    const pct = `${(f.hp / f.species.hp) * 100}%`;
    fill.style.width = pct;
    if (instant) { lag.style.transition = 'none'; lag.style.width = pct; void lag.offsetWidth; lag.style.transition = ''; }
    else lag.style.width = pct; // 白色殘影慢一點跟上，看得出剛扣了多少
  };
  const [p, e] = game.world.fighters;
  set($('#p-hp'), $('#p-lag'), p);
  set($('#e-hp'), $('#e-lag'), e);
}

function updateCooldowns() {
  const [p, e] = game.world.fighters;
  $('.act.guard .cd').style.transform = `scaleY(${p.dodgeCd / p.species.dodge.cooldown})`;
  const pr = p.energy / RULES.energyMax, er = e.energy / RULES.energyMax;
  $('#p-en').style.width = `${pr * 100}%`;
  $('#e-en').style.width = `${er * 100}%`;
  $('#p-en').parentElement.classList.toggle('full', pr >= 1);
  $('#e-en').parentElement.classList.toggle('full', er >= 1);
  $('.act.special').classList.toggle('ready', pr >= 1);
  $('.act.special .charge').style.height = `${pr * 100}%`;
}

const v3 = new THREE.Vector3();
function floater(x, y, z, text, kind = '') {
  v3.set(x, y, z).project(camera);
  const el = document.createElement('div');
  el.className = 'floater' + (kind ? ` ${kind}` : '');
  el.textContent = text;
  el.style.left = `${(v3.x * 0.5 + 0.5) * window.innerWidth}px`;
  el.style.top = `${(-v3.y * 0.5 + 0.5) * window.innerHeight}px`;
  $('#floaters').appendChild(el);
  setTimeout(() => el.remove(), 850);
}

function banner(text) {
  const b = $('#banner');
  if (b.textContent !== text) { b.classList.remove('show'); void b.offsetWidth; }
  b.textContent = text;
  b.classList.toggle('show', !!text);
}

function endFight() {
  game.mode = 'result'; game.modeT = 0;
  input.setEnabled(false);
  const won = game.world.winner === 0;
  $('#result-kicker').textContent = won ? 'VICTORY' : 'DEFEATED';
  $('#result-text').textContent = won ? '勝利' : '落敗';
  $('#screen-result').classList.toggle('lose', !won);
  sfx.play(won ? 'win' : 'lose');
  setTimeout(() => { if (game.mode === 'result') show('screen-result'); }, 1400);
}

// ---- 按鈕 ----
$('#btn-start').addEventListener('click', async () => { await sfx.unlock(); sfx.play('ui'); enterSelect(); });
$('#btn-back').addEventListener('click', () => { sfx.play('ui'); enterTitle(); });
$('#btn-fight').addEventListener('click', () => { sfx.play('ui'); startFight(); });
$('#btn-again').addEventListener('click', () => { sfx.play('ui'); startFight(true); });
$('#btn-change').addEventListener('click', () => { sfx.play('ui'); enterSelect(); });
$('#btn-exit').addEventListener('click', () => { sfx.play('ui'); banner(''); enterSelect(); });
function syncMute() {
  for (const b of document.querySelectorAll('.mute-toggle')) b.querySelector('use').setAttribute('href', sfx.muted ? '#i-mute' : '#i-sound');
}
for (const b of document.querySelectorAll('.mute-toggle')) {
  b.addEventListener('click', async () => { await sfx.unlock(); sfx.setMuted(!sfx.muted); syncMute(); });
}
syncMute();

// ---- 每一幀 ----
function animateFighter(model, f, t) {
  model.position.set(f.x, f.y, f.z);
  model.rotation.y = -f.facing;
  model.userData.animate(f.state, t, actionProgress(f), f.moveSpeed, { step: f.comboStep, time: f.t });
}

function handleEvents(events) {
  const w = game.world;
  const H = (i) => 2 * (w.fighters[i].species.scale ?? 1);
  for (const ev of events) {
    const f = w.fighters[ev.who];
    switch (ev.type) {
      case 'attack': sfx.play(ev.sfx, { volume: ev.who === 0 ? 1 : 0.8, rate: ev.step === 2 ? 0.85 : 1 }); break;
      case 'dodge': sfx.play('dodge', { volume: 0.7 }); fx.dust(f.x, f.z, 5); break;
      case 'grabStart': sfx.play('dodge', { volume: 0.5, rate: 0.7 }); break;
      case 'grabWhiff': floater(f.x, H(ev.who) * 2.2, f.z, '抓空', 'info'); break;
      case 'grab': sfx.play('hit', { rate: 0.7 }); floater(f.x, H(ev.who) * 2.4, f.z, w.fighters[ev.who].species.grab.name, 'info'); break;
      case 'special':
        sfx.play(ev.sfx === 'roar' ? 'roar' : 'charge', { volume: 1.2 });
        floater(f.x, H(ev.who) * 2.6, f.z, ev.name, 'parry');
        game.shake = 0.25;
        break;
      case 'roar': fx.roar(f.x, f.z); sfx.play('roar', { volume: 1.3, rate: 0.9 }); game.shake = 0.5; break;
      case 'stun': { const t = w.fighters[ev.target]; floater(t.x, H(ev.target) * 2.4, t.z, '嚇呆了！', 'info'); break; }
      case 'block': {
        const t = w.fighters[ev.target];
        fx.blockSpark(t.x, H(ev.target), t.z);
        sfx.play('hit', { volume: 0.5, rate: 1.5 });
        floater(t.x, H(ev.target) * 2.2, t.z, ev.damage > 0 ? `格擋 -${ev.damage}` : '格擋', 'info');
        updateHud();
        break;
      }
      case 'parry': {
        fx.parry(f.x, f.z);
        sfx.play('start', { volume: 1, rate: 1.4 });
        floater(f.x, H(ev.who) * 2.6, f.z, '完美格擋！', 'parry');
        game.shake = 0.2;
        break;
      }
      case 'clash': fx.parry(ev.x, ev.z); sfx.play('hitHeavy', { rate: 1.3 }); break;
      case 'hit': {
        const t = w.fighters[ev.target];
        if (ev.armor) {
          fx.armorSpark(ev.x, H(ev.target), ev.z);
          fx.flash(game.models[ev.target], 0.08);
          floater(ev.x, H(ev.target) * 2.3, ev.z, `霸體 -${ev.damage}`, 'info');
          sfx.play('hit', { volume: 0.6, rate: 0.7 });
        } else {
          fx.burst(ev.x, H(ev.target), ev.z, ev.heavy);
          fx.flash(game.models[ev.target]);
          floater(ev.x, H(ev.target) * 2.3, ev.z, `-${ev.damage}`, ev.heavy ? 'heavy' : '');
          sfx.play(ev.heavy ? 'hitHeavy' : 'hit', { volume: 1.1 });
          if (ev.heavy) sfx.play('hit', { volume: 0.6, rate: 0.6 }); // 疊一層低音，打擊更厚
          game.shake = ev.heavy ? 0.45 : 0.12;
          if (ev.knockdown) fx.dust(t.x, t.z, 10);
        }
        updateHud();
        break;
      }
      case 'getup': fx.dust(f.x, f.z, 6); break;
      case 'ko': sfx.play('ko'); fx.shockwave(f.x, f.z, 0xffd36b, 14); game.slowmo = 1.1; break;
    }
  }
}

function updateFoeArrow() {
  const el = $('#foe-arrow');
  const foe = game.world.fighters[1];
  const a = game.mode === 'fight' ? rig.offscreenArrow(foe, window.innerWidth, window.innerHeight) : null;
  el.style.display = a ? 'block' : 'none';
  if (a) el.style.transform = `translate(${a.x}px, ${a.y}px) rotate(${a.angle}rad)`;
}

let last = performance.now();
function frame(now) {
  const realDt = Math.min((now - last) / 1000, 0.1);
  last = now;
  // 擊倒慢動作：剩餘時間內遊戲時間變慢
  const dt = game.slowmo > 0 ? realDt * 0.25 : realDt;
  game.slowmo = Math.max(0, game.slowmo - realDt);
  game.t += dt;
  game.modeT += dt;

  if (game.mode === 'title') {
    // 從正面偏高處拍兩隻對峙，左右緩慢擺動（不繞到障礙物後面）
    const a = Math.sin(game.t * 0.25) * 0.35;
    camera.position.set(Math.sin(a) * 20, 11, Math.cos(a) * 20);
    camera.lookAt(0, 3.4, 0);
    game.models[0].userData.animate('idle', game.t);
    game.models[1].userData.animate('idle', game.t + 1.3);
    arena.update(game.t, { x: 0, z: 0 });
  } else if (game.mode === 'select') {
    const m = game.models[0];
    m.rotation.y = game.t * 0.5;
    m.userData.animate('idle', game.t);
    const s = SPECIES[game.pick].scale ?? 1;
    camera.position.set(0, 4.5 * s + 1, 12 * s + 4);
    camera.lookAt(0, 2.4 * s, 0);
    arena.update(game.t, { x: 0, z: 0 });
  } else if (game.world) {
    const w = game.world;
    if (game.mode === 'countdown') {
      const n = 3 - Math.floor(game.modeT / 0.7);
      banner(n > 0 ? String(n) : '開打');
      if (game.modeT > 2.1) { game.mode = 'fight'; input.setEnabled(true); sfx.play('roar'); }
    } else if (game.mode === 'fight' && game.modeT > 0.6) banner('');

    // 固定步長跑邏輯（每秒 60 次），畫面幀率不同也一樣公平
    game.acc += dt;
    let steps = 0;
    while (game.acc >= DT && steps < 5) {
      const raw = input.read();
      const mv = rig.stickToWorld(raw.sx, raw.sy);
      const pIn = game.mode === 'fight' ? { ...mv, light: raw.light, heavy: raw.heavy, grab: raw.grab, special: raw.special, dodge: raw.dodge, guard: raw.guard } : {};
      const eIn = game.mode === 'fight' ? aiInput(game.ai, w, 1, DT) : {};
      step(w, [pIn, eIn], DT);
      handleEvents(w.events);
      game.acc -= DT; steps++;
      if (w.winner !== null && game.mode === 'fight') { endFight(); break; }
    }
    if (steps === 5) game.acc = 0;

    const p = w.fighters[0];
    if (p.state === 'walk') { // 腳步聲（只有玩家，避免太吵）
      game.stepTimer -= dt * Math.max(p.moveSpeed, 0.4);
      if (game.stepTimer <= 0) { sfx.play('step', { volume: 0.3 }); game.stepTimer = 0.3; }
    }

    w.fighters.forEach((f, i) => {
      animateFighter(game.models[i], f, game.t + i);
      game.halos[i].position.set(f.x, 0.06, f.z);
      game.halos[i].material.opacity = f.state === 'ko' ? 0 : 0.55 + Math.sin(game.t * 4) * 0.2;
      game.halos[i].scale.setScalar(f.state === 'block' ? 1.15 : 1);
    });
    rig.update(p, w.fighters[1], realDt);
    if (game.shake > 0) { rig.shake(game.shake); game.shake = Math.max(0, game.shake - realDt * 1.8); }
    arena.update(game.t, rig.focus);
    updateCooldowns();
    updateFoeArrow();
  }

  fx.update(dt);
  outline.render(scene, camera);
  requestAnimationFrame(frame);
}

// 方便自動化測試讀狀態
window.__game = game;
window.__sfx = sfx;

enterTitle();
requestAnimationFrame(frame);
