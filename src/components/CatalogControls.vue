<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { dateRangeErrors } from '@/utils/catalogDates.js';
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
const validateDates = ref(false);
const dateErrors = computed(() => dateRangeErrors(draft.dateFrom, draft.dateTo));
watch(() => props.query, query => {
  validateDates.value = false;
  const parsed = parseCatalogSearch(query.filter);
  draft.field = query.searchField || parsed?.field || (query.filter ? 'expression' : 'name');
  draft.text = query.searchText || parsed?.value || query.filter || '';
  draft.dateFrom = query.dateFrom || ''; draft.dateTo = query.dateTo || '';
}, { immediate: true });
function apply() {
  validateDates.value = true;
  if (dated.value && (dateErrors.value.from || dateErrors.value.to)) return;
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
      <label v-for="boundary in ['from', 'to']" :key="boundary" class="gpcs-field">
        <span>{{ $t('catalogQuery.Date ' + boundary) }}</span>
        <input v-model="draft[boundary === 'from' ? 'dateFrom' : 'dateTo']" type="text" placeholder="YYYY-MM-DD"
          :data-testid="'date-' + boundary" :aria-invalid="validateDates && !!dateErrors[boundary]"
          :aria-describedby="validateDates && dateErrors[boundary] ? entity + '-date-' + boundary + '-error' : undefined"
          @blur="validateDates = true" />
        <span v-if="validateDates && dateErrors[boundary]" :id="entity + '-date-' + boundary + '-error'" role="alert">{{ $t('catalogQuery.' + dateErrors[boundary]) }}</span>
      </label>
      <button class="gpcs-button" type="submit">{{ $t('catalog.Apply filters') }}</button>
      <span>{{ $t('catalogQuery.Inclusive dates') }}</span>
    </div>
  </form>
</template>
