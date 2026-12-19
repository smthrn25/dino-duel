// 共用 UI：大顆、好按的按鈕（手機觸控用）
export function makeButton(scene, x, y, label, onClick, opts = {}) {
  const w = opts.width ?? 420;
  const h = opts.height ?? 84;
  const disabled = !!opts.disabled;
  const bg = scene.add.rectangle(0, 0, w, h, disabled ? 0x3a4a3a : 0x4f7a3a).setStrokeStyle(4, 0xe8f0d8, disabled ? 0.3 : 1);
  const txt = scene.add.text(0, 0, label, {
    fontFamily: 'system-ui, sans-serif', fontSize: opts.fontSize ?? '34px', color: disabled ? '#7f8f7f' : '#ffffff',
  }).setOrigin(0.5);
  const c = scene.add.container(x, y, [bg, txt]).setSize(w, h);

  if (!disabled && onClick) {
    c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => c.setScale(0.95));
    c.on('pointerout', () => c.setScale(1));
    c.on('pointerup', () => { c.setScale(1); onClick(); });
  }
  c.setEnabled = (on) => {
    if (on) c.setInteractive(); else c.disableInteractive();
    c.setAlpha(on ? 1 : 0.4);
  };
  return c;
}

// 恐龍佔位圖：之後換成真的 sprite 時只要改這裡
export function drawDinoPlaceholder(scene, x, y, species, size = 160, flip = false) {
  const g = scene.add.container(x, y);
  const body = scene.add.ellipse(0, 0, size, size * 0.7, species.color).setStrokeStyle(4, 0x000000, 0.4);
  const head = scene.add.circle((flip ? -1 : 1) * size * 0.45, -size * 0.25, size * 0.22, species.color).setStrokeStyle(4, 0x000000, 0.4);
  const eye = scene.add.circle((flip ? -1 : 1) * size * 0.52, -size * 0.3, size * 0.04, 0xffffff);
  const label = scene.add.text(0, size * 0.55, species.name, {
    fontFamily: 'system-ui, sans-serif', fontSize: '30px', color: '#ffffff',
  }).setOrigin(0.5);
  g.add([body, head, eye, label]);
  return g;
}
