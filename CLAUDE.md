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
1. **戰鬥：即時格鬥**，**競技場自由移動**（360° 移動，左手虛擬搖桿）
2. **物種：史前生物**（恐龍＋翼龍、滄龍、長毛象等），不混現代動物
3. **美術：3D（three.js）**，積木風低多邊形、`flatShading`，由 Claude 用程式組模型＋程式動畫（試做暴龍已獲同意，其他物種照此風格）
4. **對手：單人打 AI**；**連線先不做**
5. **單隻對決**（一場一隻），不做隊伍制、不做升級／收集
6. **技術：Vite＋npm 建置**，GitHub Actions 部署到 Pages（取代原本的 Phaser＋無 build 方案）
7. **鏡頭：斜上方、同時拍到雙方**（鏡頭垂直於兩者連線，跟著中點移動、依距離拉遠拉近，玩家在畫面左側）
8. **搖桿方向以畫面為準**（往上推＝往畫面裡走）
9. **第一版：暴龍＋三角龍**；按鈕：**輕攻擊、重攻擊、閃避**
10. **音效：免費授權音檔**（CC0 等，需逐一記錄授權）；**靜音開關開著也要有聲音**（`navigator.audioSession.type = 'playback'`，另做遊戲內靜音鍵；需 iPhone 實機確認）

## 待確認
- 音效檔取得方式（雲端環境擋掉 kenney.nl / opengameart.org / freesound.org）
- 第一版計畫是否可以開始實作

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
