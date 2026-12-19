import { defineConfig } from 'vite';

// base: './' 讓網站放在 GitHub Pages 的子路徑（/dino-duel/）也能正常載入
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
