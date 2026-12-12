import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { auditPlugin } from './server/hcs/vite-plugin.ts'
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
  plugins: [react(), tailwindcss(), explainPlugin(), auditPlugin(), quotePlugin(), ensPlugin(), mcpPlugin(), polymarketPlugin(), newsPlugin(), connectorsPlugin(), chatPlugin()],
  test: { include: ['src/**/*.test.ts', 'server/**/*.test.ts', 'scripts/**/*.test.ts'] },
  // The eager entry chunk is about 845 kB; the console, wallet and LinkMap are already lazy. 900 keeps the warning for real growth.
  build: { chunkSizeWarningLimit: 900 },
  resolve: {
    alias: {
      '@': path.resolve(rootDir, './src'),
    },
  },
})
