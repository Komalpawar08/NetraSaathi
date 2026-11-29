import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { loadEnv } from 'vite'
import { geminiApi } from './server/gemini.js'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss(), geminiApi({
      apiKey: env.GEMINI_API_KEY,
      modelName: env.GEMINI_MODEL || 'gemini-3.8-flash',
    })],
    server: { host: '127.0.0.1', port: 5173 },
  }
})
