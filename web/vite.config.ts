import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// For local dev against a deployed backend: VITE_BACKEND=https://dxxxx.cloudfront.net npm run dev
const backend = process.env.VITE_BACKEND;
export default defineConfig({
  plugins: [react()],
  server: backend ? { proxy: { '/api': { target: backend, changeOrigin: true }, '/photos': { target: backend, changeOrigin: true } } } : {},
});
