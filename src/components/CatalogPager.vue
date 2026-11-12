<script setup>
defineProps({ query: Object, total: Number, loading: Boolean });
const emit = defineEmits(['page']);
</script>
<template>
  <nav class="gpcs-catalog-pagination" :aria-label="$t('catalog.Pagination')">
    <button class="gpcs-button" :disabled="query.page <= 1 || loading" @click="emit('page', query.page - 1)" data-testid="previous">{{ $t('catalog.Previous') }}</button>
    <span>{{ $t('catalog.Page number', {page: query.page}) }}</span>
    <button class="gpcs-button" :disabled="total === null || query.page * query.pageSize >= total || loading" @click="emit('page', query.page + 1)" data-testid="next">{{ $t('catalog.Next') }}</button>
  </nav>
</template>
