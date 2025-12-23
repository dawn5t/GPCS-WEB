import { createApp } from 'vue'
import { contextManager } from './auth.js'
import { router } from './router.js'
import VueAwesomePaginate from "vue-awesome-paginate"
import "vue-awesome-paginate/dist/style.css"
import './assets/main.css'
import App from './App.vue'

const app = createApp(App);
app.use(router);
app.use(contextManager);
app.use(VueAwesomePaginate);
app.mount('#app');
app.$context.initialize();
