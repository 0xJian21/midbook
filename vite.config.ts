import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { apiPlugin } from './server/api/dev-plugin.ts'
import { explainPlugin } from './server/vite-plugin.ts'
import { quotePlugin } from './server/quote/vite-plugin.ts'
import { ensPlugin } from './server/ens/vite-plugin.ts'
import { mcpPlugin } from './server/mcp/vite-plugin.ts'
import { connectorsPlugin } from './server/connectors/vite-plugin.ts'
import { chatPlugin } from './server/chat/vite-plugin.ts'
import { polymarketPlugin } from './server/polymarket/vite-plugin.ts'
import { newsPlugin } from './server/news/vite-plugin.ts'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), explainPlugin(), apiPlugin(), quotePlugin(), ensPlugin(), mcpPlugin(), polymarketPlugin(), newsPlugin(), connectorsPlugin(), chatPlugin()],
  // For scripts/prerender.mjs, which removes it from dist/.
  build: { manifest: true },
  test: { include: ['src/**/*.test.ts', 'server/**/*.test.ts', 'scripts/**/*.test.ts'] },
  // The eager entry chunk is about 845 kB; the console, wallet and LinkMap are already lazy. 900 keeps the warning for real growth.
  resolve: {
    alias: {
      '@': path.resolve(rootDir, './src'),
    },
  },
})
