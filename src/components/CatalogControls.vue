<script setup>
import { computed, reactive, watch } from 'vue';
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
const dateErrors = reactive({from: '', to: ''});
function editDate(boundary) {
  dateErrors[boundary] = '';
  if (dateErrors.to === 'Reversed dates') dateErrors.to = '';
}
function checkDate(boundary) {
  const errors = dateRangeErrors(draft.dateFrom, draft.dateTo);
  dateErrors[boundary] = errors[boundary];
  if (errors.to === 'Reversed dates') dateErrors.to = errors.to;
  else if (dateErrors.to === 'Reversed dates') dateErrors.to = '';
}
watch(() => props.query, query => {
  Object.assign(dateErrors, {from: '', to: ''});
  const parsed = parseCatalogSearch(query.filter);
  draft.field = query.searchField || parsed?.field || (query.filter ? 'expression' : 'name');
  draft.text = query.searchText || parsed?.value || query.filter || '';
  draft.dateFrom = query.dateFrom || ''; draft.dateTo = query.dateTo || '';
}, { immediate: true });
function apply() {
  Object.assign(dateErrors, dateRangeErrors(draft.dateFrom, draft.dateTo));
  if (dated.value && (dateErrors.from || dateErrors.to)) return;
  emit('apply', { page: 1, filter: draft.field === 'expression' ? draft.text.trim() : '',
    searchField: draft.field === 'expression' ? '' : draft.field, searchText: draft.field === 'expression' ? '' : draft.text.trim(),
    dateFrom: draft.dateFrom, dateTo: draft.dateTo });
}
</script>

<template>
  <form class="catalog-controls" role="search" @submit.prevent="apply">
    <div class="gpcs-catalog-search">
      <label class="gpcs-field gpcs-catalog-search__field"><span>{{ $t('home.Search field') }}</span>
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
      <div v-for="boundary in ['from', 'to']" :key="boundary" class="gpcs-field catalog-date-field">
        <label :for="entity + '-date-' + boundary">{{ $t('catalogQuery.Date ' + boundary) }}</label>
        <input v-model="draft[boundary === 'from' ? 'dateFrom' : 'dateTo']" type="text" placeholder="YYYY-MM-DD"
          :id="entity + '-date-' + boundary" :data-testid="'date-' + boundary" :aria-invalid="!!dateErrors[boundary]"
          :aria-describedby="dateErrors[boundary] ? entity + '-date-' + boundary + '-error' : undefined"
          @input="editDate(boundary)" @blur="checkDate(boundary)" />
        <span class="catalog-date-error" :id="entity + '-date-' + boundary + '-error'">
          <span v-if="dateErrors[boundary]" role="alert">{{ $t('catalogQuery.' + dateErrors[boundary]) }}</span>
        </span>
      </div>
      <div class="catalog-date-actions">
        <button class="gpcs-button" type="submit">{{ $t('catalog.Apply filters') }}</button>
        <span>{{ $t('catalogQuery.Inclusive dates') }}</span>
      </div>
    </div>
  </form>
</template>
