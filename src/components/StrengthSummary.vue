<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import StatusNote from './StatusNote.vue'

const props = defineProps({
  state: { type: String, default: 'missing' },
  measurement: { type: Object, default: null },
  isStandard: { type: Boolean, default: false },
  reason: { type: String, default: '' },
})
defineEmits(['select', 'export-current'])
const { locale } = useI18n()
const copy = computed(() => String(locale.value).toLowerCase().startsWith('zh') ? {
  title: '当前测量强度', select: '选择测量条件', change: '更换测量条件', export: '导出当前测量',
  missing: '尚未选择测量记录', empty: '暂无可用强度测量', emptyDetail: '当前记录没有有效的数值测量。',
  ambiguous: '有多条测量记录，请选择条件', choose: '先选择宿主，再确认条件、方法和参考元件。',
  unavailable: '未提供', method: '测量方法', methodMissing: '方法未关联', reference: '参考元件', calibration: '校准记录',
  standard: '已审核标准条件', selected: '当前选择的条件', strain: '菌株', medium: '培养基', time: '时间',
  conditions: '测量条件', unnamed: '未命名条件', source: '来源',
} : {
  title: 'Current measured strength', select: 'Select measurement conditions', change: 'Change measurement conditions', export: 'Export current measurement',
  missing: 'No measurement selected', empty: 'No usable strength measurement', emptyDetail: 'This record has no valid numeric measurement.',
  ambiguous: 'Multiple measurements — choose conditions', choose: 'Choose a host, then confirm the conditions, method and reference part.',
  unavailable: 'Not provided', method: 'Measurement method', methodMissing: 'Method not linked', reference: 'Reference part', calibration: 'Calibration record',
  standard: 'Reviewed standard conditions', selected: 'Selected conditions', strain: 'Strain', medium: 'Medium', time: 'Time',
  conditions: 'Measurement conditions', unnamed: 'Unnamed condition', source: 'Source',
})
const selected = computed(() => props.state === 'selected' && props.measurement?.valid)
const noData = computed(() => props.reason === 'no-valid-measurements')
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
const provenance = computed(() => props.measurement?.provenance)
const hasProvenance = computed(() => provenance.value !== null && provenance.value !== undefined && provenance.value !== '')
</script>

<template>
  <section class="strength-summary" :aria-label="copy.title">
    <template v-if="selected">
      <p class="strength-summary__caption">{{ copy.title }}</p>
      <p class="strength-summary__value"><strong>{{ measurement.value }}</strong> <span>{{ display(measurement.unit) }}</span></p>
      <p class="strength-summary__context">{{ isStandard ? copy.standard : copy.selected }}</p>
      <dl class="strength-summary__details" :aria-label="copy.conditions">
        <div v-if="!measurement.conditions.some((entry) => entry?.name === 'strain')"><dt>{{ copy.strain }}</dt><dd>{{ copy.unavailable }}</dd></div>
        <div v-if="!measurement.conditions.some((entry) => entry?.name === 'medium')"><dt>{{ copy.medium }}</dt><dd>{{ copy.unavailable }}</dd></div>
        <div v-for="(condition, index) in measurement.conditions" :key="index">
          <dt>{{ label(condition?.name) }}</dt><dd>{{ display(condition?.value) }}<template v-if="condition?.unit">{{ ` ${condition.unit}` }}</template></dd>
        </div>
        <div><dt>{{ copy.method }}</dt><dd>{{ measurement.methodID === null ? copy.methodMissing : display(measurement.methodID) }}</dd></div>
        <div><dt>{{ copy.reference }}</dt><dd>{{ display(measurement.referenceID) }}</dd></div>
        <div><dt>{{ copy.calibration }}</dt><dd>{{ display(measurement.calibrationID) }}</dd></div>
        <div v-if="hasProvenance"><dt>{{ copy.source }}</dt><dd>{{ provenanceText(provenance) }}</dd></div>
      </dl>
    </template>
    <StatusNote v-else :title="noData ? copy.empty : state === 'ambiguous' ? copy.ambiguous : copy.missing">
      {{ noData ? copy.emptyDetail : copy.choose }}
    </StatusNote>
    <div class="strength-summary__actions">
      <button v-if="!noData" type="button" class="gpcs-button" @click="$emit('select')">{{ selected ? copy.change : copy.select }}</button>
      <button v-if="selected" type="button" class="gpcs-button gpcs-button--quiet" @click="$emit('export-current')">{{ copy.export }}</button>
    </div>
  </section>
</template>

<style scoped>
.strength-summary { padding: var(--space-5) 0; border-top: 1px solid var(--color-border-soft); border-bottom: 1px solid var(--color-border-soft); }
.strength-summary__caption, .strength-summary__context { color: var(--color-text-secondary); font-size: 0.875rem; }
.strength-summary__value { margin: var(--space-2) 0; color: var(--color-text-primary); font-variant-numeric: tabular-nums; }
.strength-summary__value strong { font-size: 2rem; font-weight: 600; }
.strength-summary__value span { margin-left: var(--space-2); }
.strength-summary__details { display: grid; gap: var(--space-3) var(--space-6); grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); margin: var(--space-5) 0; }
.strength-summary__details div { min-width: 0; }
.strength-summary__details dt { color: var(--color-text-secondary); font-size: 0.8125rem; }
.strength-summary__details dd { margin: var(--space-1) 0 0; overflow-wrap: anywhere; }
.strength-summary__actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
</style>
