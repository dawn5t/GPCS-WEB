<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatStrengthNumber } from '../utils/partStrength.js'

const props = defineProps({
  selection: { type: Object, required: true },
  downloading: { type: Boolean, default: false },
})
defineEmits(['download'])
const { t, te } = useI18n()
const group = computed(() => props.selection.group)
const excluded = computed(() => group.value.records.filter(record => !record.included))
const unit = computed(() => group.value.sourceUnit || group.value.measurementName)
const formattedSD = computed(() => formatStrengthNumber(group.value.sd))
function reasonText(code) {
  const key = 'sampleStatistics.reasons.' + code
  return te(key) ? t(key) : t('sampleStatistics.readSource')
}
</script>

<template>
  <section id="part-sample-details" class="sample-details" tabindex="-1" :aria-label="$t('sampleStatistics.details')">
    <dl class="sample-details__fields">
      <div><dt>{{ $t('sampleStatistics.sampleCount') }}</dt><dd>{{ group.n }}</dd></div>
      <div v-if="group.sd != null"><dt>{{ $t('sampleStatistics.sampleSD') }}</dt><dd :title="formattedSD.showRawTitle ? $t('sampleStatistics.rawValueTooltip', { value: formattedSD.raw }) : undefined">{{ formattedSD.display }} {{ unit }}</dd></div>
    </dl>
    <div class="table-scroll">
      <table class="table-measure" :aria-label="$t('sampleStatistics.details')">
        <thead><tr><th scope="col">{{ $t('sampleStatistics.sample') }}</th><th scope="col">{{ $t('sampleStatistics.value') }} ({{ unit }})</th></tr></thead>
        <tbody><tr v-for="record in group.records.filter(item => item.included)" :key="record.sourcePosition">
          <td>{{ record.replicate ?? $t('sampleStatistics.recordPosition', {position: record.sourcePosition + 1}) }}</td>
          <td>{{ record.sourceValue ?? record.value }}</td>
        </tr></tbody>
      </table>
    </div>
    <div v-if="excluded.length">
      <h4>{{ $t('sampleStatistics.excluded') }} ({{ excluded.length }})</h4>
      <ul><li v-for="record in excluded" :key="record.sourcePosition">
        {{ $t('sampleStatistics.recordPosition', {position: record.sourcePosition + 1}) }} · {{ reasonText(record.reason) }}
      </li></ul>
    </div>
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
