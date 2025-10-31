import './assets/main.css'

import { createApp } from 'vue'
import { router } from './router.js'
import VueAwesomePaginate from "vue-awesome-paginate"
import "vue-awesome-paginate/dist/style.css"
import App from './App.vue'

const app = createApp(App);
app.use(router);
app.use(VueAwesomePaginate);
app.mount('#app');
