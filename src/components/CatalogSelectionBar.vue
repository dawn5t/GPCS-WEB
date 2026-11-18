<script setup>
import { computed, onDeactivated, ref, watch } from 'vue';
import { catalogDataContext } from '@/auth.js';
import BaseDrawer from './BaseDrawer.vue';
import PartSelectionExport from './PartSelectionExport.vue';
import ContextSelectionExport from './ContextSelectionExport.vue';
import ExperimentSelectionExport from './ExperimentSelectionExport.vue';
import MethodSelectionExport from './MethodSelectionExport.vue';

const props = defineProps({entity: String, selection: Object, items: Array, loading: Boolean});
const open = ref(false), frozen = ref([]), listOpen = ref(false);
const ids = computed(() => props.selection.ids.value);
const all = computed(() => props.items.length > 0 && props.items.every(item => ids.value.includes(String(item.ID))));
const some = computed(() => !all.value && props.items.some(item => ids.value.includes(String(item.ID))));
const exporter = computed(() => ({part: PartSelectionExport, context: ContextSelectionExport, experiment: ExperimentSelectionExport, method: MethodSelectionExport}[props.entity]));
const exportProps = computed(() => ({['root' + props.entity[0].toUpperCase() + props.entity.slice(1) + 'IDs']: frozen.value}));
function begin() { frozen.value = props.selection.snapshot(); open.value = true; }
function close() { open.value = false; }
watch(catalogDataContext, () => { close(); props.selection.clear(); });
onDeactivated(close);
</script>
<template>
  <section class="catalog-selection" :aria-label="$t('catalogQuery.Review selection')">
    <div class="gpcs-catalog-selection">
      <label><input type="checkbox" :checked="all" :indeterminate="some" :disabled="loading || !items.length" @change="selection.selectPage(items, $event.target.checked)" data-testid="select-page" />{{ $t('catalog.Select page') }}</label>
      <template v-if="ids.length">
        <strong>{{ $t('catalogQuery.Selected', {count: ids.length}) }}</strong>
        <span>{{ $t('catalogQuery.Off page', {count: selection.offPage(items)}) }}</span>
        <button class="gpcs-button gpcs-button--quiet" @click="listOpen = !listOpen" :aria-expanded="listOpen">{{ $t('catalogQuery.Review selection') }}</button>
        <button class="gpcs-button gpcs-button--quiet" @click="selection.clear()">{{ $t('partSelectionExport.Clear selection') }}</button>
        <button v-if="exporter || $slots.export" class="gpcs-button" @click="begin" data-testid="export-selected">{{ $t('catalog.Export selected') }}</button>
      </template>
    </div>
    <ul v-if="listOpen && ids.length" class="catalog-selected-list">
      <li v-for="item in selection.entries.value" :key="item.ID"><span>{{ item.ID }} — {{ item.name }}</span><button class="gpcs-button gpcs-button--quiet" @click="selection.select(item, false)">{{ $t('catalogQuery.Remove') }}</button></li>
    </ul>
    <BaseDrawer :open="open" :title="$t('catalog.Export selected')" @close="close">
      <template v-if="open">
        <p>{{ $t('catalogQuery.Frozen selection', {count: frozen.length}) }}</p>
        <slot name="export" :ids="frozen"><component :is="exporter" v-bind="exportProps" /></slot>
      </template>
    </BaseDrawer>
  </section>
</template>
