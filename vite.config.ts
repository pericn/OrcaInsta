import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'markdown-vendor': ['react-markdown', 'remark-gfm', 'remark-breaks'],
        },
      },
    },
  },
  // 允许反向代理域名访问（WorkBuddy 静态托管 / 局域网真机调试）
  // 使用轮询监听避免 ~/Documents 开启 iCloud 同步时 FSEvents 误触发频繁重启/白屏
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    watch: {
      usePolling: true,
      interval: 1000,
      ignored: ['**/node_modules/**', '**/dist/**'],
    },
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
