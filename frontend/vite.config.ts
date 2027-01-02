import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Mantener igual a --hisp-scale en src/styles/global.css. Las media queries no aceptan esa variable.
const HISP_SCALE = 0.75

function scaleMediaQueries(css: string): string {
  return css.replace(/@media[^{]+/g, (query) =>
    query.replace(/calc\(\s*(\d*\.?\d+)px\s*\*\s*var\(--hisp-scale\)\s*\)/g, (_part, raw: string) => {
      const value = Math.round(Number(raw) * HISP_SCALE * 100) / 100
      return `${value}px`
    }),
  )
}

function scaleCss(css: string): string {
  const scaled = css.replace(/(\d*\.?\d+)px/g, (match, raw: string, offset: number, source: string) => {
    const around = source.slice(Math.max(0, offset - 24), offset + match.length + 48)
    if (around.includes('--hisp-scale')) return match
    return `calc(${raw}px * var(--hisp-scale))`
  })
  return scaleMediaQueries(scaled)
}

function compactScale(): Plugin {
  return {
    name: 'hisp-compact-scale',
    enforce: 'post',
    transform(code, id) {
      const file = id.split('?')[0] ?? ''
      if (!id || !code || !file.endsWith('.css') || !code.includes('px')) return null
      return scaleCss(code)
    },
    generateBundle(_options, bundle) {
      for (const asset of Object.values(bundle)) {
        if (asset.type !== 'asset' || !asset.fileName.endsWith('.css')) continue
        const source = typeof asset.source === 'string' ? asset.source : Buffer.from(asset.source).toString('utf8')
        if (!source.includes('px')) continue
        asset.source = scaleCss(source)
      }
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
