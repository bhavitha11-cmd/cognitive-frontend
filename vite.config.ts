import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Work around Vite 8/Rolldown CJS variable-shadowing bug (`var require_identity = require_identity()`)
// by routing `es-toolkit/compat/<fn>` CJS subpath imports to pure ESM `es-toolkit/compat`.
const esToolkitCompatEsmPlugin = (): Plugin => {
  const prefix = '\0es-toolkit-compat-esm:'
  return {
    name: 'es-toolkit-compat-esm',
    enforce: 'pre',
    resolveId(source) {
      const match = /^es-toolkit\/compat\/([^/.]+)(?:\.js)?$/.exec(source)
      if (match) return `${prefix}${match[1]}`
      return null
    },
    load(id) {
      if (id.startsWith(prefix)) {
        const fnName = id.slice(prefix.length)
        return `export { ${fnName} as default } from 'es-toolkit/compat';`
      }
      return null
    },
  }
}

export default defineConfig({
  plugins: [esToolkitCompatEsmPlugin(), react()],

  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    minify: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  }
})
