import { defineConfig } from 'vite';
import { resolve } from 'path';
import uni from '@dcloudio/vite-plugin-uni';

export default defineConfig({
  plugins: [uni()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  build: {
    // 插画 / 图标均为小尺寸 SVG，内联为 data URI，避免 H5 子路径部署与小程序本地路径差异
    assetsInlineLimit: 20000
  },
  server: {
    port: 5173,
    proxy: {
      // H5 开发环境把 /api 代理到本地后端（love-tree-server）
      '/api': {
        target: process.env.VITE_API_PROXY || 'http://127.0.0.1:3001',
        changeOrigin: true
      }
    }
  }
});
