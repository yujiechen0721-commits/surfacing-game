import { defineConfig } from 'vite';
// base 用相對路徑、輸出到 docs/，GitHub Pages 直接指向 main 分支的 /docs 就能玩
export default defineConfig({ base: './', build: { outDir: 'docs', chunkSizeWarningLimit: 2000 } });
