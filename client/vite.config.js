import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The API base URL is relative ('/api'), which production serves from the
  // same origin as the app. In dev the two are split across :5173 and :5000,
  // so proxy the same paths through and the code stays identical in both.
  // /uploads is here too — the handoff page previews the RFP PDF from it.
  server: {
    proxy: {
      '/api': 'http://localhost:5000',
      '/uploads': 'http://localhost:5000',
    },
  },
})
