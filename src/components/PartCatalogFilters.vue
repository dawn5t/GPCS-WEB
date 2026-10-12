<script setup>
import { ref, watch } from 'vue';

const props = defineProps({
  type: { type: String, default: '' },
  propertyFilter: { type: String, default: '' },
  immediateType: { type: Boolean, default: false },
});
const emit = defineEmits(['apply']);
const selectedType = ref('');
const criteria = ref([]);
const rawFilter = ref('');
const rawMode = ref(false);
const types = ['Promoter', 'RBS', 'CDS', 'Terminator'];
const emptyCriterion = () => ({ field: 'strength', operator: '=', value: '' });

watch(() => [props.type, props.propertyFilter], () => {
  selectedType.value = props.type;
  rawFilter.value = props.propertyFilter;
  const parsed = props.propertyFilter.split(',').filter(Boolean).map(value => {
    const match = value.match(/^([^=#@<>]+)(<=|>=|=|<|>)(.*)$/);
    return match ? { field: match[1], operator: match[2], value: match[3] } : null;
  });
  rawMode.value = parsed.some(value => !value);
  criteria.value = parsed.length && !rawMode.value ? parsed : [emptyCriterion()];
}, { immediate: true });

function apply() {
  const propertyFilter = rawMode.value ? rawFilter.value.trim() : criteria.value
    .filter(row => row.value.trim() !== '')
    .map(row => `${row.field}${row.operator}${row.value.trim()}`).join(',');
  emit('apply', { type: selectedType.value, propertyFilter });
}
function changeType() {
  if (props.immediateType) emit('apply', { type: selectedType.value, propertyFilter: props.propertyFilter });
}
</script>

<template>
  <form class="gpcs-catalog-filters" @submit.prevent="apply">
    <label class="gpcs-field">
      <span>{{ $t('catalog.Type') }}</span>
      <select v-model="selectedType" class="gpcs-catalog-type" @change="changeType">
        <option value="">{{ $t('catalog.All types') }}</option>
        <option v-for="type in types" :key="type" :value="type">{{ $t('part.functionalities.' + type) }}</option>
      </select>
    </label>
    <fieldset>
      <legend>{{ $t('catalog.Property filter') }}</legend>
      <p class="gpcs-catalog-filters__hint">{{ $t('catalog.Property hint') }}</p>
      <label v-if="rawMode" class="gpcs-field">
        <span>{{ $t('catalog.Filter expression') }}</span>
        <input v-model="rawFilter" />
      </label>
      <div v-else v-for="(row, index) in criteria" :key="index" class="gpcs-catalog-criterion">
        <span>{{ row.field === 'strength' ? $t('catalog.Strength') : row.field }}</span>
        <div class="gpcs-catalog-criterion__values">
          <label class="gpcs-field">
            <span class="sr-only">{{ $t('catalog.Operator', { index: index + 1 }) }}</span>
            <select v-model="row.operator">
              <option v-for="op in ['=', '<', '>', '<=', '>=']" :key="op" :value="op">{{ op }}</option>
            </select>
          </label>
          <label class="gpcs-field">
            <span class="sr-only">{{ $t('catalog.Value', { index: index + 1 }) }}</span>
            <input v-model="row.value" :placeholder="$t('searchBar.Value')" />
          </label>
          <button v-if="criteria.length > 1" type="button" class="gpcs-button gpcs-button--quiet" :aria-label="$t('catalog.Remove criterion', { index: index + 1 })" @click="criteria.splice(index, 1)">×</button>
        </div>
      </div>
      <button v-if="!rawMode" type="button" class="gpcs-button gpcs-button--quiet" @click="criteria.push(emptyCriterion())">{{ $t('catalog.Add criterion') }}</button>
    </fieldset>
    <button type="submit" class="gpcs-button">{{ $t('catalog.Apply filters') }}</button>
  </form>
</template>
