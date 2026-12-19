# 物種對決 Dino Duel 🦖

手機橫向網頁遊戲：選一隻史前生物，在夜晚的 3D 競技場跟 AI 即時對打。

## 玩法
1. 用 iPhone 打開 GitHub Pages 網址，轉成橫向
2. 開始 → 選恐龍 → 開戰
3. 選難度（簡單／普通／困難）
4. 左手在螢幕左半邊拖曳＝移動；右手：輕攻擊、重攻擊、閃避（短暫無敵）、跳躍（躲貼地招式）
5. 沒有自動瞄準：出招時推搖桿決定方向

電腦上可用鍵盤：WASD 移動、J 輕攻擊、K 重攻擊、L 閃避、空白鍵跳躍。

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
