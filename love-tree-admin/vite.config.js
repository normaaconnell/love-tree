import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

// base 使用相对路径：构建产物可挂在任意子路径（后端默认托管在 /admin-ui）
// 本机开发代理跟随后端 .env 中的端口，仍可通过 VITE_API_PROXY 单独覆盖。
const apiPort = loadEnv('development', '../love-tree-server', 'PORT').PORT || '3001';

export default defineConfig({
  base: './',
  plugins: [vue()],
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY || 'http://127.0.0.1:' + apiPort,
        changeOrigin: true
      }
    }
  }
});
