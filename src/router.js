import { createRouter, createWebHistory } from 'vue-router'
import { waitForCatalogReady } from './utils/catalogNavigation.js'

import HomeView from './pages/HomeView.vue'
import ContextView from './pages/ContextView.vue'
import ExperimentView from './pages/ExperimentView.vue'
import MethodView from './pages/MethodView.vue'
import PartView from './pages/PartView.vue'
import AdvancedSearchView from './pages/AdvancedSearchView.vue'
import DataExport from './pages/DataExport.vue'

import ContextDetail from './pages/ContextDetail.vue'
import ExperimentDetail from './pages/ExperimentDetail.vue'
import MethodDetail from './pages/MethodDetail.vue'
import PartDetail from './pages/PartDetail.vue'

import ContextUpload from './pages/ContextUpload.vue'
import ExperimentUpload from './pages/ExperimentUpload.vue'
import MethodUpload from './pages/MethodUpload.vue'
import PartUpload from './pages/PartUpload.vue'

import ContextUpdate from './pages/ContextUpdate.vue'
import ExperimentUpdate from './pages/ExperimentUpdate.vue'
import MethodUpdate from './pages/MethodUpdate.vue'
import PartUpdate from './pages/PartUpdate.vue'

import PartCalibration from './pages/PartCalibration.vue'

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
