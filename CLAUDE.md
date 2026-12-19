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
src/game/battle.js      純戰鬥邏輯（不碰畫面）：傷害、相剋、出手順序、隊伍、換場、AI、seeded rng
src/scenes/ui.js        共用按鈕、恐龍佔位圖
src/scenes/MenuScene.js     主選單
src/scenes/SelectScene.js   選物種
src/scenes/BattleScene.js   回合制戰鬥畫面
```
原則：**戰鬥邏輯與畫面分離**。`battle.js` 的函式接受可注入的 `rng`，之後做連線時雙方用同一個種子跑同一份邏輯。

## 初始骨架
- 6 隻恐龍：暴龍、三角龍、迅猛龍、甲龍、棘龍、無齒翼龍（翼龍嚴格說不是恐龍，暫時放著）
- 三屬性相剋：猛獸 > 敏捷 > 裝甲 > 猛獸
- 回合制：每隻 3 招，速度高者先動；招式有攻擊、加防、降攻、閃避
- 單人對戰隨機 AI
- 恐龍是幾何圖形佔位，沒有美術素材

## 設計決定（2026-12-19 開發者親自選定）
1. **戰鬥：即時格鬥**，**競技場自由移動**（360° 移動，虛擬搖桿）
2. **物種：史前生物**（恐龍＋翼龍、滄龍、長毛象等），不混現代動物
3. **美術：3D（three.js）**，由 Claude 用程式組出低多邊形模型並做程式動畫
4. **對手：單人打 AI**；**連線先不做**
5. **單隻對決**（一場一隻），不做隊伍制、不做升級／收集

## 待確認（動手前要問開發者）
- 技術架構：全換 three.js 不建置，還是改用 Vite＋npm 建置？（Claude 建議 Vite，等開發者確認）
- 試做暴龍的造型是否 OK，再決定其他物種是否照這個風格做
- 鏡頭形式、第一版要幾隻物種、操作按鈕配置

## 注意
- 下方「目前狀態」是**舊的回合制 3v3 原型**（Phaser），只留著當參考，之後會被即時制取代。
- 開發者要求：**設計決定一律先問，不要擅自決定**。

## 目前狀態（舊原型，僅供參考）
- 3v3 隊伍制：選角依點選順序，①號先上場；換場算一個行動且先於招式；下場時能力變化歸零
- 倒下後玩家選下一隻；AI 優先派剋制屬性的
- `battle.js` 有 `createRng(seed)`（mulberry32）與純函式 `resolveTurn(teams, actions, rng)`，同 seed 同輸入 → 同結果（為連線鋪路）
- AI 模擬：2000 場無卡死、勝率約 50/50、平均約 27 回合（之後可能要調快）

## 本地測試
```bash
npx serve .        # 或 python3 -m http.server 8000
```
ES modules 不能用 file:// 直接開，一定要透過本地伺服器或 GitHub Pages。

## 慣例
- 遊戲內文字用繁體中文。
- 新物種/招式只改 `src/data/species.js`，不要把數值寫死在 scene 裡。
- commit 訊息用中文或英文皆可，簡短描述改動。
