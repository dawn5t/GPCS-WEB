<script setup>
import { computed } from 'vue';
const props = defineProps({ entity: String, query: Object });
const emit = defineEmits(['apply']);
const dated = computed(() => ['method', 'experiment'].includes(props.entity));
const order = computed(() => `${props.query.sortBy || (dated.value ? 'date' : 'ID')}:${props.query.sortOrder || (dated.value ? 'desc' : 'asc')}`);
function change(event) { const [sortBy, sortOrder] = event.target.value.split(':'); emit('apply', {sortBy, sortOrder, page: 1}); }
</script>
<template>
  <div class="catalog-order">
    <label><span>{{ $t('catalogQuery.Sort') }}</span><select :value="order" @change="change" data-testid="sort">
      <template v-if="dated"><option value="date:desc">{{ $t('catalogQuery.Newest first') }}</option><option value="date:asc">{{ $t('catalogQuery.Oldest first') }}</option></template>
      <option value="ID:asc">{{ $t('catalogQuery.ID ascending') }}</option><option value="ID:desc">{{ $t('catalogQuery.ID descending') }}</option>
      <option value="name:asc">{{ $t('catalogQuery.Name ascending') }}</option><option value="name:desc">{{ $t('catalogQuery.Name descending') }}</option>
    </select></label>
    <label><span>{{ $t('catalog.Per page') }}</span><select :value="query.pageSize" @change="emit('apply', {pageSize: Number($event.target.value), page: 1})" data-testid="page-size"><option :value="20">20</option><option :value="50">50</option></select></label>
  </div>
</template>
