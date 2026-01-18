import { createApp } from 'vue'
import { contextManager } from './auth.js'
import { router } from './router.js'
import VueAwesomePaginate from "vue-awesome-paginate"
import i18n from './locales/index.js'
import "vue-awesome-paginate/dist/style.css"
import './assets/main.css'
import App from './App.vue'

const app = createApp(App);
app.use(router);
app.use(contextManager);
app.use(VueAwesomePaginate);
app.use(i18n);
app.mount('#app');
app.$context.initialize();
