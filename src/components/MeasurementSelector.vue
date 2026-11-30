<script setup>
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseDrawer from './BaseDrawer.vue'
import StatusNote from './StatusNote.vue'
import { sampleConditionLabel } from '../utils/partSampleSelection.js'
import { selectStrength } from '../utils/partStrength.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  measurements: { type: Array, default: () => [] },
  selection: { type: Object, default: null },
  profile: { type: Object, default: null },
  sampleDraft: { type: Object, default: null },
  hasExperiments: { type: Boolean, default: null },
  sampleApplied: { type: Boolean, default: false },
})
const emit = defineEmits([
  'apply', 'cancel', 'sample-open', 'sample-close', 'sample-experiment', 'sample-group', 'sample-more',
  'sample-apply', 'sample-retry',
])
const { locale, t, te } = useI18n()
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
const source = ref('registered')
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
function changeSource() {
  emit(source.value === 'samples' ? 'sample-open' : 'sample-close')
}
watch(() => props.open, (open) => {
  if (!open) return
  restoreApplied()
  source.value = props.sampleApplied || !props.measurements.some(measurement => measurement.valid) ? 'samples' : 'registered'
  changeSource()
}, { immediate: true })
watch(() => props.measurements, () => { if (props.open) restoreApplied() })
function changeHost() { draftID.value = null }
const canApply = computed(() => source.value === 'samples'
  ? visibleGroups.value.some(group => group.id === props.sampleDraft?.groupID) && !props.sampleDraft?.pending
  : draftResult.value.state === 'selected')
function apply() {
  if (!canApply.value) return
  if (source.value === 'samples') emit('sample-apply')
  else emit('apply', { measurementID: draftResult.value.measurement.id })
}
function display(value) {
  if (value === null || value === undefined || value === '') return copy.value.unavailable
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}
function label(name) { return copy.value[name] || name || copy.value.unnamed }
function issueText(issue) {
  const key = `sampleStatistics.reasons.${issue.code}`
  return te(key) ? t(key) : t('sampleStatistics.readSource')
}
const readyGroups = computed(() => (props.sampleDraft?.result?.groups ?? []).filter(group => group.status === 'ready'))
const rawGroups = computed(() => (props.sampleDraft?.result?.groups ?? []).filter(group => group.status !== 'ready'))
const metrics = computed(() => [...new Set(readyGroups.value.map(group => group.measurementName))])
const metric = ref('')
watch(() => props.sampleDraft?.result, () => {
  const applied = readyGroups.value.find(group => group.id === props.sampleDraft?.groupID)
  metric.value = applied?.measurementName || metrics.value[0] || ''
}, { immediate: true })
const visibleGroups = computed(() => readyGroups.value.filter(group => group.measurementName === metric.value))
function conditionOption(group) {
  const title = sampleConditionLabel(group, t)
  const peers = visibleGroups.value.filter(item => sampleConditionLabel(item, t) === title)
  if (peers.length === 1) return title
  for (const field of ['host', 'contextName', 'sourceUnit']) {
    if (group[field] && peers.filter(item => item[field] === group[field]).length === 1) return title + ' (' + group[field] + ')'
  }
  const scopeOf = item => item.records[0]?.conditions?.find(field => field.name === 'NormalizationScope')?.value
  const scope = scopeOf(group)
  if (typeof scope === 'string' && scope.length <= 48 && peers.filter(item => scopeOf(item) === scope).length === 1) {
    return title + ' (' + t('sampleStatistics.normalizationScope') + ' · ' + scope.replaceAll('_', ' ') + ')'
  }
  return title + ' (' + t('sampleStatistics.groupNumber', { number: peers.indexOf(group) + 1 }) + ')'
}
function changeMetric() {
  const available = visibleGroups.value
  emit('sample-group', available.length === 1 ? available[0].id : null)
}
</script>

<template>
  <BaseDrawer :open="open" :title="measurements.length ? copy.title : $t('sampleStatistics.select')" @close="emit('cancel')">
    <form :id="formId" class="measurement-selector" @submit.prevent="apply">
      <label v-if="measurements.some(item => item.valid) && hasExperiments !== false" class="gpcs-field">
        <span>{{ $t('sampleStatistics.source') }}</span>
        <select v-model="source" class="measurement-selector__source" @change="changeSource">
          <option value="registered">{{ $t('sampleStatistics.registered') }}</option>
          <option value="samples">{{ $t('sampleStatistics.groups') }}</option>
        </select>
      </label>
      <p v-else>{{ $t('sampleStatistics.source') }} · {{ $t(source === 'samples' ? 'sampleStatistics.groups' : 'sampleStatistics.registered') }}</p>
      <template v-if="source === 'samples'">
        <p v-if="sampleDraft?.notice" role="status">{{ $t(`sampleStatistics.issues.${sampleDraft.notice}`) }}</p>
        <StatusNote v-if="sampleDraft?.failure" kind="error"
          :title="$t(`sampleStatistics.issues.${sampleDraft.failure.kind}`)">
          <template #actions>
            <button type="button" class="gpcs-button" @click="emit('sample-retry')">{{ $t('sampleStatistics.retry') }}</button>
          </template>
        </StatusNote>
        <p v-if="sampleDraft?.partial" role="status">{{ $t('sampleStatistics.partialExperiments') }}</p>
        <p v-if="sampleDraft?.pending && ['list', 'more', 'refresh'].includes(sampleDraft.pending)" role="status">
          {{ $t('sampleStatistics.loadingExperiments') }}
        </p>
        <p v-if="sampleDraft?.experiments.length === 1 && !sampleDraft.nextCursor && !sampleDraft.partial">
          {{ $t('sampleStatistics.experiment') }} · {{ sampleDraft.experiments[0].name }} ({{ sampleDraft.experiments[0].experimentId }})
        </p>
        <label v-else-if="sampleDraft?.experiments.length" class="gpcs-field">
          <span>{{ $t('sampleStatistics.experiment') }}</span>
          <select class="measurement-selector__experiment" :value="sampleDraft.experimentID ?? ''"
            @change="emit('sample-experiment', Number($event.target.value))">
            <option value="" disabled>{{ $t('sampleStatistics.chooseExperiment') }}</option>
            <option v-for="experiment in sampleDraft.experiments" :key="experiment.experimentId" :value="experiment.experimentId">
              {{ experiment.name }} ({{ experiment.experimentId }})
            </option>
          </select>
        </label>
        <StatusNote v-else-if="sampleDraft?.version && !sampleDraft.pending && !sampleDraft.failure && !sampleDraft.partial"
          :title="$t('sampleStatistics.noExperiments')" />
        <div v-if="sampleDraft?.nextCursor">
          <button type="button" class="gpcs-button gpcs-button--quiet" :disabled="!!sampleDraft.pending" @click="emit('sample-more')">
            {{ $t('sampleStatistics.moreExperiments') }}
          </button>
        </div>
        <p v-if="sampleDraft?.pending === 'result'" role="status">{{ $t('sampleStatistics.loadingGroups') }}</p>
        <p v-if="sampleDraft?.pending === 'apply'" role="status">{{ $t('sampleStatistics.verifying') }}</p>
        <label v-if="metrics.length > 1" class="gpcs-field">
          <span>{{ $t('sampleStatistics.metric') }}</span>
          <select v-model="metric" @change="changeMetric">
            <option v-for="name in metrics" :key="name">{{ name }}</option>
          </select>
        </label>
        <p v-if="metrics.length === 1">{{ $t('sampleStatistics.metric') }} · {{ metrics[0] }}</p>
        <fieldset v-if="visibleGroups.length" class="measurement-selector__records measurement-selector__sample-groups">
          <legend>{{ $t('sampleStatistics.conditions') }}</legend>
          <label v-for="group in visibleGroups" :key="group.id" class="measurement-selector__option">
            <input type="radio" :name="`${formId}-sample-group`" :value="group.id" :checked="sampleDraft.groupID === group.id"
              @change="emit('sample-group', group.id)">
            <span>{{ conditionOption(group) }}<small v-if="group.conditionConflict"> — {{ $t('sampleStatistics.conditionConflict') }}</small></span>
          </label>
        </fieldset>
        <details v-if="rawGroups.length" :open="!readyGroups.length">
          <summary>{{ $t('sampleStatistics.rawGroups') }}</summary>
          <details v-for="group in rawGroups" :key="group.id">
            <summary>{{ group.measurementName }}<template v-if="group.condition"> · {{ group.condition }}</template> ({{ group.records.length }})</summary>
            <p v-for="reason in [...new Set(group.issues.map(issue => issue.code))]" :key="reason">{{ issueText({code: reason}) }}</p>
            <ul>
              <li v-for="record in group.records" :key="record.sourcePosition">
                {{ $t('sampleStatistics.recordPosition', { position: record.sourcePosition + 1 }) }} · {{ record.sourceValue }} {{ record.sourceUnit }}
              </li>
            </ul>
          </details>
        </details>
        <StatusNote v-if="sampleDraft?.result?.issues.length" kind="partial" :title="$t('sampleStatistics.states.incomplete')">
          <ul>
            <li v-for="(issue, index) in sampleDraft.result.issues" :key="index">{{ issueText(issue) }}</li>
          </ul>
        </StatusNote>
        <StatusNote v-else-if="sampleDraft?.result && !sampleDraft.result.groups.length" :title="$t('sampleStatistics.noGroups')" />
      </template>
      <template v-else>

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
              <span v-if="measurement.methodID != null">{{ copy.method }}: {{ display(measurement.methodID) }}</span>
              <span v-if="measurement.referenceID != null">{{ copy.reference }}: {{ display(measurement.referenceID) }}</span>
              <span v-if="measurement.calibrationID != null">{{ copy.calibration }}: {{ display(measurement.calibrationID) }}</span>
            </span>
          </label>
        </fieldset>
        <StatusNote v-if="draftResult.reason === 'duplicate-id'" kind="warning" :title="copy.duplicate" />
      </template>
      </template>
    </form>
    <template #footer>
      <button type="button" class="gpcs-button" @click="emit('cancel')">{{ copy.cancel }}</button>
      <button v-if="source === 'registered' || readyGroups.length" type="submit" :form="formId" class="gpcs-button gpcs-button--primary" :disabled="!canApply">{{ copy.apply }}</button>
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
