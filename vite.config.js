import { fileURLToPath, URL } from 'node:url'
import http from 'node:http'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

const backendPrefixes = ['/api', '/user']

function shouldProxyBackend(path) {
  return backendPrefixes.some(prefix =>
    path == prefix ||
    path.startsWith(prefix + '/') ||
    path.startsWith(prefix + '?')
  )
}

function devBackendProxy(backendTarget) {
  const backendUrl = new URL(backendTarget)
  return {
    name: 'dev-backend-streaming-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !shouldProxyBackend(req.url)) {
          next()
          return
        }

        const upstream = http.request(new URL(req.url, backendUrl), {
          method: req.method,
          headers: {
            ...req.headers,
            host: backendUrl.host
          }
        }, upstreamResponse => {
          res.writeHead(upstreamResponse.statusCode || 502,
                        upstreamResponse.headers)
          upstreamResponse.on('error', error => res.destroy(error))
          upstreamResponse.pipe(res)
        })

        upstream.on('error', error => {
          if (!res.headersSent)
            res.writeHead(502, {'Content-Type': 'text/plain; charset=utf-8'})
          if (!res.writableEnded)
            res.end('Backend proxy error: ' + error.message)
        })
        req.on('aborted', () => upstream.destroy())
        res.on('close', () => {
          if (!res.writableEnded)
            upstream.destroy()
        })
        req.pipe(upstream)
      })
    }
  }
}

// https://vite.dev/config/
export default defineConfig(async ({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const plugins = [vue(), devBackendProxy(env.GPCS_PROXY_TARGET || 'http://10.30.76.75:8009')]
  const enableVueDevtools = process.env.ENABLE_VUE_DEVTOOLS === 'true'

  if (command === 'serve' && enableVueDevtools) {
    const { default: vueDevTools } = await import('vite-plugin-vue-devtools')
    plugins.push(vueDevTools())
  }

  return {
    plugins,
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      },
    },
    server: {
      host: '0.0.0.0',
      port: 5181,
      proxy: {
        '^/assistant(?:/|\\?|$)': {
          target: env.ASSISTANT_PROXY_TARGET || 'http://127.0.0.1:8012',
          changeOrigin: true,
          timeout: 130000,
          proxyTimeout: 130000,
        },
      },
      open: false
    }
  }
})
