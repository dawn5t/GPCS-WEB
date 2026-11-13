<script setup>
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({ query: Object, total: Number, loading: Boolean, failed: Boolean });
const emit = defineEmits(['page']);
const { locale } = useI18n();
const draft = ref(String(props.query.page)), invalid = ref(false);
const pages = computed(() => Number.isSafeInteger(props.total) && props.total >= 0
  ? Math.ceil(props.total / props.query.pageSize) : null);
const available = computed(() => !props.loading && !props.failed && pages.value > 0);
const count = computed(() => pages.value === null ? '—' : new Intl.NumberFormat(locale.value).format(pages.value));
function restore() { draft.value = String(props.query.page); invalid.value = false; }
watch([() => props.query, () => props.total, () => props.failed], restore);
function go(page) {
  if (!available.value || !Number.isSafeInteger(page) || page < 1 || page > pages.value) return;
  restore();
  if (page !== props.query.page) emit('page', page);
}
function jump() {
  if (!available.value) return;
  const page = /^\d+$/.test(draft.value.trim()) ? Number(draft.value.trim()) : NaN;
  invalid.value = !Number.isSafeInteger(page) || page < 1 || page > pages.value;
  if (!invalid.value) go(page);
}
</script>
<template>
  <nav class="catalog-pager" :aria-label="$t('catalog.Pagination')">
    <div class="catalog-pager__row">
      <button type="button" class="gpcs-button" :disabled="!available || query.page === 1" :aria-label="$t('catalog.First page')" :title="$t('catalog.First page')" @click="go(1)" data-testid="first">
        <span class="catalog-pager__arrow" aria-hidden="true">«</span>
      </button>
      <button type="button" class="gpcs-button" :disabled="!available || query.page <= 1 || query.page > pages + 1" :aria-label="$t('catalog.Previous')" :title="$t('catalog.Previous')" @click="go(query.page - 1)" data-testid="previous">
        <span class="catalog-pager__arrow" aria-hidden="true">‹</span>
      </button>
      <span v-if="!loading && !failed && pages === 0">{{ $t('searchBar.No items found') }}</span>
      <form v-else class="catalog-pager__position" @submit.prevent="jump">
        <label>
          <span>{{ $t('catalog.Page prefix') }}</span>
          <input v-model="draft" type="text" inputmode="numeric" :disabled="!available" :aria-label="$t('catalog.Page input')" :aria-invalid="invalid" :aria-describedby="invalid ? 'catalog-page-error' : undefined" :style="{width: Math.max(3, String(pages ?? query.page).length + 1) + 'ch'}" @input="invalid = false" @keydown.esc.prevent="restore" data-testid="page-input" />
        </label>
        <span>{{ $t('catalog.Page count', {count: failed ? '—' : count}) }}</span>
      </form>
      <button type="button" class="gpcs-button" :disabled="!available || query.page >= pages" :aria-label="$t('catalog.Next')" :title="$t('catalog.Next')" @click="go(query.page + 1)" data-testid="next">
        <span class="catalog-pager__arrow" aria-hidden="true">›</span>
      </button>
      <button type="button" class="gpcs-button" :disabled="!available || query.page === pages" :aria-label="$t('catalog.Last page')" :title="$t('catalog.Last page')" @click="go(pages)" data-testid="last">
        <span class="catalog-pager__arrow" aria-hidden="true">»</span>
      </button>
    </div>
    <div id="catalog-page-error" class="catalog-pager__error"><span v-if="invalid" role="alert">{{ $t('catalog.Page range', {count}) }}</span></div>
  </nav>
</template>

<style scoped>
.catalog-pager { margin-top: 24px; font-size: .875rem; }
.catalog-pager__row, .catalog-pager__position, .catalog-pager__position label { display: flex; align-items: center; gap: 8px; }
.catalog-pager__row { justify-content: flex-end; flex-wrap: wrap; }
.catalog-pager__position { margin: 0; white-space: nowrap; }
.catalog-pager__position label { margin: 0; font-weight: normal; }
.catalog-pager__position input { box-sizing: content-box; min-height: 42px; padding: 0 8px; text-align: center; }
.catalog-pager__row > button { min-width: 44px; min-height: 44px; padding: 4px; font-size: 1.5rem; }
/* Chevron glyphs sit below the visual center of the page number in the UI font. */
.catalog-pager__arrow { transform: translateY(-0.15em); }
.catalog-pager__error { min-height: 3em; line-height: 1.5; text-align: right; color: var(--color-danger-text); }
@media (max-width: 640px) {
  .catalog-pager__row { justify-content: center; gap: 4px; }
  .catalog-pager__position, .catalog-pager__position label { gap: 4px; }
  .catalog-pager__error { text-align: center; }
}
</style>
