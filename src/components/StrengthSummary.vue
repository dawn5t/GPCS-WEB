<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import StatusNote from './StatusNote.vue'
import { sampleConditionFields, sampleMediumLabel } from '../utils/partSampleSelection.js'
import { conditionCanonicalKey, formatStrengthNumber, standardConditionLabel } from '../utils/partStrength.js'

const props = defineProps({
  state: { type: String, default: 'missing' },
  measurement: { type: Object, default: null },
  isStandard: { type: Boolean, default: false },
  reason: { type: String, default: '' },
  canRestoreDefault: { type: Boolean, default: false },
  hasExperiments: { type: Boolean, default: null },
  pending: Boolean,
  issue: String,
  sampleSelection: { type: Object, default: null },
})
defineEmits(['select', 'export-current', 'restore-default', 'sample-details'])
const { locale } = useI18n()
const copy = computed(() => String(locale.value).toLowerCase().startsWith('zh') ? {
  title: '当前测量强度', select: '选择测量条件', change: '更换测量条件', export: '导出当前测量',
  missing: '尚未选择测量记录', empty: '暂无可用强度测量', emptyDetail: '当前记录没有有效的数值测量。',
  ambiguous: '有多条测量记录，请选择条件', choose: '先选择宿主，再确认条件、方法和参考元件。',
  unavailable: '未提供', method: '测量方法', methodMissing: '方法未关联', reference: '参考元件', calibration: '校准记录',
  standard: '已审核标准条件', selected: '当前选择的条件', strain: '菌株', medium: '培养基', time: '时间',
  conditions: '测量条件', unnamed: '未命名条件', source: '来源',
  displayDefault: '默认展示条件', restoreDefault: '恢复默认展示',
  defaultMissing: '默认展示条件暂不可用', defaultAmbiguous: '默认条件匹配多条记录',
  defaultHelp: '可以选择其他测量条件。默认展示不代表已审核的标准结果。',
} : {
  title: 'Current measured strength', select: 'Select measurement conditions', change: 'Change measurement conditions', export: 'Export current measurement',
  missing: 'No measurement selected', empty: 'No usable strength measurement', emptyDetail: 'This record has no valid numeric measurement.',
  ambiguous: 'Multiple measurements — choose conditions', choose: 'Choose a host, then confirm the conditions, method and reference part.',
  unavailable: 'Not provided', method: 'Measurement method', methodMissing: 'Method not linked', reference: 'Reference part', calibration: 'Calibration record',
  standard: 'Reviewed standard conditions', selected: 'Selected conditions', strain: 'Strain', medium: 'Medium', time: 'Time',
  conditions: 'Measurement conditions', unnamed: 'Unnamed condition', source: 'Source',
  displayDefault: 'Default display conditions', restoreDefault: 'Restore default display',
  defaultMissing: 'Default display conditions unavailable', defaultAmbiguous: 'Default conditions match multiple records',
  defaultHelp: 'Choose another measurement. A display default does not certify a reviewed standard.',
})
const selected = computed(() => props.state === 'selected' && props.measurement?.valid)
const noData = computed(() => props.reason === 'no-valid-measurements')
const defaultProblem = computed(() => ['default-unavailable', 'default-ambiguous'].includes(props.reason))
const statusTitle = computed(() => noData.value ? copy.value.empty
  : props.reason === 'default-unavailable' ? copy.value.defaultMissing
  : props.reason === 'default-ambiguous' ? copy.value.defaultAmbiguous
  : props.state === 'ambiguous' ? copy.value.ambiguous : copy.value.missing)
function display(value) {
  if (value === null || value === undefined || value === '') return copy.value.unavailable
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}
function label(name) { return standardConditionLabel(name, locale.value, copy.value.unnamed) }
function conditionTitle(name) {
  const raw = typeof name === 'string' ? name.trim() : ''
  if (!raw) return undefined
  return label(name) !== raw ? raw : undefined
}
function hasCondition(name) {
  return Boolean(props.measurement?.conditions?.some((entry) => conditionCanonicalKey(entry?.name) === name))
}
function provenanceText(value) {
  if (Array.isArray(value)) return value.map(provenanceText).join('; ')
  if (value && typeof value === 'object') return Object.entries(value).map(([key, item]) => `${key}: ${provenanceText(item)}`).join('; ')
  return display(value)
}
const provenance = computed(() => props.measurement?.provenance)
const hasProvenance = computed(() => provenance.value !== null && provenance.value !== undefined && provenance.value !== '')
const group = computed(() => props.sampleSelection?.group)
const sampleResult = computed(() => props.sampleSelection?.result)
const conditions = computed(() => sampleConditionFields(group.value))
const formattedGroupMean = computed(() => formatStrengthNumber(group.value?.mean))
const formattedMeasurementValue = computed(() => formatStrengthNumber(props.measurement?.value))
</script>

<template>
  <section class="strength-summary" :aria-label="group ? $t('sampleStatistics.title') : copy.title">
    <template v-if="group">
      <template v-if="group.status === 'ready'">
        <p class="strength-summary__caption">
          <span>{{ $t('sampleStatistics.mean') }}</span>
          <span class="strength-summary__badge">{{ $t('sampleStatistics.meanSourceBadge') }}</span>
        </p>
        <p class="strength-summary__value">
          <strong :title="formattedGroupMean.showRawTitle ? $t('sampleStatistics.rawValueTooltip', { value: formattedGroupMean.raw }) : undefined">{{ formattedGroupMean.display }}</strong> <span>{{ group.sourceUnit || group.measurementName }}</span> <span class="strength-summary__context strength-summary__sample-count">n = {{ group.n }}</span>
        </p>
      </template>
      <StatusNote v-else :kind="group.status === 'incomplete' ? 'partial' : 'empty'"
        :title="$t(`sampleStatistics.states.${group.status}`)" />
      <dl class="strength-summary__details" :aria-label="$t('sampleStatistics.conditions')">
        <div v-if="group.medium">
          <dt>{{ $t('sampleStatistics.medium') }}</dt>
          <dd>{{ sampleMediumLabel(group, $t) }}</dd>
        </div>
        <div v-if="group.cultureHours != null">
          <dt>{{ $t('sampleStatistics.duration') }}</dt>
          <dd>{{ $t('sampleStatistics.hours', { hours: group.cultureHours }) }}</dd>
        </div>
        <div v-if="group.condition && (group.conditionConflict || !group.conditionInterpreted)">
          <dt>{{ $t('sampleStatistics.condition') }}</dt><dd>{{ group.condition }}<span v-if="group.conditionConflict"> — {{ $t('sampleStatistics.conditionConflict') }}</span></dd>
        </div>
        <div v-for="(field, index) in conditions" :key="index">
          <dt :title="conditionTitle(field.name)">{{ label(field.name) }}</dt>
          <dd>{{ display(field.value) }}<template v-if="field.unit">{{ ` ${field.unit}` }}</template></dd>
        </div>
        <div v-if="group.host">
          <dt>{{ $t('sampleStatistics.host') }}</dt>
          <dd>{{ locale === 'zh' && group.host === 'Saccharomyces cerevisiae' ? '酿酒酵母' : group.host }}</dd>
        </div>
        <div>
          <dt>{{ $t('sampleStatistics.experiment') }}</dt>
          <dd><RouterLink :to="{ name: 'experiment', params: { ID: sampleResult.experimentID } }">{{ sampleResult.experimentID }}</RouterLink></dd>
        </div>
        <div v-if="group.contextID">
          <dt>{{ $t('sampleStatistics.context') }}</dt>
          <dd><RouterLink :to="{ name: 'context', params: { ID: group.contextID } }">
            {{ group.contextName ? `${group.contextName} (${group.contextID})` : group.contextID }}
          </RouterLink></dd>
        </div>
      </dl>
    </template>
    <template v-else-if="selected">
      <p class="strength-summary__caption">
        <span>{{ $t('sampleStatistics.registeredStrength') }}</span>
        <span class="strength-summary__badge">{{ $t('sampleStatistics.registeredSourceBadge') }}</span>
      </p>
      <p class="strength-summary__value"><strong :title="formattedMeasurementValue.showRawTitle ? $t('sampleStatistics.rawValueTooltip', { value: formattedMeasurementValue.raw }) : undefined">{{ formattedMeasurementValue.display || display(measurement.value) }}</strong> <span>{{ display(measurement.unit) }}</span></p>
      <p class="strength-summary__context">{{ isStandard ? copy.standard : ['display-default', 'first-valid-default'].includes(reason) ? copy.displayDefault : copy.selected }}</p>
      <p v-if="hasExperiments === true && !pending" class="strength-summary__hint">{{ $t('sampleStatistics.registeredExperimentHint') }}</p>
      <dl class="strength-summary__details" :aria-label="copy.conditions">
        <div v-if="!hasCondition('strain')"><dt>{{ copy.strain }}</dt><dd>{{ copy.unavailable }}</dd></div>
        <div v-if="!hasCondition('medium')"><dt>{{ copy.medium }}</dt><dd>{{ copy.unavailable }}</dd></div>
        <div v-for="(condition, index) in measurement.conditions" :key="index">
          <dt :title="conditionTitle(condition?.name)">{{ label(condition?.name) }}</dt><dd>{{ display(condition?.value) }}<template v-if="condition?.unit">{{ ` ${condition.unit}` }}</template></dd>
        </div>
        <div><dt>{{ copy.method }}</dt><dd>{{ measurement.methodID === null ? copy.methodMissing : display(measurement.methodID) }}</dd></div>
        <div><dt>{{ copy.reference }}</dt><dd>{{ display(measurement.referenceID) }}</dd></div>
        <div><dt>{{ copy.calibration }}</dt><dd>{{ display(measurement.calibrationID) }}</dd></div>
        <div v-if="hasProvenance"><dt>{{ copy.source }}</dt><dd>{{ provenanceText(provenance) }}</dd></div>
      </dl>
    </template>
    <p v-else-if="pending" role="status">{{ $t('sampleStatistics.loadingDefault') }}</p>
    <StatusNote v-else-if="!issue" :title="statusTitle">
      {{ noData ? copy.emptyDetail : defaultProblem ? copy.defaultHelp : copy.choose }}
    </StatusNote>
    <div class="strength-summary__actions">
      <button v-if="selected || group || hasExperiments !== false || !noData" type="button" class="gpcs-button" @click="$emit('select')">
        {{ selected || group ? copy.change : noData ? $t('sampleStatistics.browseRecords') : copy.select }}
      </button>
      <button v-if="canRestoreDefault" type="button" class="gpcs-button gpcs-button--quiet" @click="$emit('restore-default')">{{ copy.restoreDefault }}</button>
      <button v-if="group" type="button" class="gpcs-button gpcs-button--quiet" aria-controls="part-sample-details" @click="$emit('sample-details')">
        {{ $t('sampleStatistics.viewDetails') }}
      </button>
      <button v-else-if="selected" type="button" class="gpcs-button gpcs-button--quiet" @click="$emit('export-current')">{{ copy.export }}</button>
    </div>
  </section>
</template>

<style scoped>
.strength-summary { padding: var(--space-5) 0; border-top: 1px solid var(--color-border-soft); border-bottom: 1px solid var(--color-border-soft); }
.strength-summary__caption { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.strength-summary__caption, .strength-summary__context, .strength-summary__hint { color: var(--color-text-secondary); font-size: 0.875rem; }
.strength-summary__hint { margin: var(--space-1) 0 0; }
.strength-summary__badge { display: inline-flex; align-items: center; padding: 0.125rem 0.5rem; border: 1px solid var(--color-border-soft); border-radius: 999px; background: var(--color-bg-subtle); color: var(--color-text-secondary); font-size: 0.75rem; line-height: 1.4; }
.strength-summary__value { margin: var(--space-2) 0; color: var(--color-text-primary); font-variant-numeric: tabular-nums; }
.strength-summary__value strong { font-size: 2rem; font-weight: 600; }
.strength-summary__value span { margin-left: var(--space-2); }
.strength-summary__sample-count { white-space: nowrap; }
.strength-summary__details { display: grid; gap: var(--space-3) var(--space-6); grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); margin: var(--space-5) 0; }
.strength-summary__details div { min-width: 0; }
.strength-summary__details dt { color: var(--color-text-secondary); font-size: 0.8125rem; }
.strength-summary__details dd { margin: var(--space-1) 0 0; overflow-wrap: anywhere; }
.strength-summary__actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
</style>
