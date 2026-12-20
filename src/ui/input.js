// 觸控輸入：只有虛擬搖桿。螢幕任何地方按下就出現（單手就能玩）
// 鍵盤（電腦測試用）：WASD／方向鍵
export class Input {
  constructor(root) {
    this.stick = { x: 0, y: 0 };
    this.enabled = false;
    this.keys = new Set();
    this.stickId = null;
    this.base = root.querySelector('#stick');
    this.knob = root.querySelector('#stick .knob');
    this.radius = 55;
    root.querySelector('#stick-zone').addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e));
    window.addEventListener('keydown', (e) => this.keys.add(e.code));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  onDown(e) {
    if (this.stickId !== null || !this.enabled) return;
    e.preventDefault();
    this.stickId = e.pointerId;
    this.origin = { x: e.clientX, y: e.clientY };
    this.base.style.left = `${e.clientX}px`;
    this.base.style.top = `${e.clientY}px`;
    this.base.classList.add('active');
    this.setKnob(0, 0);
  }

  onMove(e) {
    if (e.pointerId !== this.stickId) return;
    let dx = e.clientX - this.origin.x, dy = e.clientY - this.origin.y;
    const d = Math.hypot(dx, dy);
    if (d > this.radius) { // 手指拖太遠時，搖桿底座跟著走（不用把手指移回來）
      const k = (d - this.radius) / d;
      this.origin.x += dx * k; this.origin.y += dy * k;
      this.base.style.left = `${this.origin.x}px`;
      this.base.style.top = `${this.origin.y}px`;
      dx *= this.radius / d; dy *= this.radius / d;
    }
    this.setKnob(dx, dy);
    this.stick = { x: dx / this.radius, y: -dy / this.radius };
  }

  onUp(e) {
    if (e.pointerId !== this.stickId) return;
    this.stickId = null;
    this.stick = { x: 0, y: 0 };
    this.base.classList.remove('active');
    this.setKnob(0, 0);
  }

  setKnob(dx, dy) { this.knob.style.transform = `translate(${dx}px, ${dy}px)`; }

  read() {
    let { x, y } = this.stick;
    const k = this.keys;
    const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const ky = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (kx || ky) { const l = Math.hypot(kx, ky); x = kx / l; y = ky / l; }
    return this.enabled ? { sx: x, sy: y } : { sx: 0, sy: 0 };
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) { this.stick = { x: 0, y: 0 }; this.stickId = null; this.base.classList.remove('active'); }
  }
}
