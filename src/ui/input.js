// 觸控輸入：左半邊任意處按下就出現虛擬搖桿；右下 5 顆按鈕
// 防禦鍵：按住 = 防禦；很快點一下放開 = 閃避
// 鍵盤（電腦測試用）：WASD／方向鍵移動、J 輕攻擊、K 重攻擊、L 防禦（點一下閃避）、H 抓投、空白鍵必殺
import { RULES } from '../data/species.js';

const EDGE = ['light', 'heavy', 'grab', 'special', 'dodge'];

export class Input {
  constructor(root) {
    this.stick = { x: 0, y: 0 };
    this.pressed = Object.fromEntries(EDGE.map((k) => [k, false]));
    this.guardTouch = false;
    this.guardKey = false;
    this.guardSince = 0;
    this.enabled = false;
    this.keys = new Set();
    this.stickId = null;
    this.base = root.querySelector('#stick');
    this.knob = root.querySelector('#stick .knob');
    this.radius = 55;

    root.querySelector('#stick-zone').addEventListener('pointerdown', (e) => this.onStickDown(e));
    window.addEventListener('pointermove', (e) => this.onStickMove(e));
    window.addEventListener('pointerup', (e) => this.onStickUp(e));
    window.addEventListener('pointercancel', (e) => this.onStickUp(e));

    for (const btn of root.querySelectorAll('[data-action]')) {
      const action = btn.dataset.action;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!this.enabled) return;
        btn.classList.add('down');
        if (action === 'guard') this.guardDown('touch');
        else this.pressed[action] = true;
      });
      const up = () => {
        btn.classList.remove('down');
        if (action === 'guard' && this.guardTouch) this.guardUp('touch');
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
    }

    const KEY = { KeyJ: 'light', KeyK: 'heavy', KeyH: 'grab', Space: 'special' };
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (!this.enabled || e.repeat) return;
      if (KEY[e.code]) this.pressed[KEY[e.code]] = true;
      if (e.code === 'KeyL') this.guardDown('key');
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyL' && this.guardKey) this.guardUp('key');
    });
  }

  guardDown(src) {
    if (src === 'touch') this.guardTouch = true; else this.guardKey = true;
    this.guardSince = performance.now();
  }

  guardUp(src) {
    if (src === 'touch') this.guardTouch = false; else this.guardKey = false;
    if (performance.now() - this.guardSince < RULES.dodgeTapMax * 1000) this.pressed.dodge = true; // 點一下 = 閃避
  }

  onStickDown(e) {
    if (this.stickId !== null || !this.enabled) return;
    e.preventDefault();
    this.stickId = e.pointerId;
    this.origin = { x: e.clientX, y: e.clientY };
    this.base.style.left = `${e.clientX}px`;
    this.base.style.top = `${e.clientY}px`;
    this.base.classList.add('active');
    this.setKnob(0, 0);
  }

  onStickMove(e) {
    if (e.pointerId !== this.stickId) return;
    let dx = e.clientX - this.origin.x, dy = e.clientY - this.origin.y;
    const d = Math.hypot(dx, dy);
    if (d > this.radius) { dx *= this.radius / d; dy *= this.radius / d; }
    this.setKnob(dx, dy);
    this.stick = { x: dx / this.radius, y: -dy / this.radius };
  }

  onStickUp(e) {
    if (e.pointerId !== this.stickId) return;
    this.stickId = null;
    this.stick = { x: 0, y: 0 };
    this.base.classList.remove('active');
    this.setKnob(0, 0);
  }

  setKnob(dx, dy) { this.knob.style.transform = `translate(${dx}px, ${dy}px)`; }

  // 每一個邏輯幀讀一次
  read() {
    let { x, y } = this.stick;
    const k = this.keys;
    const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const ky = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (kx || ky) { const l = Math.hypot(kx, ky); x = kx / l; y = ky / l; }
    // 防禦要按住超過「點一下」的時間才算，避免想閃避時先擋了一下
    const holding = this.guardTouch || this.guardKey;
    const guard = holding && performance.now() - this.guardSince >= RULES.dodgeTapMax * 1000 * 0.6;
    const out = { sx: this.enabled ? x : 0, sy: this.enabled ? y : 0, guard: this.enabled && guard, ...this.pressed };
    for (const key of EDGE) this.pressed[key] = false;
    return out;
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) {
      this.stick = { x: 0, y: 0 }; this.stickId = null; this.guardTouch = this.guardKey = false;
      this.base.classList.remove('active');
    }
  }
}
