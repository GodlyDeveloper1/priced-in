import { defineConfig } from 'vite'

export default defineConfig({
  // `..` lets the app import the card format and nod detector from ../shared.
  server: { host: true, port: 5173, fs: { allow: ['..'] } },
  build: { target: 'esnext' },
})
