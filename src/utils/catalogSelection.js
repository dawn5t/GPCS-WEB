import { computed, ref } from 'vue';

export function createCatalogSelection() {
  const entries = ref([]);
  const ids = computed(() => entries.value.map(item => item.ID));
  function select(item, checked) {
    const number = Number(item.ID);
    if (!Number.isSafeInteger(number) || number <= 0) return;
    const ID = String(number);
    if (!checked) entries.value = entries.value.filter(entry => entry.ID !== ID);
    else if (!ids.value.includes(ID)) entries.value = [...entries.value, {ID, name: item.name || ID}];
  }
  function selectPage(items, checked) { items.forEach(item => select(item, checked)); }
  function offPage(items) { const visible = new Set(items.map(item => String(Number(item.ID)))); return ids.value.filter(ID => !visible.has(ID)).length; }
  return {entries, ids, select, selectPage, offPage, snapshot: () => [...ids.value], clear: () => {entries.value = [];} };
}
