import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, headers: {
    'Content-Security-Policy': "default-src 'self'; connect-src 'self' http://127.0.0.1:4000 http://localhost:4000 ws://127.0.0.1:* ws://localhost:*; img-src 'self' data: blob:; media-src 'self' blob: http://127.0.0.1:4000 http://localhost:4000; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'"
  } },
  preview: { host: '127.0.0.1', port: 5173, strictPort: true },
})
