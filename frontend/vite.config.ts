import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Mantener igual a --hisp-scale en src/styles/global.css. Las media queries no aceptan esa variable.
const HISP_SCALE = 0.75

function compactScale(): Plugin {
  return {
    name: 'hisp-compact-scale',
    enforce: 'post',
    transform(code, id) {
      if (!id || !code || !id.split('?')[0]?.endsWith('.css') || !code.includes('px')) return null
      const scaled = code.replace(/(\d*\.?\d+)px/g, (match, raw: string, offset: number, source: string) => {
        const around = source.slice(Math.max(0, offset - 24), offset + match.length + 48)
        if (around.includes('--hisp-scale')) return match
        return `calc(${raw}px * var(--hisp-scale))`
      })
      return scaled.replace(/@media\s*([^{]+)\{/g, (full, query: string) => {
        if (!query.includes('var(--hisp-scale)')) return full
        const next = query.replace(/calc\((\d*\.?\d+)px \* var\(--hisp-scale\)\)/g, (_part, raw: string) => {
          const value = Math.round(Number(raw) * HISP_SCALE * 100) / 100
          return `${value}px`
        })
        return `@media ${next.trim()}{`
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), compactScale()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
})
