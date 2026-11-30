import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The game server (npm run server) listens on 5200; in development the app reaches it through
// these proxies, so it always talks to its own origin.
const GAME_SERVER = process.env.GAME_SERVER ?? 'http://127.0.0.1:5200';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': GAME_SERVER,
      '/ws': { target: GAME_SERVER.replace(/^http/, 'ws'), ws: true },
    },
  },
});
