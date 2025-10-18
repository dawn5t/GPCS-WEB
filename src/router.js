import { createMemoryHistory, createRouter } from 'vue-router'

import HomeView from './components/HomeView.vue'
import ContextView from './components/ContextView.vue'
import ExperimentView from './components/ExperimentView.vue'
import PartView from './components/PartView.vue'

import ContextDetail from './components/ContextDetail.vue'
import ExperimentDetail from './components/ExperimentDetail.vue'
import PartDetail from './components/PartDetail.vue'

const routes = [
  { path: '/', component: HomeView },
  { path: '/context', component: ContextView },
  { path: '/experiment', component: ExperimentView },
  { path: '/part', component: PartView },
  { path: '/context/:ID', name: 'context', 
    component: ContextDetail, props: true },
  { path: '/experiment/:ID', name: 'experiment', 
    component: ExperimentDetail, props: true },
  { path: '/part/:ID', name: 'part', component: PartDetail, props: true }
]

export const router = createRouter({
  history: createMemoryHistory(),
  routes,
})
