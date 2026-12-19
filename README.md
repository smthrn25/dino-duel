# 物種對決 Dino Duel 🦖

手機橫向網頁遊戲：選一隻史前生物，在夜晚的 3D 競技場跟 AI 即時對打。

## 玩法
1. 用 iPhone 打開 GitHub Pages 網址，轉成橫向
2. 開始 → 選恐龍 → 選難度 → 開戰
3. 左手在螢幕左半邊拖曳＝移動；右手 5 顆按鈕：
   - **輕攻擊**：連按打出 3 段連段，第 3 下擊倒
   - **重攻擊**：慢但痛
   - **防禦**：按住擋招（被打前一瞬間才按＝完美格擋，對手踉蹌）；**點一下＝閃避**
   - **抓投**：近身抓，可以破解防禦
   - **必殺**：能量集滿才會亮
4. 暴龍＝重擊霸體；三角龍＝頸盾反擊

電腦上可用鍵盤：WASD 移動、J 輕攻擊、K 重攻擊、L 防禦（點一下閃避）、H 抓投、空白鍵必殺。

## 開發
```bash
npm install
npm run dev     # 開發伺服器
npm test        # 測試
npm run build   # 建置到 dist/
```

## 部署到 GitHub Pages
一次性設定：Settings → Pages → Source 選「**GitHub Actions**」。
之後每次 push 到 `main` 會自動測試、建置、發布。

## 素材授權
見 [CREDITS.md](CREDITS.md)。
