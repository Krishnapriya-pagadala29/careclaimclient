import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'CARECLAIM_');
  const proxy = {
    '/actuator/health': env.CARECLAIM_API_TARGET || 'http://localhost:8080',
    '/api': env.CARECLAIM_API_TARGET || 'http://localhost:8080',
  };
  return {
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/@mui/') || id.includes('/node_modules/@emotion/')) return 'ui';
            if (id.includes('/node_modules/recharts/')) return 'charts';
            return undefined;
          },
        },
      },
    },
  };
});
