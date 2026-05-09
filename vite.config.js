import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const backendTarget = 'http://10.30.76.75:8009'

// https://vite.dev/config/
export default defineConfig(async ({ command }) => {
  const plugins = [vue()]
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
      open: false,
      proxy: {
        '/api': {
          target: backendTarget,
          changeOrigin: true
        },
        '/user': {
          target: backendTarget,
          changeOrigin: true
        }
      }
    }
  }
})
