# 物種對決 Dino Duel — Claude Code 專案說明

## 溝通
- 用繁體中文回覆，直接、有結構、可執行。
- 開發者主要用 iPhone 操作 Claude Code，很少帶筆電：回覆要短，改動後說明「改了什麼、怎麼在手機上測」。
- **設計決定一律先問開發者，不要擅自決定**（開發者明確要求）。實作細節若必須先選一個，要在回報裡列出來讓開發者確認。

## 專案是什麼
手機橫向網頁遊戲：**割草進化**——只用搖桿移動、自動攻擊，清掉湧上來的史前小怪、撿基因升級；打倒大王可以**永久吸收**牠的特徵，生物一路長出新部位、越來越強。目標是能跟同學在 iPhone 上直接開網頁玩，不需要安裝。

## 設計決定（開發者親自選定，仍有效的）
1. **玩法：割草清怪（倖存者類）**（2026-12-20，取代一對一格鬥；理由：一對一太久、操作太複雜、對手一直擋、打中不爽）
2. **只有搖桿**，攻擊全自動
3. **永久進化**：打倒大王 → 從牠的特徵選 1 個永久吸收（無限疊加，重複吸收＝升級）；**撿基因升級只限這一局**
4. **一局無盡到死為止**；每隔一段時間出一隻大王
5. **先只做上岸階段**；細胞／水生之後再決定
6. **物種：史前生物**，每隻都有自己的特色；**體型照真實比例**（暴龍 `scale: 1.3`）
7. **美術：3D（three.js）積木風低多邊形**，由 Claude 用程式組模型＋程式動畫；**美術方向 C 夜戰競技場**（夜空、火把、石牆；介面深色玻璃＋金／桃紅；卡通描邊）
8. **技術：Vite＋npm 建置**，GitHub Actions 部署到 Pages
9. **鏡頭：跟隨自己、方向固定不轉**；搖桿以畫面為準
10. **生物只存在手機上**（localStorage）。Safari 7 天沒開網站可能清掉資料，加到主畫面較安全（需實機確認）
11. **音效**：Kenney CC0（見 `CREDITS.md`）；靜音開關開著也要有聲音

## 待辦（開發者說之後再做）
- **連線 PvP**：保留升級後的生物對戰；**PvP 時拉平數值**
- 細胞、水生階段（玩法未定）；5 階段完整版（細胞 → 多細胞 → 水生 → 登陸 → 巨獸）

## Claude 實作時先選的細節（開發者尚未確認，可推翻）
- 永久特徵的割草版效果（`src/data/survivor.js` 的 `WEAPONS`／`PASSIVES`）：暴龍顎＝扇形巨顎咬、粗尾＝360° 甩尾、咆哮喉＝震暈、三角角＝往前衝撞、衝鋒本能＝狂奔（衝撞無敵＋傷害）、強壯後腿＝移速＋吸取、頸盾＝減傷、厚皮＝血量
- 衝撞沿著移動方向、前方有怪才衝（不會自己衝進背後怪群）
- 小怪 3 種：迅獵蜥（快弱）、甲殼獸（硬慢）、小角龍（會衝刺）
- 大王：第一隻 1:15 出現，之後每 2:00 一隻；三角龍 → 暴龍 → 混種；大招有地上紅色預告（衝鋒／咆哮減速／撲咬）；大王在場時小怪變少
- 升級卡片：強化已有攻擊、這局暫時獲得新攻擊、回復／強韌／迅捷／嗅覺／兇猛
- 平衡（模擬機器人，比真人笨）：沒特徵中位數存活約 130 秒、約 30% 打倒第一隻王；8 特徵 Lv2 中位數約 600 秒、平均打倒 3.4 隻王
- 拿掉了：一對一格鬥、5 顆按鈕、檢查點規則、難度選單（舊程式在 git 紀錄可查）
- 效能：小怪用 InstancedMesh；有怪群＋大王時每幀約 330 次繪製

## 技術
- three.js 0.187.0（npm，版本鎖死）、Vite 8；`vite.config.js` 的 `base: './'`
- 部署：push 到 `main` → `.github/workflows/deploy.yml` 跑測試＋建置 → 發布 `dist/`（Pages 來源要選「GitHub Actions」，已設定）
- 目標裝置：iPhone 15 Pro（Safari），觸控優先，只支援橫向

## 程式結構
```
index.html                 入口與 DOM 介面（HUD、選卡、巢穴、結算）
src/style.css              手機版面
src/main.js                主迴圈、畫面切換、事件 → 特效／音效、存檔
src/data/survivor.js       割草數值：地圖、玩家、武器、被動、小怪、波次、大王、升級卡（平衡都改這裡）
src/data/traits.js         永久特徵名稱／部位／說明、固定大王帶的特徵
src/data/species.js        固定物種（暴龍、三角龍）的模型資料
src/data/sfx.js            音效對照表
src/game/survivor.js       割草純邏輯（固定 60Hz、可注入 rng）：移動、自動武器、小怪、基因、升級、大王、死亡
src/game/evolution.js      存檔：永久特徵、紀錄、舊存檔轉換；生物模型資料
src/game/rng.js            可重現亂數
src/models/*.js            暴龍、三角龍、可組裝生物（依特徵長部位）；index.js 註冊
src/render/arena.js        夜戰地圖（半徑、岩石由資料決定）
src/render/swarm.js        小怪群與基因（InstancedMesh）
src/render/cameraRig.js    跟隨鏡頭＋畫面外箭頭
src/render/effects.js      火花、衝擊波、扇形、大王預告、閃白、光圈
src/render/merge.js        合併網格減少繪製次數
src/ui/input.js            虛擬搖桿（螢幕任何地方）＋鍵盤 WASD
src/audio/sfx.js           Web Audio、iOS 解鎖、靜音
tests/survivor.test.js     割草邏輯測試
tests/evolution.test.js    存檔與永久吸收測試
```
原則：**邏輯與畫面分離**。`survivor.js` 不 import three.js；畫面層只讀 `run` 來畫。

## 新增特徵的步驟
1. `src/data/traits.js` 的 `TRAITS` 加名稱／部位／說明
2. `src/data/survivor.js`：在 `WEAPONS`（加 `trait`）或 `PASSIVES` 加效果；被動要在 `survivor.js` 的 `recompute` 套用
3. `src/models/creature.js` 依 `lv('特徵 id')` 長出部位
4. 讓大王帶它：加到 `SPECIES_TRAITS`，或讓混種隨機抽到
5. `npm test`

## 指令
```bash
npm install
npm run dev       # 開發伺服器
npm test          # 邏輯測試
npm run build     # 輸出到 dist/
```

## 歷史
- 回合制 Phaser 原型（`a843066`）→ 一對一即時格鬥 v1～v3 → 一對一進化（PR #4）→ 割草進化（目前）。舊程式都在 git 紀錄。

## 慣例
- 遊戲內文字用繁體中文。
- 數值只改 `src/data/`，不要寫死在畫面程式裡。
- 新素材一定要記錄在 `CREDITS.md`。
- commit 訊息用中文或英文皆可，簡短描述改動。
