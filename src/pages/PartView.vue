<script>
import { markRaw, nextTick } from 'vue';
import PageHeader from '@/components/PageHeader.vue';
import StatusNote from '@/components/StatusNote.vue';
import BaseDrawer from '@/components/BaseDrawer.vue';
import PartCatalogFilters from '@/components/PartCatalogFilters.vue';
import PartCatalogRow from '@/components/PartCatalogRow.vue';
import PartSelectionExport from '@/components/PartSelectionExport.vue';
import { updatePartSelection } from '@/utils/gpcsPartExportSelection.js';
import { normalizeCatalogQuery, buildCatalogQuery, combineCatalogFilter, parseCatalogSearch } from '@/utils/catalogRouteState.js';
import { fetchPartCatalogPage } from '@/utils/partCatalogPage.js';
import { setCatalogReady } from '@/utils/catalogNavigation.js';
import '@/assets/PartCatalog.css';

export default {
  name: 'PartCatalog',
  components: { PageHeader, StatusNote, BaseDrawer, PartCatalogFilters, PartCatalogRow, PartSelectionExport },
  data() {
    return {
      state: normalizeCatalogQuery(this.$route.query),
      searchField: 'name', searchText: '', composing: false,
      items: [], total: null, hasNext: false, limited: false, mode: 'page',
      loading: false, loadError: false, unsupportedFilter: false, requestKey: '', requestSequence: 0,
      controller: null, pendingLoad: null, loadedAt: 0,
      pageCache: markRaw(new Map()), selectedPartIDs: [],
      filtersOpen: false, filterDraftKey: 0, exportOpen: false, exportInitialized: false,
    };
  },
  computed: {
    allPageSelected() { return this.items.length > 0 && this.items.every(part => this.selectedPartIDs.includes(String(part.ID))); },
    somePageSelected() { return !this.allPageSelected && this.items.some(part => this.selectedPartIDs.includes(String(part.ID))); },
    hasFilters() { return Boolean(this.state.filter || this.state.type || this.state.propertyFilter); },
    summary() {
      return this.$t(this.total === null ? 'catalog.Shown count' : 'catalog.Total count', { count: this.items.length, total: this.total });
    },
  },
  watch: {
    '$route.fullPath'() {
      if (/^\/(upload|update)\/part/.test(this.$route.path)) {
        this.pageCache.clear(); this.requestKey = ''; this.loadedAt = 0;
      }
      if (this.$route.path === '/part') this.loadRoute();
    },
  },
  mounted() { this.loadRoute(); },
  activated() { this.loadRoute(); },
  deactivated() { this.leaveCatalog(); },
  beforeUnmount() { this.leaveCatalog(); },
  methods: {
    leaveCatalog() {
      this.filtersOpen = false; this.closeExport();
      if (this.loading) {
        this.controller?.abort(); this.requestSequence++; this.requestKey = ''; this.loading = false;
      }
    },
    restoreSearch() {
      const parsed = parseCatalogSearch(this.state.filter);
      this.searchField = parsed?.field || (this.state.filter ? 'expression' : 'name');
      this.searchText = parsed?.value || this.state.filter;
    },
    loadRoute() {
      if (this.$route.path !== '/part') return;
      const state = normalizeCatalogQuery(this.$route.query);
      const key = JSON.stringify(state);
      if (key === this.requestKey && (this.loading || Date.now() - this.loadedAt < 60000)) {
        setCatalogReady(this.pendingLoad || Promise.resolve());
        return;
      }
      this.controller?.abort();
      const sequence = ++this.requestSequence;
      this.requestKey = key; this.state = state; this.restoreSearch(); this.loadError = false; this.unsupportedFilter = false;
      const query = buildCatalogQuery(state);
      if (JSON.stringify(this.$route.query) !== JSON.stringify(query)) this.$router.replace({ path: '/part', query });
      const cached = this.pageCache.get(key);
      if (cached && Date.now() - cached.at < 60000) {
        this.applyPage(cached.response); this.loadedAt = cached.at; this.loading = false;
        this.pendingLoad = nextTick(); setCatalogReady(this.pendingLoad); return;
      }
      this.items = []; this.total = null; this.hasNext = false; this.limited = false; this.loading = true;
      const controller = markRaw(new AbortController());
      this.controller = controller;
      this.pendingLoad = (async () => {
        try {
          const response = await fetchPartCatalogPage({
            filter: combineCatalogFilter(state), propertyFilter: state.propertyFilter,
            page: state.page, pageSize: state.pageSize, signal: controller.signal,
          });
          if (sequence !== this.requestSequence) return;
          this.applyPage(response); this.loadedAt = Date.now();
          this.pageCache.set(key, { response, at: this.loadedAt });
          if (this.pageCache.size > 8) this.pageCache.delete(this.pageCache.keys().next().value);
        } catch (error) {
          if (sequence !== this.requestSequence || controller.signal.aborted) return;
          this.items = []; this.total = null; this.hasNext = false; this.loadError = true;
          this.unsupportedFilter = error?.code === 'UNSUPPORTED_CATALOG_FILTER';
        } finally {
          if (sequence === this.requestSequence) { this.loading = false; this.controller = null; }
          await nextTick();
        }
      })();
      setCatalogReady(this.pendingLoad);
    },
    applyPage(response) {
      this.items = response.items; this.total = response.total; this.hasNext = response.hasNext;
      this.limited = response.limited; this.mode = response.mode;
    },
    retry() { this.pageCache.delete(this.requestKey); this.requestKey = ''; this.loadRoute(); },
    updateQuery(changes) { this.$router.push({ path: '/part', query: buildCatalogQuery({ ...this.state, ...changes }) }); },
    search() {
      if (this.composing) return;
      const text = this.searchText.trim();
      const filter = this.searchField === 'expression' ? text : text ? `${this.searchField}${this.searchField === 'ID' ? '=' : '#'}${text}` : '';
      const next = { ...this.state, filter, page: 1 };
      if (JSON.stringify(next) === JSON.stringify(this.state)) this.retry();
      else this.updateQuery(next);
    },
    applyFilters(filters) { this.filtersOpen = false; this.updateQuery({ ...filters, page: 1 }); },
    openFilters() { this.filterDraftKey++; this.filtersOpen = true; },
    openExport() { this.exportInitialized = true; this.exportOpen = true; },
    closeExport() { this.$refs.selectionExport?.cancelPreparation(); this.exportOpen = false; },
    clearFilters() { this.updateQuery({ filter: '', propertyFilter: '', type: '', page: 1 }); },
    setPartSelected(ID, checked) { this.selectedPartIDs = updatePartSelection(this.selectedPartIDs, ID, checked); },
    selectPage(checked) { for (const part of this.items) this.setPartSelected(part.ID, checked); },
    goPage(page) {
      this.updateQuery({ page });
      this.$refs.results?.scrollIntoView({ block: 'start' });
      this.$refs.results?.focus({ preventScroll: true });
    },
    upload() {
      if (!this.$requiresLogin('upload')) { this.$redirectToLogin(); return; }
      this.$router.push('/upload/part');
    },
  },
};
</script>

<template>
  <div class="gpcs-catalog">
    <PageHeader :title="$t('navigation.Parts')" :description="$t('catalog.Description')">
      <template #actions><button type="button" class="gpcs-button" @click="upload">{{ $t('part.Upload') }}</button></template>
    </PageHeader>
    <form class="gpcs-catalog-search" role="search" @submit.prevent="search">
      <label class="gpcs-field gpcs-catalog-search__field"><span>{{ $t('home.Search field') }}</span>
        <select v-model="searchField" id="catalog-search-field">
          <option value="name">{{ $t('part.Name') }}</option><option value="ID">{{ $t('part.ID') }}</option>
          <option value="functionality">{{ $t('catalog.Type') }}</option><option value="sequence">{{ $t('part.Sequence') }}</option>
          <option v-if="searchField === 'expression'" value="expression">{{ $t('catalog.Filter expression') }}</option>
        </select>
      </label>
      <label class="gpcs-field gpcs-catalog-search__query"><span>{{ $t('home.Search parts') }}</span>
        <input id="catalog-search-query" v-model="searchText" type="search" :placeholder="$t('home.Name example')" @compositionstart="composing = true" @compositionend="composing = false" @keydown.enter="($event.isComposing || composing || $event.keyCode === 229) && $event.preventDefault()" />
      </label>
      <button class="gpcs-button gpcs-button--primary" type="submit">{{ $t('searchBar.Search') }}</button>
    </form>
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
            <label class="gpcs-catalog-size">{{ $t('catalog.Per page') }}
              <select :value="state.pageSize" @change="updateQuery({ pageSize: Number($event.target.value), page: 1 })"><option :value="20">20</option><option :value="50">50</option></select>
            </label>
          </div>
        </div>
        <div v-if="hasFilters" class="gpcs-catalog-active" :aria-label="$t('part.Active filters')">
          <button v-if="state.filter" type="button" class="gpcs-button gpcs-button--quiet" @click="updateQuery({ filter: '', page: 1 })">{{ state.filter }} <span aria-hidden="true">×</span><span class="sr-only">{{ $t('catalog.Remove filter') }}</span></button>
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
        <StatusNote v-if="loadError" kind="error" :title="$t(unsupportedFilter ? 'catalog.Unsupported filter' : 'searchBar.Failed to load results')"><template #actions><button v-if="!unsupportedFilter" class="gpcs-button" @click="retry">{{ $t('catalog.Retry') }}</button><button v-else class="gpcs-button" @click="clearFilters">{{ $t('part.Clear filters') }}</button></template></StatusNote>
        <p v-else-if="loading" class="gpcs-catalog-loading">{{ $t('catalog.Loading') }}</p>
        <template v-else>
          <StatusNote v-if="limited" kind="partial" :title="$t('catalog.Limited title')">{{ $t('catalog.Limited description') }}</StatusNote>
          <p v-else-if="mode === 'compatibility'" class="gpcs-catalog-compatibility">{{ $t('catalog.Compatibility search') }}</p>
          <PartCatalogRow v-for="part in items" :key="part.ID" :part="part" :selected="selectedPartIDs.includes(String(part.ID))" @select="setPartSelected" />
          <StatusNote v-if="!items.length" :title="$t(state.page > 1 ? 'catalog.Empty page' : 'searchBar.No items found')">
            <template #actions><button v-if="state.page > 1" class="gpcs-button" @click="goPage(1)">{{ $t('catalog.First page') }}</button><button v-else-if="hasFilters" class="gpcs-button" @click="clearFilters">{{ $t('part.Clear filters') }}</button></template>
          </StatusNote>
        </template>
        <nav class="gpcs-catalog-pagination" :aria-label="$t('catalog.Pagination')">
          <button class="gpcs-button" :disabled="state.page <= 1 || loading" @click="goPage(state.page - 1)">{{ $t('catalog.Previous') }}</button>
          <span>{{ $t('catalog.Page number', { page: state.page }) }}</span>
          <button class="gpcs-button" :disabled="!hasNext || loading" @click="goPage(state.page + 1)">{{ $t('catalog.Next') }}</button>
        </nav>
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
