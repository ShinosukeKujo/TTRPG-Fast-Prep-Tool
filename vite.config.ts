import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { apiPlugin } from './server/apiPlugin.ts';

export default defineConfig({
  plugins: [react(), apiPlugin()],
  server: {
    // Thay đổi trong data/ được báo qua sự kiện riêng, không cần tải lại cả trang.
    watch: { ignored: ['**/data/saves/**'] },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
