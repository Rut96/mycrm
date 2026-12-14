import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // SHEET_ID без префикса VITE_ — в сборку не попадает, нужен только dev-прокси
  const { SHEET_ID = '' } = loadEnv(mode, process.cwd(), '');
  return {
    base: './',
    plugins: [react()],
    server: {
      host: true,
      proxy: {
        // Режим «только чтение» в dev, пока не подключён Apps Script
        '/sheet-csv': {
          target: 'https://docs.google.com',
          changeOrigin: true,
          rewrite: () => `/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=0&headers=1`,
        },
      },
    },
  };
});
