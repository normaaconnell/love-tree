import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'path';
import { treeLayers } from './build/treeLayers';
import uni from '@dcloudio/vite-plugin-uni';

// 本机开发代理跟随后端 .env 中的端口，仍可通过 VITE_API_PROXY 单独覆盖。
const apiPort = loadEnv('development', '../love-tree-server', 'PORT').PORT || '3001';

export default defineConfig({
  plugins: [uni()],
  define: { __TREE_LAYERS__: JSON.stringify(treeLayers()) },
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
        target: process.env.VITE_API_PROXY || 'http://127.0.0.1:' + apiPort,
        changeOrigin: true
      }
    }
  }
});
