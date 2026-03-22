import { createApp } from 'vue'
import "vue-awesome-paginate/dist/style.css"
import './assets/main.css'
import { contextManager } from './auth.js'
import i18n from './locales/index.js'
import { router } from './router.js'
import App from './App.vue'

const app = createApp(App);
app.use(contextManager);
app.$context.initialize();
app.use(i18n);
app.use(router);
app.mount('#app');
