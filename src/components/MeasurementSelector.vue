<script setup>
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseDrawer from './BaseDrawer.vue'
import StatusNote from './StatusNote.vue'
import { selectStrength } from '../utils/partStrength.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  measurements: { type: Array, default: () => [] },
  selection: { type: Object, default: null },
  profile: { type: Object, default: null },
})
const emit = defineEmits(['apply', 'cancel'])
const { locale } = useI18n()
const copy = computed(() => String(locale.value).toLowerCase().startsWith('zh') ? {
  title: '选择测量条件', intro: '先选择宿主，再选择一条完整的测量记录。不同单位、参考元件或来源的记录分别保留。',
  host: '宿主菌株', chooseHost: '请选择宿主', unknownHost: '未提供宿主', records: '条件、方法与来源', source: '来源',
  unavailable: '未提供', method: '测量方法', methodMissing: '方法未关联', reference: '参考元件', calibration: '校准记录',
  strain: '菌株', medium: '培养基', time: '时间', unnamed: '未命名条件', invalid: '数值缺失或无效，无法选择',
  empty: '暂无测量记录', choose: '选择宿主后查看可用测量。', apply: '应用选择', cancel: '取消', duplicate: '记录标识重复，无法确定唯一测量。',
} : {
  title: 'Select measurement conditions', intro: 'Choose a host, then one complete measurement. Records with different units, reference parts or sources remain separate.',
  host: 'Host strain', chooseHost: 'Choose a host', unknownHost: 'Host not provided', records: 'Conditions, method and source', source: 'Source',
  unavailable: 'Not provided', method: 'Measurement method', methodMissing: 'Method not linked', reference: 'Reference part', calibration: 'Calibration record',
  strain: 'Strain', medium: 'Medium', time: 'Time', unnamed: 'Unnamed condition', invalid: 'Missing or invalid value; unavailable for selection',
  empty: 'No measurement records', choose: 'Choose a host to view available measurements.', apply: 'Apply selection', cancel: 'Cancel', duplicate: 'Duplicate record identities prevent a unique selection.',
})
const formId = `measurement-selector-${useId()}`
const draftHost = ref(null)
const draftID = ref(null)
const hostKey = (measurement) => JSON.stringify(measurement.strain ?? null)
const hosts = computed(() => [...new Map(props.measurements.map((measurement) => [hostKey(measurement), measurement.strain])).entries()])
const options = computed(() => props.measurements.filter((measurement) => hostKey(measurement) === draftHost.value))
// A cleared draft requires a new choice; page-level defaults must not submit
// a measurement from another host while the user is changing conditions.
const draftResult = computed(() => draftID.value === null
  ? { state: 'missing', measurement: null, reason: 'selection-required' }
  : selectStrength({ measurements: props.measurements, selection: { measurementID: draftID.value }, profile: props.profile }))

function restoreApplied() {
  const applied = selectStrength({ measurements: props.measurements, selection: props.selection, profile: props.profile })
  draftID.value = applied.measurement?.id ?? null
  draftHost.value = applied.measurement ? hostKey(applied.measurement) : null
}
watch(() => props.open, (open) => { if (open) restoreApplied() }, { immediate: true })
watch(() => props.measurements, () => { if (props.open) restoreApplied() })
function changeHost() { draftID.value = null }
function apply() {
  if (draftResult.value.state === 'selected') emit('apply', { measurementID: draftResult.value.measurement.id })
}
function display(value) {
  if (value === null || value === undefined || value === '') return copy.value.unavailable
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}
function label(name) { return copy.value[name] || name || copy.value.unnamed }
function provenanceText(value) {
  if (Array.isArray(value)) return value.map(provenanceText).join('; ')
  if (value && typeof value === 'object') return Object.entries(value).map(([key, item]) => `${key}: ${provenanceText(item)}`).join('; ')
  return display(value)
}
function hasProvenance(measurement) {
  return measurement.provenance !== null && measurement.provenance !== undefined && measurement.provenance !== ''
}
</script>

<template>
  <BaseDrawer :open="open" :title="copy.title" @close="emit('cancel')">
    <form :id="formId" class="measurement-selector" @submit.prevent="apply">
      <p class="measurement-selector__intro">{{ copy.intro }}</p>
      <StatusNote v-if="!measurements.length" :title="copy.empty" />
      <template v-else>
        <label class="gpcs-field">
          <span>{{ copy.host }}</span>
          <select v-model="draftHost" @change="changeHost">
            <option :value="null" disabled>{{ copy.chooseHost }}</option>
            <option v-for="[key, strain] in hosts" :key="key" :value="key">{{ strain === null || strain === '' ? copy.unknownHost : display(strain) }}</option>
          </select>
        </label>
        <p v-if="draftHost === null" class="measurement-selector__intro">{{ copy.choose }}</p>
        <fieldset v-else class="measurement-selector__records">
          <legend>{{ copy.records }}</legend>
          <label v-for="(measurement, index) in options" :key="`${measurement.id}:${index}`" class="measurement-selector__option">
            <input v-model="draftID" type="radio" :name="`${formId}-record`" :value="measurement.id" :disabled="!measurement.valid">
            <span class="measurement-selector__record">
              <strong v-if="measurement.valid">{{ measurement.value }} {{ display(measurement.unit) }}</strong>
              <strong v-else>{{ copy.invalid }}</strong>
              <span v-for="(condition, conditionIndex) in measurement.conditions" :key="conditionIndex">{{ label(condition?.name) }}: {{ display(condition?.value) }}<template v-if="condition?.unit">{{ ` ${condition.unit}` }}</template></span>
              <span>{{ copy.method }}: {{ measurement.methodID === null ? copy.methodMissing : display(measurement.methodID) }}</span>
              <span>{{ copy.reference }}: {{ display(measurement.referenceID) }}</span>
              <span>{{ copy.calibration }}: {{ display(measurement.calibrationID) }}</span>
              <span v-if="hasProvenance(measurement)">{{ copy.source }}: {{ provenanceText(measurement.provenance) }}</span>
            </span>
          </label>
        </fieldset>
        <StatusNote v-if="draftResult.reason === 'duplicate-id'" kind="warning" :title="copy.duplicate" />
      </template>
    </form>
    <template #footer>
      <button type="button" class="gpcs-button" @click="emit('cancel')">{{ copy.cancel }}</button>
      <button type="submit" :form="formId" class="gpcs-button gpcs-button--primary" :disabled="draftResult.state !== 'selected'">{{ copy.apply }}</button>
    </template>
  </BaseDrawer>
</template>

<style scoped>
.measurement-selector { display: grid; gap: var(--space-5); }
.measurement-selector__intro { color: var(--color-text-secondary); font-size: 0.875rem; }
.measurement-selector__records { min-width: 0; border: 0; margin: 0; padding: 0; }
.measurement-selector__records legend { margin-bottom: var(--space-3); font-weight: 600; }
.measurement-selector__option { display: flex; align-items: flex-start; gap: var(--space-3); padding: var(--space-4) 0; border-top: 1px solid var(--color-border-soft); cursor: pointer; }
.measurement-selector__option:last-child { border-bottom: 1px solid var(--color-border-soft); }
.measurement-selector__option input { flex-shrink: 0; width: 18px; height: 18px; margin-top: 3px; accent-color: var(--color-text-primary); }
.measurement-selector__option input:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 3px; }
.measurement-selector__option:has(input:disabled) { cursor: default; }
.measurement-selector__record { display: grid; min-width: 0; gap: var(--space-1); font-size: 0.875rem; overflow-wrap: anywhere; }
.measurement-selector__record strong { color: var(--color-text-primary); font-variant-numeric: tabular-nums; }
.measurement-selector__record span { color: var(--color-text-secondary); }
</style>
