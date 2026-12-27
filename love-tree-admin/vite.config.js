import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// base 使用相对路径：构建产物可挂在任意子路径（后端默认托管在 /admin-ui）
export default defineConfig({
  base: './',
  plugins: [vue()],
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY || 'http://127.0.0.1:3001',
        changeOrigin: true
      }
    }
  }
});
