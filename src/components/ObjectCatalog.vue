<script setup>
import { computed } from 'vue';
import PageHeader from './PageHeader.vue';
import CatalogControls from './CatalogControls.vue';
import CatalogOrder from './CatalogOrder.vue';
import CatalogPager from './CatalogPager.vue';
import ContextFacets from './ContextFacets.vue';
import CatalogSelectionBar from './CatalogSelectionBar.vue';
import { createCatalogSelection } from '@/utils/catalogSelection.js';
import { useCatalog } from '@/utils/useCatalog.js';
import '@/assets/ObjectCatalog.css';
import '@/assets/PartCatalog.css';
import '@/assets/Catalog.css';

const props = defineProps({ entity: {type: String, required: true} });
const { query, result, update, reload } = useCatalog(props.entity);
const selection = createCatalogSelection(), selected = selection.ids;
const fields = computed(() => props.entity === 'context' ? ['ID', 'name', 'type', 'host'] :
  props.entity === 'experiment' ? ['ID', 'name', 'date', 'author', 'recordCount'] : ['ID', 'name', 'date', 'author']);
const labels = { ID: 'ID', name: 'Name', type: 'Type', host: 'Host', date: 'Date', author: 'Author', recordCount: 'RecordCount' };
const headings = {context: 'Contexts', experiment: 'Experiments', method: 'Methods'};
const hasFilters = computed(() => ['filter', 'searchText', 'dateFrom', 'dateTo', 'environmentFilter', 'hosts', 'types'].some(key => query.value[key]?.length));
function select(ID, checked) { selection.select(result.items.find(item => item.ID === ID) || {ID}, checked); }
function clearFilters() { update({filter: '', searchField: '', searchText: '', dateFrom: '', dateTo: '', environmentFilter: '', hosts: [], types: [], page: 1}); }
</script>

<template>
  <div class="list-page object-catalog" :aria-busy="result.loading">
    <div class="catalog-heading">
    <PageHeader :title="$t('navigation.' + headings[entity])">
      <template #actions><RouterLink class="gpcs-button" :to="'/upload/' + entity" @click.capture="event => { if (!$requiresLogin('upload')) { event.preventDefault(); $redirectToLogin(); } }">{{ $t(entity + '.Upload') }}</RouterLink></template>
    </PageHeader>
    <CatalogControls :entity="entity" :query="query" @apply="update" />
    </div>
    <ContextFacets v-if="entity === 'context'" :query="query" @apply="update" />
    <div v-if="hasFilters" class="catalog-applied">
      <span>{{ $t('catalogQuery.Applied') }}: {{ query.searchText || query.filter }} {{ query.dateFrom }} {{ query.dateTo }} {{ (query.hosts || []).join(', ') }} {{ (query.types || []).join(', ') }} {{ query.environmentFilter }}</span>
      <button class="gpcs-button" @click="clearFilters">{{ $t('part.Clear filters') }}</button>
    </div>
    <div class="gpcs-catalog-results__toolbar">
      <p role="status">{{ result.loading ? $t('catalog.Loading') : result.error ? $t('searchBar.Failed to load results') : $t('catalog.Total count', {count: result.items.length, total: result.total}) }}</p>
      <CatalogOrder :entity="entity" :query="query" @apply="update" />
    </div>
    <CatalogSelectionBar :entity="entity" :selection="selection" :items="result.items" :loading="result.loading" />
    <p v-if="result.loading" role="status">{{ $t('catalog.Loading') }}</p>
    <div v-else-if="result.error" role="alert" class="list-errorNotice">
      {{ $t('searchBar.Failed to load results') }}
      <p v-if="result.error.response?.status === 422">{{ $t('catalogQuery.Invalid query') }}</p>
      <button class="gpcs-button" @click="reload">{{ $t('catalog.Retry') }}</button>
    </div>
    <div v-else-if="result.items.length" class="table-scroll" tabindex="0" role="region" :aria-label="$t('navigation.' + headings[entity])">
      <table class="table-view">
        <thead><tr>
          <th scope="col"><span class="sr-only">{{ $t('catalogQuery.Selected', {count: selected.length}) }}</span></th>
          <th v-for="field in fields" :key="field" scope="col">{{ $t(entity + '.' + labels[field]) }}</th>
        </tr></thead>
        <tbody><tr v-for="item in result.items" :key="item.ID">
          <td><input type="checkbox" :checked="selected.includes(String(item.ID))" :aria-label="$t('catalogQuery.Select item', {name: item.name})" @change="select(item.ID, $event.target.checked)" /></td>
          <td v-for="field in fields" :key="field"><RouterLink v-if="field === 'ID' || field === 'name'" :to="{name: entity, params: {ID: item.ID}}">{{ item[field] }}</RouterLink><template v-else>{{ item[field] }}</template></td>
        </tr></tbody>
      </table>
    </div>
    <p v-else>{{ $t('searchBar.No items found') }} <button v-if="query.page > 1" class="gpcs-button" @click="update({page: 1})">{{ $t('catalog.First page') }}</button></p>
    <CatalogPager :query="query" :total="result.total" :loading="result.loading" :failed="!!result.error" @page="page => update({page})" />
  </div>
</template>
