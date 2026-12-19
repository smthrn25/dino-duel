# 物種對決 Dino Duel — Claude Code 專案說明

## 溝通
- 用繁體中文回覆，直接、有結構、可執行。
- 開發者主要用 iPhone 操作 Claude Code，很少帶筆電：回覆要短，改動後說明「改了什麼、怎麼在手機上測」。
- **設計決定一律先問開發者，不要擅自決定**（開發者明確要求）。實作細節若必須先選一個，要在回報裡列出來讓開發者確認。

## 專案是什麼
手機橫向網頁遊戲：選一隻史前生物，在 3D 競技場即時對打 AI。目標是能跟同學在 iPhone 上直接開網頁玩，不需要安裝。

## 設計決定（開發者親自選定）
1. **戰鬥：即時格鬥**，**競技場自由移動**（360°，左手虛擬搖桿）
2. **物種：史前生物**（恐龍＋翼龍、滄龍、長毛象等），不混現代動物
3. **美術：3D（three.js）**，積木風低多邊形，由 Claude 用程式組模型＋程式動畫
4. **美術方向：C 夜戰競技場**（夜空、火把、石牆；介面深色玻璃＋金色／桃紅發光；卡通描邊）
5. **體型照真實比例**（暴龍約比三角龍長 35%、高 30% → `scale: 1.3`）。之後加小型物種也照真實比例，但可能用「一次操控一群（例如 3 隻）」平衡——細節到時再問
6. **對手：單人打 AI**，**隨機挑對手（可能同種，同種換色）**；**難度選單 簡單／普通／困難，預設普通**；連線先不做
7. **單隻對決**，不做隊伍制、不做升級／收集
8. **技術：Vite＋npm 建置**，GitHub Actions 部署到 Pages
9. **鏡頭：高角度跟隨自己、方向固定不轉**；對手在畫面外時邊緣顯示箭頭
10. **搖桿以畫面為準**（往上推＝往畫面裡走）；**沒有自動瞄準**（出招方向＝按下時的搖桿方向）
11. **按鈕：輕攻擊、重攻擊、閃避、跳躍**；**攻擊時也能移動（減速）**；跳在空中可躲貼地招式
12. **大場地＋障礙物**（岩石、倒木；只擋移動，不擋攻擊）
13. **音效：免費授權音檔**（目前用 Kenney CC0，見 `CREDITS.md`）；**靜音開關開著也要有聲音**

## Claude 實作時先選的細節（開發者尚未確認，可推翻）
- 招式：暴龍＝咬擊／甩尾（360°、貼地）；三角龍＝角刺／衝撞（長突進、貼地）
- 平衡（AI 互打）：簡單 55%、普通 46%（暴龍勝率）；困難難度暴龍約 74%；平均一場約 45 秒
- 場地半徑 26 公尺、11 個障礙物；鏡頭高 24、後退 18
- 「再來一場」沿用同一個對手；開打前 3-2-1 倒數；只有玩家有腳步聲
- 吼叫聲是攻擊音效壓低音調的暫代品（素材裡沒有恐龍叫聲）
- 效能：每幀約 305 次繪製（已合併靜態物件與模型零件）；若 iPhone 掉幀，下一步是改骨架動畫或拿掉描邊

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
src/game/combat.js         即時戰鬥純邏輯（XZ 平面＋跳躍高度、固定 60Hz）：移動、出招時間軸、命中、擊退、閃避無敵、跳躍、障礙物、場地邊界
src/game/ai.js             AI 狀態機（接近／繞圈／攻擊／後撤＋閃避／跳躍／抓破綻／繞障礙），三種難度
src/game/rng.js            可重現亂數（mulberry32）
src/models/kit.js          積木模型共用工具（漸縮方塊、材質、貼地、動作曲線）
src/models/trex.js         暴龍模型＋動畫
src/models/triceratops.js  三角龍模型＋動畫
src/models/index.js        物種 → 模型註冊表
src/render/arena.js        夜戰競技場：夜空、石牆、火把、障礙物（照 OBSTACLES 生成）
src/render/cameraRig.js    固定方向跟隨鏡頭＋搖桿轉世界方向＋畫面外箭頭
src/render/effects.js      命中火花、衝擊波、煙塵、閃白、腳下光圈
src/render/merge.js        合併網格減少繪製次數
src/ui/input.js            虛擬搖桿（左半邊任意處）＋4 顆按鈕＋鍵盤（WASD、J/K/L、空白鍵跳）
src/audio/sfx.js           Web Audio 播放、iOS 解鎖、靜音
public/sfx/                音檔（m4a）
tests/combat.test.js       戰鬥邏輯測試（含 AI 互打的勝率／時間檢查）
```
原則：**戰鬥邏輯與畫面分離**。`combat.js` 不 import three.js；畫面層只讀 `world` 來畫。所有亂數走可注入的 `rng`，之後做連線時雙方用同一個種子跑同一份邏輯。

## 新增物種的步驟
1. `src/models/<物種>.js`：`build<物種>(colors)` 與 `animate<物種>(model, state, t, k, speed)`，state 要支援 idle / walk / light / heavy / dodge / jump / hit / ko
2. 在 `src/models/index.js` 註冊
3. 在 `src/data/species.js` 加數值（含 `scale` 真實體型、`jump`）；動畫的蓄力／出招比例要對上 windup / active / recovery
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
