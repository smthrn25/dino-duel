// 觸控輸入：左半邊任意處按下就出現虛擬搖桿，右下三顆按鈕
// 也支援鍵盤（WASD / 方向鍵＋J 輕攻擊、K 重攻擊、L 閃避、空白鍵跳躍），方便在電腦上測試
export class Input {
  constructor(root) {
    this.root = root;
    this.stick = { x: 0, y: 0 };
    this.pressed = { light: false, heavy: false, dodge: false, jump: false };
    this.enabled = false;
    this.keys = new Set();
    this.stickId = null;

    this.base = root.querySelector('#stick');
    this.knob = root.querySelector('#stick .knob');
    this.zone = root.querySelector('#stick-zone');
    this.radius = 55;

    this.zone.addEventListener('pointerdown', (e) => this.onStickDown(e));
    window.addEventListener('pointermove', (e) => this.onStickMove(e));
    window.addEventListener('pointerup', (e) => this.onStickUp(e));
    window.addEventListener('pointercancel', (e) => this.onStickUp(e));

    for (const btn of root.querySelectorAll('[data-action]')) {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!this.enabled) return;
        this.pressed[btn.dataset.action] = true;
        btn.classList.add('down');
      });
      const up = () => btn.classList.remove('down');
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
    }

    const KEY_ACTIONS = { KeyJ: 'light', KeyK: 'heavy', KeyL: 'dodge', Space: 'jump' };
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (KEY_ACTIONS[e.code] && !e.repeat && this.enabled) this.pressed[KEY_ACTIONS[e.code]] = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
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

  // 每一幀讀一次：搖桿（含鍵盤）＋這一幀剛按下的按鈕
  read() {
    let { x, y } = this.stick;
    const k = this.keys;
    const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const ky = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (kx || ky) { const l = Math.hypot(kx, ky); x = kx / l; y = ky / l; }
    const out = { sx: this.enabled ? x : 0, sy: this.enabled ? y : 0, ...this.pressed };
    this.pressed = { light: false, heavy: false, dodge: false, jump: false };
    return out;
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) { this.stick = { x: 0, y: 0 }; this.stickId = null; this.base.classList.remove('active'); }
  }
}
