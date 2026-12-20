# 物種對決 Dino Duel 🦖

手機橫向網頁遊戲：選一隻史前生物，在夜晚的 3D 競技場跟 AI 即時對打。

## 玩法（割草進化）
1. 用 iPhone 打開 GitHub Pages 網址，轉成橫向（建議「加到主畫面」，存檔比較不會被 Safari 清掉）
2. 巢穴 → 出發。**只用搖桿移動**（螢幕任何地方按住拖曳），攻擊全自動
3. 打死小怪會掉綠色基因，撿滿就升級、選一張卡（只限這局）
4. 每隔一段時間出現大王（地上紅色區域＝大招預告，快躲開）；**打倒大王可以永久吸收牠的一個特徵**，生物會長出新部位
5. 死了結算，永久特徵保留，下次出發更強

電腦上可用鍵盤 WASD 移動。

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
