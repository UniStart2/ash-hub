import process from 'node:process';
import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

// base 由 VITE_BASE 注入：GitHub Pages 子路径部署时 workflow 会设 /repo-name/，本地与 Cloudflare 默认 /
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [vue(), tailwindcss()],
  // prototype/ 是参考文档不是构建输入：默认扫描会把其中的 HTML 当入口解析其依赖
  optimizeDeps: {
    entries: ['index.html'],
    // 转码模块是懒加载的：不预构建会在首次 import 时触发重优化 + 页面刷新，
    // 把正在进行的导出打断
    include: ['@ffmpeg/ffmpeg'],
  },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts'],
  },
});
