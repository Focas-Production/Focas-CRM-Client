import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Without this address the deployed site would call itself instead of the API server
if (process.env.VERCEL && !process.env.VITE_API_URL) throw new Error('Set VITE_API_URL in the Vercel project settings (https://crm-api.focasedu.com)');

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:5070' } },
});
