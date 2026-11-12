<script setup>
import { computed, ref, watch } from 'vue';
import PageHeader from './PageHeader.vue';
import CatalogControls from './CatalogControls.vue';
import CatalogOrder from './CatalogOrder.vue';
import CatalogPager from './CatalogPager.vue';
import ContextFacets from './ContextFacets.vue';
import AdvancedFilter from './AdvancedFilter.vue';
import ContextSelectionExport from './ContextSelectionExport.vue';
import ExperimentSelectionExport from './ExperimentSelectionExport.vue';
import { useCatalog } from '@/utils/useCatalog.js';
import '@/assets/ObjectCatalog.css';
import '@/assets/PartCatalog.css';
import '@/assets/Catalog.css';

const props = defineProps({ entity: {type: String, required: true} });
const { query, result, update, reload } = useCatalog(props.entity);
const selected = ref([]), advanced = ref(null), conditionError = ref(false);
const fields = computed(() => props.entity === 'context' ? ['ID', 'name', 'type', 'host'] :
  props.entity === 'experiment' ? ['ID', 'name', 'date', 'author', 'recordCount'] : ['ID', 'name', 'date', 'author']);
const labels = { ID: 'ID', name: 'Name', type: 'Type', host: 'Host', date: 'Date', author: 'Author', recordCount: 'RecordCount' };
const headings = {context: 'Contexts', experiment: 'Experiments', method: 'Methods'};
const hasFilters = computed(() => ['filter', 'searchText', 'dateFrom', 'dateTo', 'environmentFilter', 'hosts', 'types'].some(key => query.value[key]?.length));
const allSelected = computed(() => result.items.length > 0 && result.items.every(item => selected.value.includes(String(item.ID))));
const someSelected = computed(() => !allSelected.value && result.items.some(item => selected.value.includes(String(item.ID))));
function select(ID, checked) { selected.value = checked ? [...new Set([...selected.value, String(ID)])] : selected.value.filter(value => value !== String(ID)); }
function selectPage(checked) { for (const item of result.items) select(item.ID, checked); }
function clearFilters() { update({filter: '', searchField: '', searchText: '', dateFrom: '', dateTo: '', environmentFilter: '', hosts: [], types: [], page: 1}); }
function applyConditions() {
  conditionError.value = advanced.value.searchCriteria.some(row => row.name.trim().toLowerCase() === 'date');
  if (!conditionError.value) update({environmentFilter: advanced.value.buildFilter(), page: 1});
}
function restoreConditions() {
  if (!advanced.value) return;
  const rows = (query.value.environmentFilter || '').split(',').filter(Boolean).map(clause => {
    const match = clause.match(/^([^=#@<>]+)(<=|>=|=|<|>)(.+)$/);
    return match ? {name: match[1], operator: match[2], value: match[3]} : {name: '', operator: '=', value: ''};
  });
  advanced.value.searchCriteria = rows.length ? rows : [{name: '', operator: '=', value: ''}];
}
watch([query, advanced], restoreConditions);
</script>

<template>
  <div class="list-page object-catalog" :aria-busy="result.loading">
    <PageHeader :title="$t('navigation.' + headings[entity])">
      <template #actions><RouterLink class="gpcs-button" :to="'/upload/' + entity" @click.capture="event => { if (!$requiresLogin('upload')) { event.preventDefault(); $redirectToLogin(); } }">{{ $t(entity + '.Upload') }}</RouterLink></template>
    </PageHeader>
    <CatalogControls :entity="entity" :query="query" @apply="update" />
    <ContextFacets v-if="entity === 'context'" :query="query" @apply="update" />
    <details v-if="entity === 'experiment'" class="catalog-facets">
      <summary>{{ $t('catalogQuery.Environment conditions') }}</summary>
      <p>{{ $t('catalogQuery.Environment hint') }}</p>
      <AdvancedFilter ref="advanced" :fieldCustomizable="true" :fieldNamePlaceholder="$t('experiment.Enter a condition name')" @submit="applyConditions" />
      <p v-if="conditionError" role="alert">{{ $t('catalogQuery.Use date range') }}</p>
      <button class="gpcs-button" @click="applyConditions">{{ $t('catalog.Apply filters') }}</button>
    </details>
    <div v-if="hasFilters" class="catalog-applied">
      <span>{{ $t('catalogQuery.Applied') }}: {{ query.searchText || query.filter }} {{ query.dateFrom }} {{ query.dateTo }} {{ (query.hosts || []).join(', ') }} {{ (query.types || []).join(', ') }} {{ query.environmentFilter }}</span>
      <button class="gpcs-button" @click="clearFilters">{{ $t('part.Clear filters') }}</button>
    </div>
    <div class="gpcs-catalog-results__toolbar">
      <p role="status">{{ result.loading ? $t('catalog.Loading') : result.error ? $t('searchBar.Failed to load results') : $t('catalog.Total count', {count: result.items.length, total: result.total}) }}</p>
      <CatalogOrder :entity="entity" :query="query" @apply="update" />
    </div>
    <div v-if="selected.length" class="part-selectionBar">
      <strong>{{ $t('catalogQuery.Selected', {count: selected.length}) }}</strong><button @click="selected = []">{{ $t('partSelectionExport.Clear selection') }}</button>
      <ContextSelectionExport v-if="entity === 'context'" :rootContextIDs="selected" />
      <ExperimentSelectionExport v-if="entity === 'experiment'" :rootExperimentIDs="selected" />
    </div>
    <p v-if="result.loading" role="status">{{ $t('catalog.Loading') }}</p>
    <div v-else-if="result.error" role="alert" class="list-errorNotice">
      {{ $t('searchBar.Failed to load results') }}
      <p v-if="result.error.response?.status === 422">{{ $t('catalogQuery.Invalid query') }}</p>
      <button class="gpcs-button" @click="reload">{{ $t('catalog.Retry') }}</button>
    </div>
    <div v-else-if="result.items.length" class="table-scroll" tabindex="0" role="region" :aria-label="$t('navigation.' + headings[entity])">
      <table class="table-view">
        <thead><tr>
          <th scope="col"><input type="checkbox" :checked="allSelected" :indeterminate="someSelected" :aria-label="$t('catalog.Select page')" @change="selectPage($event.target.checked)" /></th>
          <th v-for="field in fields" :key="field" scope="col">{{ $t(entity + '.' + labels[field]) }}</th>
        </tr></thead>
        <tbody><tr v-for="item in result.items" :key="item.ID">
          <td><input type="checkbox" :checked="selected.includes(String(item.ID))" :aria-label="$t('catalogQuery.Select item', {name: item.name})" @change="select(item.ID, $event.target.checked)" /></td>
          <td v-for="field in fields" :key="field"><RouterLink v-if="field === 'ID' || field === 'name'" :to="{name: entity, params: {ID: item.ID}}">{{ item[field] }}</RouterLink><template v-else>{{ item[field] }}</template></td>
        </tr></tbody>
      </table>
    </div>
    <p v-else>{{ $t('searchBar.No items found') }} <button v-if="query.page > 1" class="gpcs-button" @click="update({page: 1})">{{ $t('catalog.First page') }}</button></p>
    <CatalogPager :query="query" :total="result.total" :loading="result.loading" @page="page => update({page})" />
  </div>
</template>
