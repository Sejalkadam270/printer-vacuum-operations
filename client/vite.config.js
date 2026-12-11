import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Lets phones on the same network open the site (camera needs HTTPS there; see README).
    host: true,
    proxy: { '/api': 'http://localhost:4000' },
  },
});
