// 音效：Web Audio 播放 public/sfx 裡的音檔
// iPhone 注意事項：
// 1. 一定要在使用者點擊時才能啟動 → 在「開始」按鈕呼叫 unlock()
// 2. 聲音模式設 navigator.audioSession.type = 'ambient'（Safari 16.4+）：可以跟手機正在放的音樂一起播，不會把 Spotify 等打斷
//    代價：靜音開關打開時遊戲音效會沒聲音（開發者選定 2026-12-20：音樂優先，取代原本的 'playback'）
//    部分 iOS 版本有回報失效，要實機確認
import { SFX } from '../data/sfx.js';

const MUTE_KEY = 'dino-duel-muted';

class Sfx {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.muted = localStorage.getItem(MUTE_KEY) === '1';
    this.master = null;
  }

  async unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* 不支援就算了 */ }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    // iOS 舊版需要先播一段無聲音訊才會真的解鎖
    const silent = this.ctx.createBuffer(1, 1, 22050);
    const src = this.ctx.createBufferSource();
    src.buffer = silent; src.connect(this.master); src.start(0);
    await this.loadAll();
  }

  async loadAll() {
    const base = import.meta.env.BASE_URL;
    await Promise.all(Object.entries(SFX).map(async ([name, def]) => {
      const files = Array.isArray(def.file) ? def.file : [def.file];
      this.buffers[name] = (await Promise.all(files.map(async (f) => {
        try {
          const res = await fetch(`${base}sfx/${f}`);
          if (!res.ok) return null;
          return await this.ctx.decodeAudioData(await res.arrayBuffer());
        } catch { return null; }
      }))).filter(Boolean);
    }));
  }

  play(name, { volume = 1, rate = 1 } = {}) {
    const list = this.buffers[name];
    if (!this.ctx || !list?.length || this.muted) return;
    const def = SFX[name];
    const src = this.ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)]; // 同一種音效有多個版本時隨機挑，比較不單調
    src.playbackRate.value = (def.rate ?? 1) * rate * (0.95 + Math.random() * 0.1);
    const g = this.ctx.createGain();
    g.gain.value = (def.volume ?? 1) * volume;
    src.connect(g).connect(this.master);
    src.start();
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  }
}

export const sfx = new Sfx();
