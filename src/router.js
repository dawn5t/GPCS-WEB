import { createRouter, createWebHistory } from 'vue-router'
import { waitForCatalogReady } from './utils/catalogNavigation.js'

import HomeView from './pages/HomeView.vue'
const ContextView = () => import('./pages/ContextView.vue')
const ExperimentView = () => import('./pages/ExperimentView.vue')
const MethodView = () => import('./pages/MethodView.vue')
const PartView = () => import('./pages/PartView.vue')
const AdvancedSearchView = () => import('./pages/AdvancedSearchView.vue')
const DataExport = () => import('./pages/DataExport.vue')

const ContextDetail = () => import('./pages/ContextDetail.vue')
const ExperimentDetail = () => import('./pages/ExperimentDetail.vue')
const MethodDetail = () => import('./pages/MethodDetail.vue')
const PartDetail = () => import('./pages/PartDetail.vue')

const ContextUpload = () => import('./pages/ContextUpload.vue')
const ExperimentUpload = () => import('./pages/ExperimentUpload.vue')
const MethodUpload = () => import('./pages/MethodUpload.vue')
const PartUpload = () => import('./pages/PartUpload.vue')

const ContextUpdate = () => import('./pages/ContextUpdate.vue')
const ExperimentUpdate = () => import('./pages/ExperimentUpdate.vue')
const MethodUpdate = () => import('./pages/MethodUpdate.vue')
const PartUpdate = () => import('./pages/PartUpdate.vue')

const PartCalibration = () => import('./pages/PartCalibration.vue')

const routes = [
  { path: '/', component: HomeView },
  { path: '/context', component: ContextView },
  { path: '/experiment', component: ExperimentView },
  { path: '/method', component: MethodView },
  { path: '/part', component: PartView },
  { path: '/search', component: AdvancedSearchView },
  { path: '/export', name: 'dataExport', component: DataExport },

  { path: '/context/:ID', name: 'context', 
    component: ContextDetail, props: true },
  { path: '/experiment/:ID', name: 'experiment', 
    component: ExperimentDetail, props: true },
  { path: '/method/:ID', name: 'method', 
    component: MethodDetail, props: true },
  { path: '/part/:ID', name: 'part', component: PartDetail, props: true },

  { path: '/upload/context', component: ContextUpload, props: true },
  { path: '/upload/experiment', component: ExperimentUpload, props: true },
  { path: '/upload/method', component: MethodUpload, props: true },
  { path: '/upload/part', component: PartUpload, props: true },

  { path: '/update/context/:ID', name: 'contextUpdate', 
    component: ContextUpdate, props: true },
  { path: '/update/experiment/:ID', name: 'experimentUpdate', 
    component: ExperimentUpdate, props: true },
  { path: '/update/method/:ID', name: 'methodUpdate', 
    component: MethodUpdate, props: true },
  { path: '/update/part/:ID', name: 'partUpdate', 
    component: PartUpdate, props: true },

  { path: '/calibrate/part/', component: PartCalibration},
  { path: '/calibrate/part/:partID', name: 'calibrate', 
    component: PartCalibration, props: true }
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  async scrollBehavior(to, from, savedPosition) {
    if (to.path === '/part') await waitForCatalogReady();
    if (router.currentRoute.value !== to) return;
    if (savedPosition) return savedPosition;
    if (to.hash) return { el: to.hash, top: 24 };
    if (to.path !== from.path) return { top: 0 };
  },
})
