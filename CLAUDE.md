# 物種對決 Dino Duel — Claude Code 專案說明

## 溝通
- 用繁體中文回覆，直接、有結構、可執行。
- 開發者主要用 iPhone 操作 Claude Code，很少帶筆電：回覆要短，改動後說明「改了什麼、怎麼在手機上測」。
- 不確定的設計問題先問，不要自己腦補大改。

## 專案是什麼
手機橫向網頁遊戲：選一隻恐龍（之後可能擴充到其他物種）跟對手對戰。目標是能跟同學在 iPhone 上直接開網頁玩，不需要安裝。

## 技術決定（已定）
- **Phaser 3.90.0**，從 jsDelivr CDN 載入（`index.html`），**沒有 build step**、沒有 npm 依賴。
  - 理由：GitHub Pages 直接部署原始碼即可；手機上改檔也不用跑建置。
  - 若之後真的需要 bundler（例如 TypeScript、大量資源），先跟開發者確認再改。
- 原生 ES modules（`<script type="module">`）。
- 邏輯解析度 1280×720，`Phaser.Scale.FIT`，只支援橫向（直向會顯示轉向提示）。
- 部署：GitHub Pages，從 `main` 分支根目錄發布（`.nojekyll` 已加）。
- 目標裝置：iPhone 15 Pro（Safari）。按鈕至少 64px 高，觸控優先。

## 程式結構
```
index.html              入口、載入 Phaser CDN
src/main.js             Phaser 設定、註冊 scenes
src/data/species.js     物種與招式資料（平衡數值都在這）
src/game/battle.js      純戰鬥邏輯（不碰畫面）：傷害、相剋、出手順序、AI
src/scenes/ui.js        共用按鈕、恐龍佔位圖
src/scenes/MenuScene.js     主選單
src/scenes/SelectScene.js   選物種
src/scenes/BattleScene.js   回合制戰鬥畫面
```
原則：**戰鬥邏輯與畫面分離**。`battle.js` 的函式接受可注入的 `rng`，之後做連線時雙方用同一個種子跑同一份邏輯。

## 目前狀態（骨架，可玩）
- 6 隻恐龍：暴龍、三角龍、迅猛龍、甲龍、棘龍、無齒翼龍（翼龍嚴格說不是恐龍，暫時放著）
- 三屬性相剋：猛獸 > 敏捷 > 裝甲 > 猛獸
- 回合制：每隻 3 招，速度高者先動；招式有攻擊、加防、降攻、閃避
- 單人對戰隨機 AI
- 恐龍是幾何圖形佔位，沒有美術素材

## 尚未決定（動手前先問開發者）
1. 戰鬥形式：維持回合制（寶可夢式），還是改即時制（格鬥/自走棋）？
2. 「物種」範圍：只有恐龍，還是加入現代動物、跨時代對決？
3. 美術：像素風 sprite、向量風、或 3D（three.js）？
4. 連線對戰：沿用網球對決的方案（P2P 優先，自架 WebSocket 備援）？
5. 是否要隊伍制（選 3 隻輪流上場）、升級/收集系統？

## 本地測試
```bash
npx serve .        # 或 python3 -m http.server 8000
```
ES modules 不能用 file:// 直接開，一定要透過本地伺服器或 GitHub Pages。

## 慣例
- 遊戲內文字用繁體中文。
- 新物種/招式只改 `src/data/species.js`，不要把數值寫死在 scene 裡。
- commit 訊息用中文或英文皆可，簡短描述改動。
