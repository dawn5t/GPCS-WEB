import { createMemoryHistory, createRouter } from 'vue-router'

import HomeView from './components/HomeView.vue'
import ContextView from './components/ContextView.vue'
import ExperimentView from './components/ExperimentView.vue'
import PartView from './components/PartView.vue'

const routes = [
  { path: '/', component: HomeView },
  { path: '/context', component: ContextView },
  { path: '/experiment', component: ExperimentView },
  { path: '/part', component: PartView }
]

export const router = createRouter({
  history: createMemoryHistory(),
  routes,
})
