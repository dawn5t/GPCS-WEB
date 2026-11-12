<script setup>
import { computed, onDeactivated, ref, toRefs } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import PageHeader from '@/components/PageHeader.vue';
import StatusNote from '@/components/StatusNote.vue';
import BaseDrawer from '@/components/BaseDrawer.vue';
import PartCatalogFilters from '@/components/PartCatalogFilters.vue';
import PartCatalogRow from '@/components/PartCatalogRow.vue';
import PartSelectionExport from '@/components/PartSelectionExport.vue';
import CatalogControls from '@/components/CatalogControls.vue';
import CatalogOrder from '@/components/CatalogOrder.vue';
import CatalogPager from '@/components/CatalogPager.vue';
import { useCatalog } from '@/utils/useCatalog.js';
import { updatePartSelection } from '@/utils/gpcsPartExportSelection.js';
import '@/assets/PartCatalog.css';
import '@/assets/Catalog.css';

defineOptions({name: 'PartCatalog'});
const {t} = useI18n(), router = useRouter();
const {query: state, result, update: updateQuery, reload: retry} = useCatalog('part');
const {items, total, loading} = toRefs(result);
const loadError = computed(() => Boolean(result.error));
const selectedPartIDs = ref([]), filtersOpen = ref(false), filterDraftKey = ref(0);
const exportOpen = ref(false), exportInitialized = ref(false), selectionExport = ref(null), results = ref(null);
const allPageSelected = computed(() => items.value.length > 0 && items.value.every(part => selectedPartIDs.value.includes(String(part.ID))));
const somePageSelected = computed(() => !allPageSelected.value && items.value.some(part => selectedPartIDs.value.includes(String(part.ID))));
const hasFilters = computed(() => Boolean(state.value.filter || state.value.searchText || state.value.type || state.value.propertyFilter));
const summary = computed(() => t('catalog.Total count', {count: items.value.length, total: total.value}));
function applyFilters(filters) { filtersOpen.value = false; updateQuery({...filters, page: 1}); }
function openFilters() { filterDraftKey.value++; filtersOpen.value = true; }
function openExport() { exportInitialized.value = true; exportOpen.value = true; }
function closeExport() { selectionExport.value?.cancelPreparation(); exportOpen.value = false; }
function clearFilters() { updateQuery({filter: '', searchField: '', searchText: '', propertyFilter: '', type: '', page: 1}); }
function setPartSelected(ID, checked) { selectedPartIDs.value = updatePartSelection(selectedPartIDs.value, ID, checked); }
function selectPage(checked) { for (const item of items.value) setPartSelected(item.ID, checked); }
function goPage(page) { updateQuery({page}); results.value?.focus({preventScroll: true}); }
function upload() { router.push('/upload/part'); }
onDeactivated(() => { filtersOpen.value = false; closeExport(); });
</script>

<template>
  <div class="gpcs-catalog">
    <PageHeader :title="$t('navigation.Parts')" :description="$t('catalog.Description')">
      <template #actions><button type="button" class="gpcs-button" @click="$requiresLogin('upload') ? upload() : $redirectToLogin()">{{ $t('part.Upload') }}</button></template>
    </PageHeader>
    <CatalogControls entity="part" :query="state" @apply="updateQuery" />
    <div class="gpcs-catalog-layout">
      <aside class="gpcs-catalog-sidebar" :aria-label="$t('catalog.Filters')">
        <h2>{{ $t('catalog.Filters') }}</h2>
        <PartCatalogFilters :type="state.type" :property-filter="state.propertyFilter" immediate-type @apply="applyFilters" />
      </aside>
      <section ref="results" class="gpcs-catalog-results" tabindex="-1" :aria-label="$t('catalog.Results')" :aria-busy="loading">
        <div class="gpcs-catalog-results__toolbar">
          <p role="status">{{ loading ? $t('catalog.Loading') : loadError ? $t('searchBar.Failed to load results') : summary }}</p>
          <div class="gpcs-catalog-results__controls">
            <button type="button" class="gpcs-button gpcs-catalog-mobile-filter" @click="openFilters">{{ $t('catalog.Filters') }}</button>
            <CatalogOrder entity="part" :query="state" @apply="updateQuery" />
          </div>
        </div>
        <div v-if="hasFilters" class="gpcs-catalog-active" :aria-label="$t('part.Active filters')">
          <button v-if="state.filter || state.searchText" type="button" class="gpcs-button gpcs-button--quiet" @click="updateQuery({ filter: '', searchText: '', searchField: '', page: 1 })">{{ state.searchText || state.filter }} <span aria-hidden="true">×</span><span class="sr-only">{{ $t('catalog.Remove filter') }}</span></button>
          <button v-if="state.type" type="button" class="gpcs-button gpcs-button--quiet" @click="updateQuery({ type: '', page: 1 })">{{ state.type }} <span aria-hidden="true">×</span><span class="sr-only">{{ $t('catalog.Remove filter') }}</span></button>
          <button v-if="state.propertyFilter" type="button" class="gpcs-button gpcs-button--quiet" @click="updateQuery({ propertyFilter: '', page: 1 })">{{ state.propertyFilter }} <span aria-hidden="true">×</span><span class="sr-only">{{ $t('catalog.Remove filter') }}</span></button>
          <button type="button" class="gpcs-button gpcs-button--quiet" @click="clearFilters">{{ $t('part.Clear filters') }}</button>
        </div>
        <div class="gpcs-catalog-selection">
          <label><input type="checkbox" :checked="allPageSelected" :indeterminate="somePageSelected" :disabled="loading || !items.length" @change="selectPage($event.target.checked)" />{{ $t('catalog.Select page') }}</label>
          <template v-if="selectedPartIDs.length">
            <strong>{{ $t('partSelectionExport.Selected count', { count: selectedPartIDs.length }) }}</strong>
            <button type="button" class="gpcs-button gpcs-button--quiet" @click="selectedPartIDs = []">{{ $t('partSelectionExport.Clear selection') }}</button>
            <button type="button" class="gpcs-button" @click="openExport">{{ $t('catalog.Export selected') }}</button>
          </template>
        </div>
        <StatusNote v-if="loadError" kind="error" :title="$t('searchBar.Failed to load results')">
          <p v-if="result.error?.response?.status === 422">{{ $t('catalogQuery.Invalid query') }}</p>
          <template #actions><button class="gpcs-button" @click="retry">{{ $t('catalog.Retry') }}</button></template>
        </StatusNote>
        <p v-else-if="loading" class="gpcs-catalog-loading">{{ $t('catalog.Loading') }}</p>
        <template v-else>
          <PartCatalogRow v-for="part in items" :key="part.ID" :part="part" :selected="selectedPartIDs.includes(String(part.ID))" @select="setPartSelected" />
          <StatusNote v-if="!items.length" :title="$t(state.page > 1 ? 'catalog.Empty page' : 'searchBar.No items found')">
            <template #actions><button v-if="state.page > 1" class="gpcs-button" @click="goPage(1)">{{ $t('catalog.First page') }}</button><button v-else-if="hasFilters" class="gpcs-button" @click="clearFilters">{{ $t('part.Clear filters') }}</button></template>
          </StatusNote>
        </template>
        <CatalogPager :query="state" :total="total" :loading="loading" @page="goPage" />
      </section>
    </div>
    <BaseDrawer :open="filtersOpen" :title="$t('catalog.Filters')" @close="filtersOpen = false">
      <PartCatalogFilters :key="filterDraftKey" :type="state.type" :property-filter="state.propertyFilter" @apply="applyFilters" />
      <template #footer><button class="gpcs-button" @click="filtersOpen = false">{{ $t('catalog.Cancel') }}</button></template>
    </BaseDrawer>
    <BaseDrawer :open="exportOpen" :title="$t('catalog.Export selected')" @close="closeExport">
      <div v-if="exportInitialized" class="gpcs-catalog-export"><p>{{ $t('catalog.Selection scope', { count: selectedPartIDs.length }) }}</p><PartSelectionExport ref="selectionExport" :rootPartIDs="selectedPartIDs" /></div>
    </BaseDrawer>
  </div>
</template>
