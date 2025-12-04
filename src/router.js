import { createRouter, createWebHistory } from 'vue-router'

import HomeView from './pages/HomeView.vue'
import ContextView from './pages/ContextView.vue'
import ExperimentView from './pages/ExperimentView.vue'
import PartView from './pages/PartView.vue'

import ContextDetail from './pages/ContextDetail.vue'
import ExperimentDetail from './pages/ExperimentDetail.vue'
import PartDetail from './pages/PartDetail.vue'

import ContextUpload from './pages/ContextUpload.vue'
import ExperimentUpload from './pages/ExperimentUpload.vue'
import PartUpload from './pages/PartUpload.vue'

const routes = [
  { path: '/', component: HomeView },
  { path: '/context', component: ContextView },
  { path: '/experiment', component: ExperimentView },
  { path: '/part', component: PartView },
  { path: '/context/:ID', name: 'context', 
    component: ContextDetail, props: true },
  { path: '/experiment/:ID', name: 'experiment', 
    component: ExperimentDetail, props: true },
  { path: '/part/:ID', name: 'part', component: PartDetail, props: true },
  { path: '/upload/context', component: ContextUpload, props: true },
  { path: '/upload/experiment', component: ExperimentUpload, props: true },
  { path: '/upload/part', component: PartUpload, props: true }
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
})
