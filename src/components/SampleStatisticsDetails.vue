<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import MeasureCollectionTooltip from './MeasureCollectionTooltip.vue'

const props = defineProps({
  selection: { type: Object, required: true },
  downloading: { type: Boolean, default: false },
})
defineEmits(['download'])
const { t, te } = useI18n()
const group = computed(() => props.selection.group)
const result = computed(() => props.selection.result)
const issues = computed(() => [...result.value.issues, ...group.value.issues])
const explicitExclusions = new Set(['qc_not_released', 'normalization_not_computed', 'invalid_value'])

function display(value) {
  if (value == null || value === '') return t('sampleStatistics.unrecorded')
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function reasonText(reason) {
  const key = `sampleStatistics.reasons.${reason}`
  return te(key) ? t(key) : String(reason).replaceAll('_', ' ')
}

function recordLabel(recordID, sourcePosition) {
  if (recordID != null && recordID !== '') return recordID
  if (Number.isSafeInteger(sourcePosition))
    return t('sampleStatistics.recordPosition', { position: sourcePosition + 1 })
  return t('sampleStatistics.unrecorded')
}

function recordStatus(record) {
  if (record.included === true) return 'included'
  if (explicitExclusions.has(record.reason)) return 'excluded'
  return 'unverified'
}
</script>

<template>
  <section id="part-sample-details" class="sample-details" tabindex="-1" aria-labelledby="part-sample-details-title">
    <h3 id="part-sample-details-title">{{ $t('sampleStatistics.details') }}</h3>
    <dl class="sample-details__fields">
      <div v-if="group.status === 'ready' && group.sd != null">
        <dt>{{ $t('sampleStatistics.sampleSD') }}</dt><dd>{{ group.sd.toFixed(3) }} {{ group.sourceUnit || group.measurementName }}</dd>
      </div>
      <div v-if="group.status === 'ready'">
        <dt>{{ $t('sampleStatistics.sampleCount') }}</dt><dd>{{ group.n }}</dd>
      </div>
      <div>
        <dt>{{ $t('sampleStatistics.recordCount') }}</dt><dd>{{ group.recordCount ?? group.records.length }}</dd>
      </div>
      <div>
        <dt>{{ $t('sampleStatistics.measurement') }}</dt><dd>{{ display(group.measurementName) }}</dd>
      </div>
      <div>
        <dt>{{ $t('sampleStatistics.sourceUnit') }}</dt><dd>{{ display(group.sourceUnit) }}</dd>
      </div>
      <div v-if="group.condition">
        <dt>{{ $t('sampleStatistics.rawCondition') }}</dt><dd>{{ group.condition }}</dd>
      </div>
      <div>
        <dt>{{ $t('sampleStatistics.experiment') }}</dt>
        <dd><RouterLink :to="{ name: 'experiment', params: { ID: result.experimentID } }">
          {{ result.experimentName ? `${result.experimentName} (${result.experimentID})` : result.experimentID }}
        </RouterLink></dd>
      </div>
      <div v-if="group.contextID">
        <dt>{{ $t('sampleStatistics.context') }}</dt>
        <dd><RouterLink :to="{ name: 'context', params: { ID: group.contextID } }">
          {{ group.contextName ? `${group.contextName} (${group.contextID})` : group.contextID }}
        </RouterLink></dd>
      </div>
      <div v-if="result.methodID">
        <dt>{{ $t('sampleStatistics.method') }}</dt>
        <dd><RouterLink :to="{ name: 'method', params: { ID: result.methodID } }">{{ result.methodID }}</RouterLink></dd>
      </div>
      <div v-if="group.partIDs?.length > 1">
        <dt>{{ $t('sampleStatistics.parts') }}</dt><dd>{{ group.partIDs.join(', ') }}</dd>
      </div>
      <div v-if="group.replicateGroup">
        <dt>{{ $t('sampleStatistics.replicateGroup') }}</dt><dd>{{ group.replicateGroup }}</dd>
      </div>
      <div v-if="group.referenceSampleIDs?.length">
        <dt>{{ $t('sampleStatistics.referenceSamples') }}</dt><dd>{{ group.referenceSampleIDs.join(', ') }}</dd>
      </div>
      <div v-if="group.backgroundSampleIDs?.length">
        <dt>{{ $t('sampleStatistics.backgroundSamples') }}</dt><dd>{{ group.backgroundSampleIDs.join(', ') }}</dd>
      </div>
      <div v-if="group.conditions?.length">
        <dt>{{ $t('sampleStatistics.conditions') }}</dt><dd><MeasureCollectionTooltip :conditions="group.conditions" /></dd>
      </div>
      <div>
        <dt>{{ $t('sampleStatistics.dataVersion') }}</dt><dd>{{ result.dataVersion.indexVersion }}</dd>
      </div>
      <div v-if="result.dataVersion.ruleVersion">
        <dt>{{ $t('sampleStatistics.ruleVersion') }}</dt><dd>{{ result.dataVersion.ruleVersion }}</dd>
      </div>
      <div v-if="result.methodFingerprint">
        <dt>{{ $t('sampleStatistics.methodFingerprint') }}</dt><dd>{{ result.methodFingerprint }}</dd>
      </div>
    </dl>
    <p v-if="group.status === 'ready' && !group.sourceUnit" class="sample-details__note">{{ $t('sampleStatistics.unitNote') }}</p>
    <p v-if="group.status !== 'ready'" role="status">{{ $t(`sampleStatistics.states.${group.status}`) }}</p>
    <div v-if="group.records.length" class="table-scroll">
      <table class="table-measure" :aria-label="$t('sampleStatistics.details')">
        <thead>
          <tr>
            <th scope="col">{{ $t('sampleStatistics.record') }}</th>
            <th scope="col">{{ $t('sampleStatistics.sample') }}</th>
            <th scope="col">{{ $t('sampleStatistics.value') }}</th>
            <th scope="col">{{ $t('sampleStatistics.sourceUnit') }}</th>
            <th scope="col">{{ $t('sampleStatistics.replicate') }}</th>
            <th scope="col">{{ $t('sampleStatistics.conditions') }}</th>
            <th scope="col">{{ $t('sampleStatistics.status') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(record, index) in group.records" :key="index">
            <td>{{ recordLabel(record.id, record.sourcePosition) }}</td>
            <td>{{ display(record.sampleID) }}</td>
            <td>{{ display(record.sourceValue ?? record.value) }}</td>
            <td>{{ display(record.sourceUnit) }}</td>
            <td>{{ display(record.replicate) }}</td>
            <td><MeasureCollectionTooltip v-if="record.conditions?.length" :conditions="record.conditions" />
              <template v-else>{{ $t('sampleStatistics.unrecorded') }}</template>
            </td>
            <td>
              {{ $t(`sampleStatistics.${recordStatus(record)}`) }}
              <small v-if="record.reason" class="sample-details__reason">{{ reasonText(record.reason) }}</small>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <template v-if="issues.length">
      <h4>{{ $t('sampleStatistics.outcomes') }}</h4>
      <ul>
        <li v-for="(issue, index) in issues" :key="index">
          <strong v-if="issue.recordID != null || issue.sourcePosition != null">{{ recordLabel(issue.recordID, issue.sourcePosition) }}</strong>
          {{ reasonText(issue.code) }} {{ issue.detail }}
        </li>
      </ul>
    </template>
    <button v-if="group.status === 'ready'" type="button" class="gpcs-button sample-details__download"
      :disabled="downloading" @click="$emit('download')">
      {{ $t(downloading ? 'sampleStatistics.downloading' : 'sampleStatistics.download') }}
    </button>
  </section>
</template>

<style scoped>
.sample-details { display: grid; gap: var(--space-4); min-width: 0; padding-block: var(--space-3); }
.sample-details h3 { font-size: 1.125rem; font-weight: 600; }
.sample-details__fields { display: grid; gap: var(--space-3) var(--space-6); grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); }
.sample-details__fields dt, .sample-details__note { color: var(--color-text-secondary); font-size: 0.875rem; }
.sample-details__fields dd { margin: var(--space-1) 0 0; overflow-wrap: anywhere; }
.sample-details__reason { display: block; }
.sample-details__download { justify-self: start; }
</style>
