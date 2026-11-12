<script setup>
import { computed, reactive, watch } from 'vue';
import { parseCatalogSearch } from '@/utils/catalogRouteState.js';

const props = defineProps({ entity: String, query: Object });
const emit = defineEmits(['apply']);
const dated = computed(() => ['method', 'experiment'].includes(props.entity));
const fields = computed(() => ({part: ['name', 'ID', 'functionality', 'sequence'],
  context: ['name', 'ID', 'host', 'contextType', 'partID'],
  experiment: ['name', 'ID', 'author', 'contextID', 'partID'], method: ['name', 'ID', 'author']}[props.entity]));
const labels = { name: 'Name', ID: 'ID', functionality: 'Functionality', sequence: 'Sequence', host: 'Host',
  contextType: 'Type', author: 'Author', contextID: 'Context ID', partID: 'Part ID' };
const draft = reactive({field: 'name', text: '', dateFrom: '', dateTo: ''});
watch(() => props.query, query => {
  const parsed = parseCatalogSearch(query.filter);
  draft.field = query.searchField || parsed?.field || (query.filter ? 'expression' : 'name');
  draft.text = query.searchText || parsed?.value || query.filter || '';
  draft.dateFrom = query.dateFrom || ''; draft.dateTo = query.dateTo || '';
}, { immediate: true });
function apply() {
  emit('apply', { page: 1, filter: draft.field === 'expression' ? draft.text.trim() : '',
    searchField: draft.field === 'expression' ? '' : draft.field, searchText: draft.field === 'expression' ? '' : draft.text.trim(),
    dateFrom: draft.dateFrom, dateTo: draft.dateTo });
}
</script>

<template>
  <form class="catalog-controls" role="search" @submit.prevent="apply">
    <div class="gpcs-catalog-search">
      <label class="gpcs-field"><span>{{ $t('home.Search field') }}</span>
        <select v-model="draft.field" data-testid="search-field">
          <option v-for="field in fields" :key="field" :value="field">{{ $t('searchBar.fields.' + labels[field]) }}</option>
          <option v-if="draft.field === 'expression'" value="expression">{{ $t('catalog.Filter expression') }}</option>
        </select>
      </label>
      <label class="gpcs-field gpcs-catalog-search__query"><span>{{ $t('searchBar.Search') }}</span>
        <input v-model="draft.text" type="search" data-testid="search-text" @keydown.enter="$event.isComposing && $event.preventDefault()" />
      </label>
      <button class="gpcs-button gpcs-button--primary" type="submit">{{ $t('searchBar.Search') }}</button>
    </div>
    <div v-if="dated" class="catalog-date-range">
      <label class="gpcs-field"><span>{{ $t('catalogQuery.Date from') }}</span><input v-model="draft.dateFrom" type="date" data-testid="date-from" :max="draft.dateTo || undefined" /></label>
      <label class="gpcs-field"><span>{{ $t('catalogQuery.Date to') }}</span><input v-model="draft.dateTo" type="date" data-testid="date-to" :min="draft.dateFrom || undefined" /></label>
      <button class="gpcs-button" type="submit">{{ $t('catalog.Apply filters') }}</button>
      <span>{{ $t('catalogQuery.Inclusive dates') }}</span>
    </div>
  </form>
</template>
