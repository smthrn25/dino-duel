# 物種對決 Dino Duel — Claude Code 專案說明

## 溝通
- 用繁體中文回覆，直接、有結構、可執行。
- 開發者主要用 iPhone 操作 Claude Code，很少帶筆電：回覆要短，改動後說明「改了什麼、怎麼在手機上測」。
- **設計決定一律先問開發者，不要擅自決定**（開發者明確要求）。實作細節若必須先選一個，要在回報裡列出來讓開發者確認。

## 專案是什麼
手機橫向網頁遊戲：選一隻史前生物，在 3D 競技場即時對打 AI。目標是能跟同學在 iPhone 上直接開網頁玩，不需要安裝。

## 設計決定（2026-12-19 開發者親自選定）
1. **戰鬥：即時格鬥**，**競技場自由移動**（360°，左手虛擬搖桿）
2. **物種：史前生物**（恐龍＋翼龍、滄龍、長毛象等），不混現代動物
3. **美術：3D（three.js）**，積木風低多邊形、`flatShading`，由 Claude 用程式組模型＋程式動畫
4. **對手：單人打 AI**；**連線先不做**
5. **單隻對決**，不做隊伍制、不做升級／收集
6. **技術：Vite＋npm 建置**，GitHub Actions 部署到 Pages
7. **鏡頭：斜上方、同時拍到雙方**（垂直於兩者連線、跟著中點、依距離拉遠，玩家在左）
8. **搖桿以畫面為準**（往上推＝往畫面裡走）
9. **第一版：暴龍＋三角龍**；按鈕：**輕攻擊、重攻擊、閃避**
10. **音效：免費授權音檔**（目前用 Kenney CC0，見 `CREDITS.md`）；**靜音開關開著也要有聲音**（`navigator.audioSession.type = 'playback'`＋遊戲內靜音鍵）

## Claude 實作時先選的細節（開發者尚未確認，可推翻）
- 對手固定是「另一隻」物種（暴龍 vs 三角龍），不會鏡像
- AI 難度固定「普通」；`src/game/ai.js` 已有 easy / normal / hard，但沒做選單
- 出招時若對手在 9 公尺內會自動轉向對手（手機上不用精準瞄準）
- 招式內容：暴龍＝咬擊／甩尾（原地轉一圈、360° 判定）；三角龍＝角刺／衝撞（長距離突進）
- 平衡數值（AI 互打 400 場：簡單／普通難度勝率約 47～51%；困難難度暴龍約 76%，平均一場約 1 分鐘）
- 吼叫聲是把攻擊音效壓低音調的暫代品（素材裡沒有恐龍叫聲）
- 只有玩家播放腳步聲；開打前有 3-2-1 倒數

## 技術
- three.js 0.187.0（npm，版本鎖死在 package.json）、Vite 8
- `vite.config.js` 的 `base: './'`，所以放在 Pages 子路徑也能跑
- 部署：push 到 `main` → `.github/workflows/deploy.yml` 跑測試＋建置 → 發布 `dist/`
  - **一次性設定**：GitHub repo → Settings → Pages → Source 選「GitHub Actions」
- 目標裝置：iPhone 15 Pro（Safari）。按鈕至少 64px 高（遊戲內圓形按鈕 68～92px），觸控優先，只支援橫向

## 程式結構
```
index.html                 入口與 DOM 介面（選單、HUD、按鈕）
src/style.css              手機版面
src/main.js                主迴圈、畫面切換、事件 → 特效／音效
src/data/species.js        物種與招式數值（平衡都改這裡）
src/data/sfx.js            音效名稱 → 檔案、音調、音量
src/game/combat.js         即時戰鬥純邏輯（XZ 平面、固定 60Hz）：移動、出招時間軸、命中、擊退、閃避無敵、場地邊界
src/game/ai.js             AI 狀態機（接近／繞圈／攻擊／後撤），輸出格式跟玩家輸入一樣
src/game/rng.js            可重現亂數（mulberry32）
src/models/kit.js          積木模型共用工具（漸縮方塊、材質、貼地、動作曲線）
src/models/trex.js         暴龍模型＋動畫
src/models/triceratops.js  三角龍模型＋動畫
src/models/index.js        物種 → 模型註冊表
src/render/arena.js        競技場、燈光
src/render/cameraRig.js    鏡頭①＋搖桿轉世界方向
src/render/effects.js      命中碎塊、閃白
src/ui/input.js            虛擬搖桿（左半邊任意處）＋按鈕＋鍵盤（WASD/JKL）
src/audio/sfx.js           Web Audio 播放、iOS 解鎖、靜音
public/sfx/                音檔（m4a）
tests/combat.test.js       戰鬥邏輯測試（含 AI 互打的勝率／時間檢查）
```
原則：**戰鬥邏輯與畫面分離**。`combat.js` 不 import three.js；畫面層只讀 `world` 來畫。所有亂數走可注入的 `rng`，之後做連線時雙方用同一個種子跑同一份邏輯。

## 新增物種的步驟
1. `src/models/<物種>.js`：`build<物種>(colors)` 與 `animate<物種>(model, state, t, k, speed)`，state 要支援 idle / walk / light / heavy / dodge / hit / ko
2. 在 `src/models/index.js` 註冊
3. 在 `src/data/species.js` 加數值；動畫的蓄力／出招比例要對上 windup / active / recovery
4. `npm test` 確認平衡（目前測試只比暴龍 vs 三角龍）

## 指令
```bash
npm install
npm run dev       # 開發伺服器（--host，同網路的手機可連）
npm test          # 戰鬥邏輯測試
npm run build     # 輸出到 dist/
```

## 歷史
- 舊的 Phaser 回合制原型（6 隻、3v3、換場）已移除，程式碼在 git 紀錄 `a843066` 可查。

## 慣例
- 遊戲內文字用繁體中文。
- 數值只改 `src/data/`，不要寫死在畫面程式裡。
- 新素材一定要記錄在 `CREDITS.md`（來源、授權、原始檔名）。
- commit 訊息用中文或英文皆可，簡短描述改動。
